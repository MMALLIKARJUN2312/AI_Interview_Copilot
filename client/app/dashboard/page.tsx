"use client";

import {
  Download,
  FileText,
  Inbox,
  KeyRound,
  LogOut,
  MessagesSquare,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useState,
  type FormEvent,
} from "react";

import { ProtectedRoute } from "@/components/protected-route";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type {
  InterviewProgressPoint,
  InterviewSessionSort,
  InterviewSessionStatus,
  InterviewStatistics,
  ResumeSummary,
  ResumeStatistics,
  ResumeStatus,
  ResumeSort,
  SessionSummary,
} from "@/lib/types";

const DASHBOARD_PAGE_SIZE = 10;
type SessionStatusFilter =
  | "all"
  | InterviewSessionStatus;

type ResumeStatusFilter =
  | "all"
  | ResumeStatus;

function appendUniqueById<T extends { id: number }>(
  currentItems: T[],
  newItems: T[],
): T[] {
  const itemsById = new Map(
    currentItems.map((item) => [item.id, item]),
  );

  for (const item of newItems) {
    itemsById.set(item.id, item);
  }

  return Array.from(itemsById.values());
}

function statusVariant(
  status: string,
): "success" | "destructive" | "secondary" {
  if (status === "analyzed" || status === "completed") return "success";
  if (status === "failed" || status === "abandoned") return "destructive";
  return "secondary";
}

function EmptyState({
  icon: Icon,
  message,
}: {
  icon: typeof Inbox;
  message: string;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-6 text-center text-sm text-muted-foreground">
        <div className="flex size-10 items-center justify-center rounded-full bg-muted">
          <Icon className="size-5" />
        </div>
        {message}
      </CardContent>
    </Card>
  );
}

function formatRoleForCsv(role: string): string {
  const startsWithFormulaMarker = /^[=+\-@＝＋－＠]/u.test(
    role.trimStart(),
  );

  const startsWithControlCharacter =
    role.startsWith("\t") ||
    role.startsWith("\r") ||
    role.startsWith("\n");

  return startsWithFormulaMarker || startsWithControlCharacter
    ? `Role: ${role}`
    : role;
}

function formatProgressDate(
  value: string,
): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString(
    undefined,
    {
      month: "short",
      day: "numeric",
    },
  );
}

function DashboardContent() {
  const router = useRouter();
  const {
    user,
    changePassword,
    deleteAccount,
    logoutAll,
    updateProfile,
  } = useAuth();

  const [resumes, setResumes] =
    useState<ResumeSummary[] | "error" | null>(null);
  const [resumeListRequestVersion, setResumeListRequestVersion] = useState(0);
  const [resumeSort, setResumeSort] =
    useState<ResumeSort>("newest");
  const [resumeStatusFilter, setResumeStatusFilter] =
    useState<ResumeStatusFilter>("all");
  const [resumeSearchInput, setResumeSearchInput] =
    useState("");
  const [resumeSearchQuery, setResumeSearchQuery] =
    useState("");
  const [sessionStatusFilter, setSessionStatusFilter] =
    useState<SessionStatusFilter>("all");
  const [sessionSort, setSessionSort] =
    useState<InterviewSessionSort>("newest");
  const [sessionSearchInput, setSessionSearchInput] =
    useState("");
  const [sessionSearchQuery, setSessionSearchQuery] =
    useState("");
  const [sessions, setSessions] =
    useState<SessionSummary[] | null>(null);
  const [statistics, setStatistics] =
    useState<InterviewStatistics | "error" | null>(null);
  const [statisticsRequestVersion, setStatisticsRequestVersion] = useState(0);
  const [interviewProgress, setInterviewProgress] =
    useState<InterviewProgressPoint[] | "error" | null>(null);
  const [progressRequestVersion, setProgressRequestVersion] = useState(0);
  const [progressRole, setProgressRole] = useState("");

  const progressPoints = Array.isArray(interviewProgress)
    ? interviewProgress
    : [];
  const progressRoles = [...new Set(
    progressPoints.map((point) => point.target_role),
  )].sort((a, b) => a.localeCompare(b));

  const activeProgressRole = progressRoles.includes(progressRole)
    ? progressRole
    : "";

  const visibleProgress = activeProgressRole
    ? progressPoints.filter((point) => point.target_role === activeProgressRole)
    : progressPoints;
  const latestProgress = visibleProgress[visibleProgress.length - 1];

  const previousRoleProgress = latestProgress
    ? visibleProgress
        .slice(0, -1)
        .reverse()
        .find((point) => point.target_role === latestProgress.target_role)
    : undefined;

  const progressDelta =
    latestProgress && previousRoleProgress
      ? latestProgress.overall_score - previousRoleProgress.overall_score
      : null;
  const [hasMoreResumes, setHasMoreResumes] = useState(false);
  const [resumeStatistics, setResumeStatistics] =
    useState<ResumeStatistics | "error" | null>(null);
  const [resumeStatisticsRequestVersion, setResumeStatisticsRequestVersion] =
    useState(0);
  const [hasMoreSessions, setHasMoreSessions] = useState(false);
  const [isLoadingMoreResumes, setIsLoadingMoreResumes] =
  useState(false);
  const [isLoadingMoreSessions, setIsLoadingMoreSessions] =
  useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSigningOutAll, setIsSigningOutAll] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [profileFullName, setProfileFullName] =
  useState(user?.full_name ?? "");
  const [profileError, setProfileError] =
  useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] =
  useState<string | null>(null);
  const [isUpdatingProfile, setIsUpdatingProfile] =
  useState(false);
  const [deletePassword, setDeletePassword] =
  useState("");
  const [deleteConfirmation, setDeleteConfirmation] =
  useState("");
  const [deleteError, setDeleteError] =
  useState<string | null>(null);
  const [isDeletingAccount, setIsDeletingAccount] =
  useState(false);

useEffect(() => {
  let cancelled = false;

  async function loadResumes(): Promise<void> {
    setResumes(null);
    setHasMoreResumes(false);

    try {
      const resumeList = await api.listResumes({
        limit: DASHBOARD_PAGE_SIZE,
        offset: 0,
        sort: resumeSort,
        ...(resumeStatusFilter === "all"
          ? {}
          : { status: resumeStatusFilter }),
        ...(resumeSearchQuery
          ? { search: resumeSearchQuery }
          : {}),
      });

      if (cancelled) {
        return;
      }

      setResumes(resumeList);
      setHasMoreResumes(
        resumeList.length === DASHBOARD_PAGE_SIZE,
      );
    } catch (error) {
      if (!cancelled) {
        setResumes("error");
        setHasMoreResumes(false);
        setError(
          error instanceof ApiError
            ? error.message
            : "Unable to load your resumes right now.",
        );
      }
    }
  }

  void loadResumes();

  return () => {
    cancelled = true;
  };
}, [resumeSearchQuery, resumeSort, resumeStatusFilter, resumeListRequestVersion]);

useEffect(() => {
  let cancelled = false;

  async function loadStatistics(): Promise<void> {
    try {
      const result = await api.getInterviewStatistics();

      if (!cancelled) {
        setStatistics(result);
      }
    } catch {
      if (!cancelled) {
        setStatistics("error");
      }
    }
  }

  void loadStatistics();

  return () => {
    cancelled = true;
  };
}, [statisticsRequestVersion]);

useEffect(() => {
  let cancelled = false;

  async function loadInterviewProgress(): Promise<void> {
    try {
      const points = await api.getInterviewProgress(10);

      if (!cancelled) {
        setInterviewProgress(points);
      }
    } catch {
      if (!cancelled) {
        setInterviewProgress("error");
      }
    }
  }

  void loadInterviewProgress();

  return () => {
    cancelled = true;
  };
}, [progressRequestVersion]);

useEffect(() => {
  let cancelled = false;

  async function loadResumeStatistics(): Promise<void> {
    try {
      const result = await api.getResumeStatistics();

      if (!cancelled) {
        setResumeStatistics(result);
      }
    } catch {
      if (!cancelled) {
        setResumeStatistics("error");
      }
    }
  }

  void loadResumeStatistics();

  return () => {
    cancelled = true;
  };
}, [resumeStatisticsRequestVersion]);

useEffect(() => {
  let cancelled = false;

  async function loadSessions(): Promise<void> {
    setSessions(null);
    setError(null);

    try {
      const sessionList = await api.listSessions({
        limit: DASHBOARD_PAGE_SIZE,
        offset: 0,
        sort: sessionSort,
        ...(sessionStatusFilter === "all"
          ? {}
          : { status: sessionStatusFilter }),
        ...(sessionSearchQuery
          ? { search: sessionSearchQuery }
          : {}),
      });

      if (cancelled) {
        return;
      }

      setSessions(sessionList);
      setHasMoreSessions(
        sessionList.length === DASHBOARD_PAGE_SIZE,
      );
    } catch {
      if (!cancelled) {
        setSessions([]);
        setHasMoreSessions(false);
        setError(
          "Unable to load your interview sessions right now.",
        );
      }
    }
  }

  void loadSessions();

  return () => {
    cancelled = true;
  };
}, [sessionStatusFilter, sessionSearchQuery, sessionSort]);

async function handleLoadMoreResumes(): Promise<void> {
  if (
    !Array.isArray(resumes) ||
    isLoadingMoreResumes ||
    !hasMoreResumes
  ) {
    return;
  }

  setError(null);
  setIsLoadingMoreResumes(true);

  try {
    const nextPage = await api.listResumes({
      limit: DASHBOARD_PAGE_SIZE,
      offset: resumes.length,
      sort: resumeSort,
      ...(resumeStatusFilter === "all"
        ? {}
        : { status: resumeStatusFilter }),
      ...(resumeSearchQuery
        ? { search: resumeSearchQuery }
        : {}),
    });

    setResumes((currentResumes) =>
      Array.isArray(currentResumes)
        ? appendUniqueById(currentResumes, nextPage)
        : currentResumes,
    );

    setHasMoreResumes(
      nextPage.length === DASHBOARD_PAGE_SIZE,
    );
  } catch (error) {
    setError(
      error instanceof ApiError
        ? error.message
        : "Unable to load more resumes. Please try again.",
    );
  } finally {
    setIsLoadingMoreResumes(false);
  }
}

async function handleLoadMoreSessions(): Promise<void> {
  if (
    sessions === null ||
    isLoadingMoreSessions ||
    !hasMoreSessions
  ) {
    return;
  }

  setError(null);
  setIsLoadingMoreSessions(true);

  try {
    const nextPage = await api.listSessions({
      limit: DASHBOARD_PAGE_SIZE,
      offset: sessions.length,
      sort: sessionSort,
      ...(sessionStatusFilter === "all"
        ? {}
        : { status: sessionStatusFilter }),
      ...(sessionSearchQuery
        ? { search: sessionSearchQuery }
        : {}),
    });

    setSessions((currentSessions) =>
      currentSessions === null
        ? nextPage
        : appendUniqueById(currentSessions, nextPage),
    );

    setHasMoreSessions(
      nextPage.length === DASHBOARD_PAGE_SIZE,
    );
  } catch (error) {
    setError(
      error instanceof ApiError
        ? error.message
        : "Unable to load more interview sessions. Please try again.",
    );
  } finally {
    setIsLoadingMoreSessions(false);
  }
}

  async function handleLogoutAll(): Promise<void> {
    const confirmed = window.confirm(
      "Sign out from every device and browser? You will need to log in again.",
    );

    if (!confirmed) {
      return;
    }

    setError(null);
    setIsSigningOutAll(true);

    try {
      await logoutAll();
      router.replace("/login");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to sign out all sessions. Please try again.",
      );
    } finally {
      setIsSigningOutAll(false);
    }
  }

  async function handleUpdateProfile(
  event: FormEvent<HTMLFormElement>,
): Promise<void> {
  event.preventDefault();

  const normalizedName = profileFullName.trim();

  setProfileError(null);
  setProfileSuccess(null);

  if (
    normalizedName.length < 2 ||
    normalizedName.length > 100
  ) {
    setProfileError(
      "Your name must contain between 2 and 100 characters.",
    );
    return;
  }

  setIsUpdatingProfile(true);

  try {
    await updateProfile(normalizedName);
    setProfileFullName(normalizedName);
    setProfileSuccess("Profile updated successfully.");
  } catch (error) {
    setProfileError(
      error instanceof ApiError
        ? error.message
        : "Unable to update your profile. Please try again.",
    );
  } finally {
    setIsUpdatingProfile(false);
  }
}

  async function handleChangePassword(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setPasswordError(null);

    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    setIsChangingPassword(true);

    try {
      await changePassword(
        currentPassword,
        newPassword,
      );

      router.replace("/login");
    } catch (error) {
      setPasswordError(
        error instanceof ApiError
          ? error.message
          : "Unable to change your password. Please try again.",
      );
    } finally {
      setIsChangingPassword(false);
    }
  }

  async function handleDeleteAccount(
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

  setIsDeletingAccount(true);

  try {
    await deleteAccount(deletePassword);
    router.replace("/login");
  } catch (error) {
    setDeleteError(
      error instanceof ApiError
        ? error.message
        : "Unable to delete your account. Please try again.",
    );
  } finally {
    setIsDeletingAccount(false);
  }
}

function handleSessionSearch(
  event: FormEvent<HTMLFormElement>,
): void {
  event.preventDefault();
  setSessionSearchQuery(sessionSearchInput.trim());
}

function handleClearSessionSearch(): void {
  setSessionSearchInput("");
  setSessionSearchQuery("");
}

function handleResumeSearch(
  event: FormEvent<HTMLFormElement>,
): void {
  event.preventDefault();

  setResumeSearchQuery(
    resumeSearchInput.trim(),
  );
}

function handleClearResumeSearch(): void {
  setResumeSearchInput("");
  setResumeSearchQuery("");
}

function handleExportProgress(): void {
  if (visibleProgress.length === 0) return;

  const previousScoreByRole = new Map<string, number>();

const rows = [
  [
    "Completed at",
    "Target role",
    "Overall score",
    "Change vs previous exported score (points)",
  ],
  ...visibleProgress.map((point) => {
    const previousScore = previousScoreByRole.get(point.target_role);
    previousScoreByRole.set(point.target_role, point.overall_score);

    const scoreChange =
      previousScore === undefined
        ? ""
        : point.overall_score - previousScore;

    return [
      point.completed_at,
      formatRoleForCsv(point.target_role),
      String(point.overall_score),
      scoreChange === ""
        ? ""
        : `${scoreChange > 0 ? "+" : ""}${scoreChange}`,
    ];
  }),
];

  const csv = rows
    .map((row) =>
      row
        .map((value) => `"${value.replace(/"/g, '""')}"`)
        .join(","),
    )
    .join("\r\n");

  const blob = new Blob(["\uFEFF", csv], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `interview-score-history-${new Date()
    .toISOString()
    .slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

  return (
    <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
      <div className="animate-fade-in-up mb-8 flex items-center justify-between">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Dashboard</h1>
        <Button asChild>
          <Link href="/resume/new">
            <Plus className="size-4" />
            Upload resume
          </Link>
        </Button>
      </div>

      <section
  aria-labelledby="resume-insights-heading"
  className="mb-8"
>
  <h2
    id="resume-insights-heading"
    className="mb-3 text-lg font-medium"
  >
    Resume insights
  </h2>

{resumeStatistics === null ? (
  <p role="status" className="text-sm text-muted-foreground">
    Loading resume insights…
  </p>
) : resumeStatistics === "error" ? (
  <div className="flex flex-wrap items-center gap-3">
    <p role="alert" className="text-sm text-destructive">
      Unable to load resume insights.
    </p>
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => {
        setResumeStatistics(null);
        setResumeStatisticsRequestVersion((version) => version + 1);
      }}
    >
      Retry
    </Button>
  </div>
) : (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardContent className="p-4">
          <p className="text-sm text-muted-foreground">
            Total resumes
          </p>
          <p className="mt-1 text-2xl font-semibold">
            {resumeStatistics.total_resumes}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <p className="text-sm text-muted-foreground">
            Analyzed
          </p>
          <p className="mt-1 text-2xl font-semibold">
            {resumeStatistics.analyzed_resumes}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <p className="text-sm text-muted-foreground">
            Failed analyses
          </p>
          <p className="mt-1 text-2xl font-semibold">
            {resumeStatistics.failed_resumes}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <p className="text-sm text-muted-foreground">
            Average ATS score
          </p>
          <p className="mt-1 text-2xl font-semibold">
            {resumeStatistics.average_ats_score === null
              ? "—"
              : `${resumeStatistics.average_ats_score.toFixed(1)}/100`}
          </p>
        </CardContent>
      </Card>
    </div>
  )}
</section>

      <section
        aria-labelledby="progress-summary-heading"
        className="mb-8"
      >
        <h2
          id="progress-summary-heading"
          className="sr-only"
        >
          Interview progress summary
        </h2>

{statistics === null ? (
  <p role="status" className="text-sm text-muted-foreground">
    Loading progress summary…
  </p>
) : statistics === "error" ? (
  <div className="flex flex-wrap items-center gap-3">
    <p role="alert" className="text-sm text-destructive">
      Unable to load your interview progress summary.
    </p>
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => {
        setStatistics(null);
        setStatisticsRequestVersion((version) => version + 1);
      }}
    >
      Retry
    </Button>
  </div>
) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-sm text-muted-foreground">
                  Total interviews
                </p>
                <p className="mt-1 text-2xl font-semibold">
                  {statistics.total_sessions}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-sm text-muted-foreground">
                  In progress
                </p>
                <p className="mt-1 text-2xl font-semibold">
                  {statistics.in_progress_sessions}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-sm text-muted-foreground">
                  Completed
                </p>
                <p className="mt-1 text-2xl font-semibold">
                  {statistics.completed_sessions}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-sm text-muted-foreground">
                  Average score
                </p>
                <p className="mt-1 text-2xl font-semibold">
                  {statistics.average_score === null
                    ? "—"
                    : `${statistics.average_score.toFixed(1)}/100`}
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </section>

      <section
        aria-labelledby="interview-trend-heading"
        className="mb-8"
      >
        <Card>
          <CardHeader>
            <CardTitle
              id="interview-trend-heading"
              className="flex items-center gap-2 text-base"
            >
              <TrendingUp className="size-4" />
              Interview score trend
            </CardTitle>

          <CardDescription>
            Up to 10 recent completed interview scores, shown from oldest to newest.
          </CardDescription>
          </CardHeader>
          <CardContent>
            {visibleProgress.length > 0 && (
              <div className="mb-4 flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportProgress}
                >
                  <Download className="size-4" />
                  Export scores
                </Button>
              </div>
            )}
            {progressRoles.length > 1 && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Label htmlFor="interview-trend-role">Target role</Label>
              <select
                id="interview-trend-role"
                value={activeProgressRole}
                onChange={(event) => setProgressRole(event.target.value)}
                className="h-9 min-w-0 max-w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">All recent roles</option>
                {progressRoles.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>
          )}
          {latestProgress && (
            <div
              aria-live="polite"
              className="mb-4 space-y-1 rounded-lg border border-border p-3"
            >
              <p className="text-sm font-medium">
                Latest score: {latestProgress.overall_score}/100
                {" · "}
                {latestProgress.target_role}
              </p>

              <p className="text-sm text-muted-foreground">
                {progressDelta === null
                  ? "No earlier scored attempt for this role in the recent results."
                  : progressDelta === 0
                    ? "No change from the previous scored attempt for this role."
                    : `${progressDelta > 0 ? "+" : ""}${progressDelta} ${
                        Math.abs(progressDelta) === 1 ? "point" : "points"
                      } compared with the previous scored attempt for this role.`}
              </p>
            </div>
          )}
            {interviewProgress === null ? (
              <p role="status" className="text-sm text-muted-foreground">
                Loading score trend…
              </p>
            ) : interviewProgress === "error" ? (
              <div className="flex flex-wrap items-center gap-3">
                <p role="alert" className="text-sm text-destructive">
                  Unable to load your interview scores.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setInterviewProgress(null);
                    setProgressRequestVersion((version) => version + 1);
                  }}
                >
                  Retry
                </Button>
              </div>
            ) : interviewProgress.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Complete at least one interview to start
                tracking your score trend.
              </p>
            ) : (
              <ol
                className="space-y-4"
                aria-label="Recent completed interview scores"
              >
                {visibleProgress.map((point) => (
                  <li key={point.id}>
                    <Link
                      href={`/interview/${point.id}`}
                      className="block rounded-lg outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium">
                            {point.target_role}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatProgressDate(
                              point.completed_at,
                            )}
                          </p>
                        </div>

                        <p className="text-sm font-semibold">
                          {point.overall_score}/100
                        </p>
                      </div>

                      <div
                        className="h-2 overflow-hidden rounded-full bg-muted"
                        role="progressbar"
                        aria-label={`${point.target_role} score`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={point.overall_score}
                      >
                        <div
                          className="h-full rounded-full bg-[linear-gradient(90deg,var(--brand-from),var(--brand-to))]"
                          style={{
                            width: `${Math.max(
                              0,
                              Math.min(
                                100,
                                point.overall_score,
                              ),
                            )}%`,
                          }}
                        />
                      </div>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </section>

      {error && <p className="mb-6 text-sm text-destructive">{error}</p>}

      <section className="mb-10">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="flex items-center gap-2 text-lg font-medium">
            <FileText className="size-4 text-muted-foreground" />
            Your resumes
          </h2>

          <div className="flex flex-col gap-2 sm:flex-row">
            <form
              className="flex items-center gap-2"
              onSubmit={handleResumeSearch}
            >
              <Label
                htmlFor="resume-search"
                className="sr-only"
              >
                Search resumes
              </Label>

              <Input
                id="resume-search"
                type="search"
                maxLength={100}
                placeholder="Search role or filename"
                value={resumeSearchInput}
                onChange={(event) =>
                  setResumeSearchInput(
                    event.target.value,
                  )
                }
                className="w-full sm:w-56"
              />

              <Button
                type="submit"
                variant="outline"
                size="sm"
              >
                <Search className="size-4" />
                Search
              </Button>

              {resumeSearchQuery && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClearResumeSearch}
                  aria-label="Clear resume search"
                >
                  <X className="size-4" />
                </Button>
              )}
            </form>

            <div>
              <Label
                htmlFor="resume-sort"
                className="sr-only"
              >
                Sort resumes
              </Label>

              <select
                id="resume-sort"
                value={resumeSort}
                onChange={(event) =>
                  setResumeSort(
                    event.target.value as ResumeSort,
                  )
                }
                className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="newest">
                  Newest first
                </option>
                <option value="oldest">
                  Oldest first
                </option>
              </select>
            </div>

            <div>
              <Label
                htmlFor="resume-status-filter"
                className="sr-only"
              >
                Filter resumes by status
              </Label>

              <select
                id="resume-status-filter"
                value={resumeStatusFilter}
                onChange={(event) =>
                  setResumeStatusFilter(
                    event.target.value as ResumeStatusFilter,
                  )
                }
                className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">All resumes</option>
                <option value="analyzed">Analyzed</option>
                <option value="uploaded">Uploaded</option>
                <option value="failed">Failed</option>
              </select>
            </div>
          </div>
        </div>
        {resumes === null ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading resumes…
          </p>
        ) : resumes === "error" ? (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-destructive">
              Unable to load your resumes.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setResumes(null);
                setResumeListRequestVersion((version) => version + 1);
              }}
            >
              Retry
            </Button>
          </div>
        ) : resumes.length === 0 ? (
          <EmptyState
            icon={Inbox}
            message={
              resumeSearchQuery
                ? `No resumes found for "${resumeSearchQuery}".`
                : resumeStatusFilter === "all"
                  ? "No resumes yet. Upload one to get a role-aligned ATS analysis and start a mock interview."
                  : `No ${resumeStatusFilter} resumes found.`
            }
          />
        ) : (
<>
  <div className="grid gap-3 sm:grid-cols-2">
    {resumes.map((resume, index) => (
      <Link key={resume.id} href={`/resume/${resume.id}`}>
        <Card
          className="animate-fade-in-up h-full transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
          style={{ animationDelay: `${index * 0.05}s` }}
        >
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">
                {resume.target_role}
              </CardTitle>

              <Badge variant={statusVariant(resume.status)}>
                {resume.status}
              </Badge>
            </div>

            <CardDescription>
              {resume.original_filename}
            </CardDescription>
          </CardHeader>
        </Card>
      </Link>
    ))}
  </div>

  {hasMoreResumes && (
    <div className="mt-4 flex justify-center">
      <Button
        type="button"
        variant="outline"
        disabled={isLoadingMoreResumes}
        onClick={() => void handleLoadMoreResumes()}
      >
        {isLoadingMoreResumes
          ? "Loading resumes…"
          : "Load more resumes"}
      </Button>
    </div>
  )}
</>
        )}
      </section>

      <section className="mb-10">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
  <h2 className="flex items-center gap-2 text-lg font-medium">
    <MessagesSquare className="size-4 text-muted-foreground" />
    Interview sessions
  </h2>
<form
  className="flex items-center gap-2"
  onSubmit={handleSessionSearch}
>
  <Label
    htmlFor="session-role-search"
    className="sr-only"
  >
    Search interviews by target role
  </Label>

  <Input
    id="session-role-search"
    type="search"
    maxLength={100}
    placeholder="Search target role"
    value={sessionSearchInput}
    onChange={(event) =>
      setSessionSearchInput(event.target.value)
    }
    className="w-full sm:w-56"
  />

  <Button
    type="submit"
    variant="outline"
    size="sm"
  >
    <Search className="size-4" />
    Search
  </Button>

  {sessionSearchQuery && (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={handleClearSessionSearch}
      aria-label="Clear interview search"
    >
      <X className="size-4" />
    </Button>
  )}
</form>
  <div>
    <Label
      htmlFor="session-status-filter"
      className="sr-only"
    >
      Filter interview sessions by status
    </Label>

    <select
      id="session-status-filter"
      value={sessionStatusFilter}
      onChange={(event) =>
        setSessionStatusFilter(
          event.target.value as SessionStatusFilter,
        )
      }
      className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <option value="all">All interviews</option>
      <option value="in_progress">In progress</option>
      <option value="completed">Completed</option>
      <option value="abandoned">Abandoned</option>
    </select>
  </div>
<div>
  <Label
    htmlFor="session-sort"
    className="sr-only"
  >
    Sort interview sessions
  </Label>

  <select
    id="session-sort"
    value={sessionSort}
    onChange={(event) =>
      setSessionSort(
        event.target.value as InterviewSessionSort,
      )
    }
    className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
  >
    <option value="newest">Newest first</option>
    <option value="oldest">Oldest first</option>
    <option value="highest_score">
      Highest score
    </option>
  </select>
</div>
</div>
        {sessions === null ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : sessions.length === 0 ? (
   <EmptyState
  icon={MessagesSquare}
  message={
    sessionSearchQuery
      ? `No interviews found for "${sessionSearchQuery}".`
      : sessionStatusFilter === "all"
        ? "No mock interviews yet. Start one from a resume's page."
        : `No ${sessionStatusFilter.replace("_", " ")} interviews found.`
  }
/>
        ) : (
<>
  <div className="grid gap-3 sm:grid-cols-2">
    {sessions.map((session, index) => (
      <Link
        key={session.id}
        href={`/interview/${session.id}`}
      >
        <Card
          className="animate-fade-in-up h-full transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
          style={{ animationDelay: `${index * 0.05}s` }}
        >
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">
                {session.target_role}
              </CardTitle>

              <Badge variant={statusVariant(session.status)}>
                {session.status}
              </Badge>
            </div>

            <CardDescription>
              {session.current_index}/{session.total_questions}{" "}
              answered
              {session.overall_score !== null &&
                ` · Score: ${session.overall_score}`}
            </CardDescription>
          </CardHeader>
        </Card>
      </Link>
    ))}
  </div>

  {hasMoreSessions && (
    <div className="mt-4 flex justify-center">
      <Button
        type="button"
        variant="outline"
        disabled={isLoadingMoreSessions}
        onClick={() => void handleLoadMoreSessions()}
      >
        {isLoadingMoreSessions
          ? "Loading interviews…"
          : "Load more interviews"}
      </Button>
    </div>
  )}
</>
        )}
      </section>
      <section className="mb-10">
  <h2 className="mb-3 flex items-center gap-2 text-lg font-medium">
    <UserRound className="size-4 text-muted-foreground" />
    Profile
  </h2>

  <Card>
    <CardHeader>
      <CardTitle className="text-base">
        Display name
      </CardTitle>
      <CardDescription>
        This name is displayed throughout your account.
        Updating it does not change your login email.
      </CardDescription>
    </CardHeader>

    <CardContent>
      <form
        className="flex max-w-md flex-col gap-4"
        onSubmit={handleUpdateProfile}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-full-name">
            Full name
          </Label>

          <Input
            id="profile-full-name"
            name="fullName"
            type="text"
            autoComplete="name"
            minLength={2}
            maxLength={100}
            required
            value={profileFullName}
            onChange={(event) => {
              setProfileFullName(event.target.value);
              setProfileError(null);
              setProfileSuccess(null);
            }}
          />
        </div>

        <div>
          <p className="text-sm text-muted-foreground">
            Login email: {user?.email}
          </p>
        </div>

        {profileError && (
          <p
            role="alert"
            className="text-sm text-destructive"
          >
            {profileError}
          </p>
        )}

        {profileSuccess && (
          <p
            role="status"
            className="text-sm text-emerald-600 dark:text-emerald-400"
          >
            {profileSuccess}
          </p>
        )}

        <Button
          type="submit"
          className="w-fit"
          disabled={
            isUpdatingProfile ||
            profileFullName.trim().length < 2 ||
            profileFullName.trim() === user?.full_name
          }
        >
          {isUpdatingProfile
            ? "Saving profile…"
            : "Save profile"}
        </Button>
      </form>
    </CardContent>
  </Card>
</section>
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-medium">
          <ShieldCheck className="size-4 text-muted-foreground" />
          Account security
        </h2>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="size-4" />
                Change password
              </CardTitle>
              <CardDescription>
                Changing your password signs you out from every
                device for your protection.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <form
                className="flex flex-col gap-4"
                onSubmit={handleChangePassword}
              >
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="current-password">
                    Current password
                  </Label>
                  <Input
                    id="current-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(event) =>
                      setCurrentPassword(event.target.value)
                    }
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="new-password">
                    New password
                  </Label>
                  <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(event) =>
                      setNewPassword(event.target.value)
                    }
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="confirm-password">
                    Confirm new password
                  </Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={confirmPassword}
                    onChange={(event) =>
                      setConfirmPassword(event.target.value)
                    }
                  />
                </div>

                {passwordError && (
                  <p className="text-sm text-destructive">
                    {passwordError}
                  </p>
                )}

                <Button
                  type="submit"
                  disabled={isChangingPassword}
                >
                  {isChangingPassword
                    ? "Changing password…"
                    : "Change password"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Active sessions
              </CardTitle>
              <CardDescription>
                If you used a shared computer or do not recognize a
                session, sign out from every device.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <Button
                type="button"
                variant="destructive"
                disabled={isSigningOutAll}
                onClick={handleLogoutAll}
              >
                <LogOut className="size-4" />
                {isSigningOutAll
                  ? "Signing out…"
                  : "Sign out all devices"}
              </Button>
            </CardContent>
          </Card>
        </div>
        <Card className="mt-4 border-destructive/40">
  <CardHeader>
    <CardTitle className="flex items-center gap-2 text-base text-destructive">
      <Trash2 className="size-4" />
      Delete account
    </CardTitle>

    <CardDescription>
      Permanently delete your account, uploaded resumes,
      analyses, interview sessions, feedback and active
      sessions. This action cannot be undone.
    </CardDescription>
  </CardHeader>

  <CardContent>
    <form
      className="flex max-w-md flex-col gap-4"
      onSubmit={handleDeleteAccount}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="delete-account-password">
          Current password
        </Label>

        <Input
          id="delete-account-password"
          type="password"
          autoComplete="current-password"
          required
          value={deletePassword}
          onChange={(event) =>
            setDeletePassword(event.target.value)
          }
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="delete-account-confirmation">
          Enter DELETE to confirm
        </Label>

        <Input
          id="delete-account-confirmation"
          type="text"
          autoComplete="off"
          required
          placeholder="DELETE"
          value={deleteConfirmation}
          onChange={(event) =>
            setDeleteConfirmation(event.target.value)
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
        disabled={
          isDeletingAccount ||
          !deletePassword ||
          deleteConfirmation !== "DELETE"
        }
      >
        <Trash2 className="size-4" />
        {isDeletingAccount
          ? "Deleting account…"
          : "Permanently delete account"}
      </Button>
    </form>
  </CardContent>
</Card>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <ProtectedRoute>
      <DashboardContent />
    </ProtectedRoute>
  );
}
