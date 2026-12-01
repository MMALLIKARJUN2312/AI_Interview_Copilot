"use client";

import {
  Code2,
  Download,
  Laptop2,
  MessagesSquare,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  use,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import { ProtectedRoute } from "@/components/protected-route";
import { ScoreList } from "@/components/score-list";
import { ScoreRing } from "@/components/score-ring";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError, api } from "@/lib/api";
import {
  buildResumeReport,
  createResumeReportFilename,
} from "@/lib/resume-report";
import type {
  ResumeAnalysisResponse,
  ResumeAnalysisHistoryItem,
  ResumeDetail,
  RoundType,
} from "@/lib/types";

const ROUND_OPTIONS: {
  round_type: RoundType;
  icon: typeof Code2;
  title: string;
  description: string;
  defaultEnabled: boolean;
  defaultCount: number;
}[] = [
  {
    round_type: "dsa_coding",
    icon: Code2,
    title: "DSA coding round",
    description: "Algorithmic problems judged by real input/output test cases.",
    defaultEnabled: true,
    defaultCount: 2,
  },
  {
    round_type: "machine_coding",
    icon: Laptop2,
    title: "Machine coding round",
    description: "Build a small working system, reviewed on design and correctness.",
    defaultEnabled: true,
    defaultCount: 1,
  },
  {
    round_type: "general",
    icon: MessagesSquare,
    title: "General round",
    description: "Behavioral, technical, and system-design questions, answered in writing.",
    defaultEnabled: true,
    defaultCount: 2,
  },
];

function formatAnalysisAttemptDate(
  value: string,
): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
}

function ResumeDetail({ resumeId }: { resumeId: number }) {
  const router = useRouter();
  const [resume, setResume] =
    useState<ResumeDetail | null>(null);
  const [analysis, setAnalysis] = useState<ResumeAnalysisResponse | null>(
    null,
  );
  const [historyRevision, setHistoryRevision] = useState(0);
  const [historyResult, setHistoryResult] = useState<{
    revision: number;
    attempts: ResumeAnalysisHistoryItem[] | null;
  } | null>(null);

  const isHistoryLoading = historyResult?.revision !== historyRevision;
  const analysisHistory = historyResult?.attempts ?? null;

  function refreshAnalysisHistory(): void {
    setHistoryRevision((revision) => revision + 1);
  }

  const [loadError, setLoadError] = useState<string | null>(null);
  const [roundState, setRoundState] = useState(() =>
    Object.fromEntries(
      ROUND_OPTIONS.map((option) => [
        option.round_type,
        { enabled: option.defaultEnabled, count: option.defaultCount },
      ]),
    ) as Record<RoundType, { enabled: boolean; count: number }>,
  );
  const [isStarting, setIsStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [
    isDownloadingResume,
    setIsDownloadingResume,
  ] = useState(false);
  const [downloadError, setDownloadError] =
    useState<string | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] =
  useState("");
  const [deleteError, setDeleteError] =
    useState<string | null>(null);
  const [isDeleting, setIsDeleting] =
    useState(false);
  const [retryError, setRetryError] =
    useState<string | null>(null);
  const [isRetryingAnalysis, setIsRetryingAnalysis] =
    useState(false);
  const [targetRoleInput, setTargetRoleInput] =
    useState("");
  const [jobDescriptionInput, setJobDescriptionInput] =
    useState("");
  const [reanalyzeError, setReanalyzeError] =
    useState<string | null>(null);
  const [reanalyzeSuccessRole, setReanalyzeSuccessRole] =
    useState<string | null>(null);
  const [isReanalyzing, setIsReanalyzing] =
    useState(false);

useEffect(() => {
    api
      .getResume(resumeId)
      .then((result) => {
        setResume(result);
        setTargetRoleInput(result.target_role);
        setJobDescriptionInput(
          result.job_description ?? "",
        );
      })
      .catch(() => setLoadError("Unable to load this resume."));

    api
      .getResumeAnalysis(resumeId)
      .then(setAnalysis)
      .catch((err) => {
        if (!(err instanceof ApiError && err.status === 404)) {
          setLoadError("Unable to load the analysis for this resume.");
        }
      });
  }, [resumeId]);

  useEffect(() => {
    let ignore = false;

    void api.listResumeAnalysisHistory(resumeId).then(
      (attempts) => {
        if (!ignore) {
          setHistoryResult({ revision: historyRevision, attempts });
        }
      },
      () => {
        if (!ignore) {
          setHistoryResult({ revision: historyRevision, attempts: null });
        }
      },
    );

    return () => {
      ignore = true;
    };
  }, [resumeId, historyRevision]);

  async function handleStartInterview() {
    setStartError(null);

    const rounds = ROUND_OPTIONS.filter(
      (option) => roundState[option.round_type].enabled,
    ).map((option) => ({
      round_type: option.round_type,
      num_questions: roundState[option.round_type].count,
    }));

    if (rounds.length === 0) {
      setStartError("Select at least one round to include.");
      return;
    }

    setIsStarting(true);

    try {
      const result = await api.startInterview({ resumeId, rounds });
      router.push(`/interview/${result.session.id}`);
    } catch (err) {
      setStartError(
        err instanceof ApiError
          ? err.message
          : "Could not start the interview. Please try again.",
      );
      setIsStarting(false);
    }
  }

  async function handleReanalyze(
  event: FormEvent<HTMLFormElement>,
): Promise<void> {
  event.preventDefault();
  setReanalyzeSuccessRole(null);

  const normalizedTargetRole =
    targetRoleInput.trim();

  if (
    normalizedTargetRole.length < 2 ||
    normalizedTargetRole.length > 150
  ) {
    setReanalyzeError(
      "Target role must contain between 2 and 150 characters.",
    );
    return;
  }

  setReanalyzeError(null);
  setIsReanalyzing(true);

  try {
    const result = await api.reanalyzeResume({
      resumeId,
      targetRole: normalizedTargetRole,
      jobDescription:
        jobDescriptionInput.trim() || undefined,
    });

    setAnalysis(result);
    setReanalyzeSuccessRole(result.target_role);

    setResume((currentResume) =>
      currentResume
        ? {
            ...currentResume,
            target_role: normalizedTargetRole,
            job_description:
              jobDescriptionInput.trim() || null,
            status: "analyzed",
          }
        : currentResume,
    );
    } finally {
    setIsReanalyzing(false);
    refreshAnalysisHistory();
  }
}

  async function handleRetryAnalysis(): Promise<void> {
  setRetryError(null);
  setIsRetryingAnalysis(true);

  try {
    const result = await api.retryResumeAnalysis(
      resumeId,
    );

    setAnalysis(result);

    setResume((currentResume) =>
      currentResume
        ? {
            ...currentResume,
            status: "analyzed",
          }
        : currentResume,
    );
  } finally {
    setIsRetryingAnalysis(false);
    refreshAnalysisHistory();
  }
}

async function handleDownloadResume(): Promise<void> {
  if (!resume) {
    return;
  }

  setDownloadError(null);
  setIsDownloadingResume(true);

  try {
    const file = await api.downloadResumeFile(
      resumeId,
    );

    const downloadUrl =
      URL.createObjectURL(file);
    const downloadLink =
      document.createElement("a");

    downloadLink.href = downloadUrl;
    downloadLink.download =
      resume.original_filename;

    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(downloadUrl);
    }, 0);
  } catch (error) {
    setDownloadError(
      error instanceof ApiError
        ? error.message
        : "Unable to download this resume.",
    );
  } finally {
    setIsDownloadingResume(false);
  }
}

  function handleDownloadReport(): void {
  if (!resume || !analysis) {
    return;
  }

  const report = buildResumeReport({
    resume,
    analysis,
  });

  const blob = new Blob(
    [report],
    {
      type: "text/markdown;charset=utf-8",
    },
  );

  const downloadUrl = URL.createObjectURL(blob);
  const downloadLink = document.createElement("a");

  downloadLink.href = downloadUrl;
  downloadLink.download =
    createResumeReportFilename(resume);

  document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();

  window.setTimeout(() => {
    URL.revokeObjectURL(downloadUrl);
  }, 0);
}

  async function handleDeleteResume(
  event: FormEvent<HTMLFormElement>,
): Promise<void> {
  event.preventDefault();
  setDeleteError(null);

  if (deleteConfirmation !== "DELETE") {
    setDeleteError(
      'Enter the exact word "DELETE" to confirm.',
    );
    return;
  }

  setIsDeleting(true);

  try {
    await api.deleteResume(resumeId);
    router.replace("/dashboard");
  } catch (error) {
    setDeleteError(
      error instanceof ApiError
        ? error.message
        : "Unable to delete this resume. Please try again.",
    );
    setIsDeleting(false);
  }
}

  if (loadError) {
    return (
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <p className="text-sm text-destructive">{loadError}</p>
      </div>
    );
  }

  if (!resume) {
    return (
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <div className="animate-fade-in-up mb-6 flex items-center justify-between gap-2">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            {resume.target_role}
          </h1>
          <p className="text-sm text-muted-foreground">
            {resume.original_filename}
          </p>
        </div>
        {downloadError && (
          <p
            role="alert"
            className="mb-6 text-sm text-destructive"
          >
            {downloadError}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isDownloadingResume}
            onClick={() =>
              void handleDownloadResume()
            }
          >
            <Download className="size-4" />
            {isDownloadingResume
              ? "Downloading…"
              : "Download PDF"}
          </Button>

          <Badge
            variant={
              resume.status === "analyzed"
                ? "success"
                : resume.status === "failed"
                  ? "destructive"
                  : "secondary"
            }
          >
            {resume.status}
          </Badge>
        </div>
      </div>

      {resume.status === "failed" && (
        <Card className="animate-fade-in-up mb-6">
          <CardContent className="flex flex-col gap-4 pt-6">
            <div>
              <p className="text-sm font-medium text-destructive">
                Analysis failed for this resume.
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Your uploaded PDF is still available. Retry the
                analysis without uploading it again.
              </p>
            </div>

            {retryError && (
              <p
                role="alert"
                className="text-sm text-destructive"
              >
                {retryError}
              </p>
            )}

            <Button
              type="button"
              className="w-fit"
              onClick={() => void handleRetryAnalysis()}
              disabled={isRetryingAnalysis || isDeleting}
            >
              <RotateCcw className="size-4" />
              {isRetryingAnalysis
                ? "Retrying analysis…"
                : "Retry analysis"}
            </Button>
          </CardContent>
        </Card>
      )}

      {analysis && (
        <Card id="ats-report" className="animate-fade-in-up mb-6 scroll-mt-24">
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle>ATS Score</CardTitle>
                <CardDescription className="mt-1">
                  How well this resume matches a &ldquo;{analysis.target_role}
                  &rdquo; hiring pipeline.
                </CardDescription>
              </div>
              <ScoreRing score={analysis.ats_score} />
            </div>
          </CardHeader>
<CardContent className="flex flex-col gap-5">
  <ScoreList
    title="Strengths"
    items={analysis.strengths}
    kind="positive"
  />

  <ScoreList
    title="Weaknesses"
    items={analysis.weaknesses}
    kind="negative"
  />

  <ScoreList
    title="Suggestions"
    items={analysis.suggestions}
    kind="suggestion"
  />

  <div className="border-t border-border pt-5">
    <Button
      type="button"
      variant="outline"
      className="w-fit"
      onClick={handleDownloadReport}
    >
      <Download className="size-4" />
      Download analysis report
    </Button>
  </div>
</CardContent>
        </Card>
      )}

        <Card className="animate-fade-in-up mb-6">
          <CardHeader>
            <CardTitle>Analysis attempts</CardTitle>
            <CardDescription>
              Your latest resume analysis attempts, including any
              recovered failures.
            </CardDescription>
          </CardHeader>

          <CardContent>
            {isHistoryLoading ? (
            <p role="status" className="text-sm text-muted-foreground">
              Loading analysis attempts…
            </p>
          ) : analysisHistory === null ? (
            <div className="flex flex-wrap items-center gap-3">
              <p role="alert" className="text-sm text-destructive">
                Unable to load analysis attempts.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={refreshAnalysisHistory}
              >
                Reload history
              </Button>
            </div>
          ) : analysisHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No analysis attempts recorded yet.
            </p>
          ) : null}
          {!isHistoryLoading && analysisHistory && analysisHistory.length > 0 && (
            <ol className="space-y-3">
              {analysisHistory.map((attempt, index) => (
                <li
                  key={attempt.id}
                  className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium">
                        Attempt {analysisHistory.length - index}
                      </p>

                      <Badge
                        variant={
                          attempt.status === "success"
                            ? "success"
                            : "destructive"
                        }
                      >
                        {attempt.status}
                      </Badge>
                    </div>

                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatAnalysisAttemptDate(
                        attempt.created_at,
                      )}
                    </p>

                    {attempt.status === "failed" && (
                      <p className="mt-2 text-sm text-muted-foreground">
                        This attempt did not produce a resume analysis.
                      </p>
                    )}
                  </div>

                  {attempt.status === "success" && (
                    <p className="text-sm font-medium">
                      ATS score: {attempt.ats_score}/100
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
          </CardContent>
        </Card>

      <Card className="animate-fade-in-up mb-6">
  <CardHeader>
    <CardTitle>Tailor this analysis</CardTitle>
    <CardDescription>
      Reuse this uploaded resume for a different role or
      job description. A new analysis attempt is saved.
    </CardDescription>
  </CardHeader>

  <CardContent>
    <form
      className="flex flex-col gap-4"
      onSubmit={handleReanalyze}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reanalyze-target-role">
          Target role
        </Label>

        <Input
          id="reanalyze-target-role"
          value={targetRoleInput}
          minLength={2}
          maxLength={150}
          required
          disabled={isReanalyzing}
          onChange={(event) => {
            setTargetRoleInput(event.target.value);
            setReanalyzeError(null);
          }}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reanalyze-job-description">
          Job description
          <span className="ml-1 text-muted-foreground">
            (optional)
          </span>
        </Label>

        <Textarea
          id="reanalyze-job-description"
          value={jobDescriptionInput}
          maxLength={10_000}
          disabled={isReanalyzing}
          placeholder="Paste the key responsibilities and requirements for this role."
          onChange={(event) => {
            setJobDescriptionInput(
              event.target.value,
            );
            setReanalyzeError(null);
          }}
        />
      </div>

      {reanalyzeError && (
  <div role="alert" className="space-y-1">
    <p className="text-sm text-destructive">{reanalyzeError}</p>
    {analysis && (
      <p className="text-sm text-muted-foreground">
        The report shown above is the last result loaded for{" "}
        <strong>{analysis.target_role}</strong>.
      </p>
    )}
  </div>
)}

{reanalyzeSuccessRole !== null && (
  <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
    <p>Analysis updated for {reanalyzeSuccessRole}.</p>
    <a
      href="#ats-report"
      className="font-medium text-primary underline underline-offset-4"
    >
      View updated report
    </a>
  </div>
)}

      <Button
        type="submit"
        className="w-fit"
        disabled={
          isReanalyzing ||
          isDeleting ||
          targetRoleInput.trim().length < 2
        }
      >
        <RotateCcw className="size-4" />
        {isReanalyzing
          ? "Analyzing resume…"
          : "Reanalyze for this role"}
      </Button>
    </form>
  </CardContent>
</Card>

      {resume.status === "analyzed" && (
        <Card className="animate-fade-in-up" style={{ animationDelay: "0.1s" }}>
          <CardHeader>
            <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-[linear-gradient(135deg,var(--brand-from),var(--brand-to))] text-primary-foreground shadow-sm">
              <MessagesSquare className="size-5" />
            </div>
            <CardTitle>Start a mock interview</CardTitle>
            <CardDescription>
              A real interview loop, built from this resume and role. Choose which
              rounds to include.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-3">
              {ROUND_OPTIONS.map((option) => {
                const state = roundState[option.round_type];
                const Icon = option.icon;

                return (
                  <div
                    key={option.round_type}
                    className="flex items-start gap-3 rounded-xl border border-border bg-background/40 p-3"
                  >
                    <input
                      type="checkbox"
                      checked={state.enabled}
                      onChange={(event) =>
                        setRoundState((prev) => ({
                          ...prev,
                          [option.round_type]: { ...prev[option.round_type], enabled: event.target.checked },
                        }))
                      }
                      className="mt-1 size-4 accent-[var(--primary)]"
                      aria-label={`Include ${option.title}`}
                    />
                    <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{option.title}</p>
                      <p className="text-xs text-muted-foreground">{option.description}</p>
                    </div>
                    <Input
                      type="number"
                      min={1}
                      max={5}
                      disabled={!state.enabled}
                      value={state.count}
                      onChange={(event) =>
                        setRoundState((prev) => ({
                          ...prev,
                          [option.round_type]: {
                            ...prev[option.round_type],
                            count: Math.max(1, Math.min(5, Number(event.target.value))),
                          },
                        }))
                      }
                      className="w-16 shrink-0"
                    />
                  </div>
                );
              })}
            </div>
            {startError && (
              <p className="text-sm text-destructive">{startError}</p>
            )}
            <Button
              onClick={handleStartInterview}
              disabled={isStarting || isReanalyzing}
              className="w-fit"
            >
              {isStarting ? "Starting…" : "Start interview"}
            </Button>
          </CardContent>
        </Card>
      )}
      <Card className="animate-fade-in-up mt-6 border-destructive/40">
  <CardHeader>
    <CardTitle className="flex items-center gap-2 text-base text-destructive">
      <Trash2 className="size-4" />
      Delete resume
    </CardTitle>

    <CardDescription>
      Permanently delete this resume, its uploaded PDF,
      analysis and every interview session created from it.
      This action cannot be undone.
    </CardDescription>
  </CardHeader>

  <CardContent>
    <form
      className="flex max-w-md flex-col gap-4"
      onSubmit={handleDeleteResume}
    >
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
        <p className="font-medium">
          {resume.original_filename}
        </p>
        <p className="mt-1 text-muted-foreground">
          Enter DELETE below to permanently remove this
          resume and its related data.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="delete-resume-confirmation"
          className="text-sm font-medium"
        >
          Enter DELETE to confirm
        </label>

        <Input
          id="delete-resume-confirmation"
          type="text"
          autoComplete="off"
          placeholder="DELETE"
          required
          value={deleteConfirmation}
          onChange={(event) =>
            setDeleteConfirmation(
              event.target.value,
            )
          }
        />
      </div>

      {deleteError && (
        <p
          role="alert"
          className="text-sm text-destructive"
        >
          {deleteError}
        </p>
      )}

      <Button
        type="submit"
        variant="destructive"
        className="w-fit"
        disabled={
          isDeleting ||
          deleteConfirmation !== "DELETE"
        }
      >
        <Trash2 className="size-4" />
        {isDeleting
          ? "Deleting resume…"
          : "Permanently delete resume"}
      </Button>
    </form>
  </CardContent>
</Card>
    </div>
  );
}

export default function ResumeDetailPage({
  params,
}: {
  params: Promise<{ resumeId: string }>;
}) {
  const { resumeId } = use(params);

  return (
    <ProtectedRoute>
      <ResumeDetail key={resumeId} resumeId={Number(resumeId)} />
    </ProtectedRoute>
  );
}
