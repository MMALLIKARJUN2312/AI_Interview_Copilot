import uuid

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
)
from sqlalchemy.orm import Session
from typing import Literal

from urllib.parse import quote

from fastapi.responses import Response

from app.services.resume_service import ResumeService
from app.services.storage import get_storage_backend
from app.core.constants import (MAX_RESUME_SIZE, ALLOWED_RESUME_TYPES, PDF_MAGIC_BYTES)
from app.core.logger import logger
from app.core.dependencies import get_current_user
from app.core.config import settings
from app.core.rate_limit import (
    account_or_ip_key,
    limiter,
)
from app.db.session import get_db
from app.models.user import User
from app.models.resume import Resume, ResumeStatus
from app.models.resume_analysis import ResumeAnalysis, AnalysisStatus
from app.repositories.resume_repository import ResumeRepository
from app.repositories.resume_analysis_repository import ResumeAnalysisRepository
from app.schemas.resume import (
    ResumeDetail,
    ResumeReanalyzeRequest,
    ResumeStatisticsResponse,
    ResumeSummary,
)
from app.schemas.resume_analysis import (
    ResumeAnalysisHistoryResponse,
    ResumeAnalysisResponse,
)

router = APIRouter(
    prefix='/resume',
    tags=["Resume"]
)

resume_repository = ResumeRepository()
resume_analysis_repository = ResumeAnalysisRepository()

@router.post(
    "/analyze",
    response_model=ResumeAnalysisResponse,
)
@limiter.limit(
    settings.RESUME_ANALYSIS_DAILY_LIMIT,
    key_func=account_or_ip_key,
)
@limiter.limit("10/hour")
async def analyze_resume(
    request : Request,
    file : UploadFile = File(...),
    target_role : str = Form(..., min_length=2, max_length=150),
    job_description : str | None = Form(None),
    current_user : User = Depends(get_current_user),
    db : Session = Depends(get_db),
):
    try :
        logger.info(
            "Resume upload received: %s (role=%s, user_id=%s)",
            file.filename, target_role, current_user.id
        )

        if (file.content_type not in ALLOWED_RESUME_TYPES):
            raise HTTPException(status_code=400, detail="Only PDF files are allowed")

        contents = await file.read()

        max_size = (MAX_RESUME_SIZE * 1024 * 1024)

        if len(contents) > max_size:
            raise HTTPException(status_code=400, detail=f"File exceeds {MAX_RESUME_SIZE} MB")

        if not contents.startswith(PDF_MAGIC_BYTES):
            raise HTTPException(status_code=400, detail="File does not look like a valid PDF")

        storage = get_storage_backend()
        stored_filename = f"{uuid.uuid4()}.pdf"
        await storage.save(stored_filename, contents)

        resume = Resume(
            user_id=current_user.id,
            original_filename=file.filename,
            stored_filename=stored_filename,
            mime_type=file.content_type,
            file_size=len(contents),
            target_role=target_role,
            job_description=job_description,
            status=ResumeStatus.UPLOADED,
        )
        resume_repository.create_resume(db, resume)
        resume_repository.commit(db)
        resume_repository.refresh(db, resume)

        resume_service = ResumeService()

        try:
            extracted_text = resume_service.extract_text(contents)
            generation = resume_service.analyze_resume(extracted_text, target_role, job_description)
        except Exception as ai_error:
            resume_repository.mark_failed(resume)
            resume_analysis_repository.create_analysis(db, ResumeAnalysis(
                resume_id=resume.id,
                ats_score=0,
                strengths=[],
                weaknesses=[],
                suggestions=[],
                provider="unknown",
                model="unknown",
                processing_time_ms=0,
                status=AnalysisStatus.FAILED,
                error_message=str(ai_error)[:500],
            ))
            resume_repository.commit(db)
            raise

        result = generation.data

        resume.extracted_text = extracted_text

        analysis = ResumeAnalysis(
            resume_id=resume.id,
            ats_score=result.ats_score,
            strengths=result.strengths,
            weaknesses=result.weaknesses,
            suggestions=result.suggestions,
            provider=generation.provider,
            model=generation.model,
            processing_time_ms=generation.processing_time_ms,
            status=AnalysisStatus.SUCCESS,
        )
        resume_analysis_repository.create_analysis(db, analysis)
        resume_repository.mark_analyzed(resume)
        resume_repository.commit(db)
        resume_repository.refresh(db, analysis)

        return ResumeAnalysisResponse(
            resume_id=resume.id,
            analysis_id=analysis.id,
            target_role=resume.target_role,
            ats_score=result.ats_score,
            strengths=result.strengths,
            weaknesses=result.weaknesses,
            suggestions=result.suggestions,
        )

    except HTTPException:
        raise
    except ValueError as error :
        raise HTTPException(status_code=400, detail=str(error))
    except Exception :
        logger.exception("Resume analysis failed")
        raise HTTPException(status_code=500, detail=("Resume analysis failed"))

@router.post(
    "/{resume_id}/retry",
    response_model=ResumeAnalysisResponse,
)
@limiter.limit(
    settings.RESUME_ANALYSIS_DAILY_LIMIT,
    key_func=account_or_ip_key,
)
@limiter.limit("10/hour")
async def retry_resume_analysis(
    request: Request,
    resume_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    resume = resume_repository.get_by_id(
        db,
        resume_id,
    )

    if (
        resume is None
        or resume.user_id != current_user.id
    ):
        raise HTTPException(
            status_code=404,
            detail="Resume not found",
        )

    if resume.status != ResumeStatus.FAILED:
        raise HTTPException(
            status_code=409,
            detail=(
                "Resume analysis can only be retried "
                "after a failed analysis"
            ),
        )

    try:
        storage = get_storage_backend()
        contents = await storage.read(
            resume.stored_filename,
        )
    except Exception as error:
        logger.exception(
            "Unable to read stored resume for retry: "
            "resume_id=%s user_id=%s",
            resume.id,
            current_user.id,
        )

        raise HTTPException(
            status_code=503,
            detail="Unable to access the uploaded resume",
        ) from error

    try:
        resume_service = ResumeService()
        extracted_text = resume_service.extract_text(
            contents,
        )
        generation = resume_service.analyze_resume(
            extracted_text,
            resume.target_role,
            resume.job_description,
        )
    except Exception as error:
        logger.exception(
            "Resume analysis retry failed: "
            "resume_id=%s user_id=%s",
            resume.id,
            current_user.id,
        )

        resume_repository.mark_failed(resume)

        resume_analysis_repository.create_analysis(
            db,
            ResumeAnalysis(
                resume_id=resume.id,
                ats_score=0,
                strengths=[],
                weaknesses=[],
                suggestions=[],
                provider="unknown",
                model="unknown",
                processing_time_ms=0,
                status=AnalysisStatus.FAILED,
                error_message=str(error)[:500],
            ),
        )
        resume_repository.commit(db)

        raise HTTPException(
            status_code=503,
            detail=(
                "Resume analysis could not be completed. "
                "Please try again shortly."
            ),
        ) from error

    result = generation.data

    resume.extracted_text = extracted_text

    analysis = ResumeAnalysis(
        resume_id=resume.id,
        ats_score=result.ats_score,
        strengths=result.strengths,
        weaknesses=result.weaknesses,
        suggestions=result.suggestions,
        provider=generation.provider,
        model=generation.model,
        processing_time_ms=generation.processing_time_ms,
        status=AnalysisStatus.SUCCESS,
    )

    resume_analysis_repository.create_analysis(
        db,
        analysis,
    )
    resume_repository.mark_analyzed(resume)
    resume_repository.commit(db)
    resume_repository.refresh(db, analysis)

    return ResumeAnalysisResponse(
        resume_id=resume.id,
        analysis_id=analysis.id,
        target_role=resume.target_role,
        ats_score=analysis.ats_score,
        strengths=analysis.strengths,
        weaknesses=analysis.weaknesses,
        suggestions=analysis.suggestions,
    )

@router.get(
    "/",
    response_model=list[ResumeSummary],
)
def list_resumes(
    limit: int = Query(
        default=20,
        ge=1,
        le=50,
    ),
    offset: int = Query(
        default=0,
        ge=0,
    ),
        status: ResumeStatus | None = Query(
        default=None,
    ),
    search: str | None = Query(
        default=None,
        min_length=1,
        max_length=100,
    ),
    sort: Literal[
        "newest",
        "oldest",
    ] = Query(
        default="newest",
    ),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return resume_repository.get_user_resumes(
        db,
        current_user.id,
        limit=limit,
        offset=offset,
        resume_status=status,
        search_query=search,
        sort_order=sort,
    )
    
@router.get(
    "/statistics",
    response_model=ResumeStatisticsResponse,
)
def get_resume_statistics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return resume_repository.get_user_resume_statistics(
        db,
        current_user.id,
    )    

@router.get(
    "/{resume_id}/analyses",
    response_model=list[ResumeAnalysisHistoryResponse],
)
def list_resume_analysis_history(
    resume_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    resume = resume_repository.get_by_id(
        db,
        resume_id,
    )

    if (
        resume is None
        or resume.user_id != current_user.id
    ):
        raise HTTPException(
            status_code=404,
            detail="Resume not found",
        )

    return resume_analysis_repository.get_analysis_history(
        db,
        resume.id,
    )
    
@router.post(
    "/{resume_id}/reanalyze",
    response_model=ResumeAnalysisResponse,
)
@limiter.limit(
    settings.RESUME_ANALYSIS_DAILY_LIMIT,
    key_func=account_or_ip_key,
)
@limiter.limit("10/hour")
async def reanalyze_resume(
    request: Request,
    resume_id: int,
    payload: ResumeReanalyzeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    resume = resume_repository.get_by_id(
        db,
        resume_id,
    )

    if (
        resume is None
        or resume.user_id != current_user.id
    ):
        raise HTTPException(
            status_code=404,
            detail="Resume not found",
        )

    try:
        storage = get_storage_backend()
        contents = await storage.read(
            resume.stored_filename,
        )
    except Exception as error:
        logger.exception(
            "Unable to read stored resume for reanalysis: "
            "resume_id=%s user_id=%s",
            resume.id,
            current_user.id,
        )

        raise HTTPException(
            status_code=503,
            detail="Unable to access the uploaded resume",
        ) from error

    try:
        resume_service = ResumeService()

        extracted_text = resume_service.extract_text(
            contents,
        )

        generation = resume_service.analyze_resume(
            extracted_text,
            payload.target_role,
            payload.job_description,
        )
    except Exception as error:
        logger.exception(
            "Resume reanalysis failed: "
            "resume_id=%s user_id=%s",
            resume.id,
            current_user.id,
        )

        if resume.status != ResumeStatus.ANALYZED:
            resume_repository.mark_failed(resume)

        resume_analysis_repository.create_analysis(
            db,
            ResumeAnalysis(
                resume_id=resume.id,
                ats_score=0,
                strengths=[],
                weaknesses=[],
                suggestions=[],
                provider="unknown",
                model="unknown",
                processing_time_ms=0,
                status=AnalysisStatus.FAILED,
                error_message=str(error)[:500],
            ),
        )
        resume_repository.commit(db)

        raise HTTPException(
            status_code=503,
            detail=(
                "Resume reanalysis could not be completed. "
                "Please try again shortly."
            ),
        ) from error

    result = generation.data

    resume.target_role = payload.target_role
    resume.job_description = payload.job_description
    resume.extracted_text = extracted_text

    analysis = ResumeAnalysis(
        resume_id=resume.id,
        ats_score=result.ats_score,
        strengths=result.strengths,
        weaknesses=result.weaknesses,
        suggestions=result.suggestions,
        provider=generation.provider,
        model=generation.model,
        processing_time_ms=generation.processing_time_ms,
        status=AnalysisStatus.SUCCESS,
    )

    resume_analysis_repository.create_analysis(
        db,
        analysis,
    )
    resume_repository.mark_analyzed(resume)
    resume_repository.commit(db)
    resume_repository.refresh(db, analysis)

    return ResumeAnalysisResponse(
        resume_id=resume.id,
        analysis_id=analysis.id,
        target_role=resume.target_role,
        ats_score=analysis.ats_score,
        strengths=analysis.strengths,
        weaknesses=analysis.weaknesses,
        suggestions=analysis.suggestions,
    )

@router.get(
    "/{resume_id}/file",
    response_class=Response,
)
@limiter.limit(
    "30/hour",
    key_func=account_or_ip_key,
)
async def download_resume_file(
    request: Request,
    resume_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    resume = resume_repository.get_by_id(
        db,
        resume_id,
    )

    if (
        resume is None
        or resume.user_id != current_user.id
    ):
        raise HTTPException(
            status_code=404,
            detail="Resume not found",
        )

    try:
        storage = get_storage_backend()
        contents = await storage.read(
            resume.stored_filename,
        )
    except Exception as error:
        logger.exception(
            "Resume download failed: "
            "resume_id=%s user_id=%s",
            resume.id,
            current_user.id,
        )

        raise HTTPException(
            status_code=503,
            detail="Unable to download the resume",
        ) from error

    encoded_filename = quote(
        resume.original_filename,
        safe="",
    )

    return Response(
        content=contents,
        media_type="application/pdf",
        headers={
            "Content-Disposition": (
                "attachment; "
                f"filename*=UTF-8''{encoded_filename}"
            ),
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )

@router.get(
    '/{resume_id}',
    response_model=ResumeDetail,
)
def get_resume(
    resume_id : int,
    current_user : User = Depends(get_current_user),
    db : Session = Depends(get_db),
):
    resume = resume_repository.get_by_id(db, resume_id)

    if resume is None or resume.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Resume not found")

    return resume

@router.get('/{resume_id}/analysis', response_model=ResumeAnalysisResponse)
def get_resume_analysis(
    resume_id : int,
    current_user : User = Depends(get_current_user),
    db : Session = Depends(get_db),
):
    resume = resume_repository.get_by_id(db, resume_id)

    if resume is None or resume.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Resume not found")

    analysis = resume_analysis_repository.get_latest_analysis(db, resume.id)

    if resume.status != ResumeStatus.ANALYZED:
        raise HTTPException(
            status_code=404,
            detail="No successful analysis found for this resume",
        )

    analysis = resume_analysis_repository.get_latest_analysis(
        db,
        resume.id,
        successful_only=True,
    )

    if analysis is None:
        raise HTTPException(
            status_code=404,
            detail="No successful analysis found for this resume",
        )
        
    return ResumeAnalysisResponse(
        resume_id=resume.id,
        analysis_id=analysis.id,
        target_role=resume.target_role,
        ats_score=analysis.ats_score,
        strengths=analysis.strengths,
        weaknesses=analysis.weaknesses,
        suggestions=analysis.suggestions,
    )
    
@router.delete("/{resume_id}")
@limiter.limit("10/hour")
async def delete_resume(
    request: Request,
    resume_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    resume = resume_repository.get_by_id(
        db,
        resume_id,
    )

    if (
        resume is None
        or resume.user_id != current_user.id
    ):
        raise HTTPException(
            status_code=404,
            detail="Resume not found",
        )

    try:
        storage = get_storage_backend()

        await ResumeService.delete_resume(
            db,
            resume,
            storage,
        )
    except Exception as error:
        logger.exception(
            "Resume deletion failed: "
            "resume_id=%s user_id=%s",
            resume_id,
            current_user.id,
        )

        raise HTTPException(
            status_code=503,
            detail="Unable to delete resume",
        ) from error

    return {
        "message": "Resume deleted permanently",
    }
