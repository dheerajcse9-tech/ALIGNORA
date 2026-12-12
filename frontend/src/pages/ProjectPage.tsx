// FR-16: a saved project at /p/:id. Same review screen; every edit is saved automatically (like Google Docs).
// FR-17: the Questions tab can send the questions to the client as a no-login form, and shows their answers.
// FR-22: a team project is edited by every member. Each save says which version it builds on; if a teammate (or
// another tab) saved first, the server refuses it and the page says who, instead of overwriting their work.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import type { ReviewState } from "../types";
import {
  editedBy,
  projects,
  STATUS_LABEL,
  teams,
  type ProjectStatus,
  type ProjectSummary,
  type Team,
} from "../lib/account";
import { ApiError } from "../lib/api";
import { useTitle } from "../lib/useTitle";
import { reviewReducer, type Action } from "../state/reviewReducer";
import { useAuth } from "../state/auth";
import { SiteFooter, SiteHeader } from "../components/SiteHeader";
import { Review } from "./Review";
import { ClientLinkPanel } from "../components/ClientLinkPanel";
import { clientLinks, type ClientLink } from "../lib/clientForm";
import { threadFor } from "../lib/answers";
import { splitForReview } from "../lib/questions";

type SaveState = "saved" | "saving" | "error" | "conflict";
const SAVE_DELAY_MS = 800; // wait until the user pauses typing, then save once

function NotFound({ message }: { message: string }) {
  useTitle("Project not found · ALIGNORA");
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto flex max-w-xl flex-1 flex-col items-start justify-center px-5 py-20">
        <p className="font-display text-3xl font-bold">{message}</p>
        <p className="mt-2 text-muted">
          It may have been deleted, or it belongs to another account.
        </p>
        <Link
          to="/dashboard"
          className="mt-6 rounded-xl bg-ink px-5 py-3 font-semibold text-white hover:bg-brand-700"
        >
          Back to My work
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}

export function ProjectPage() {
  const { id = "" } = useParams();
  const { user, ready } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<ReviewState | null>(null);
  const [status, setStatus] = useState<ProjectStatus>("draft");
  const [save, setSave] = useState<SaveState>("saved");
  const [error, setError] = useState<string | null>(null);
  const saved = useRef<ReviewState | null>(null); // the version the server has
  const version = useRef<number | undefined>(undefined); // FR-22: the server's version number of `saved`
  const queue = useRef<Promise<void>>(Promise.resolve()); // saves go one after another, never two at once
  const blocked = useRef(false); // someone else saved first: stop saving until the page is reloaded
  const [conflict, setConflict] = useState<string | null>(null);
  const [meta, setMeta] = useState<ProjectSummary | null>(null);
  const [myTeams, setMyTeams] = useState<Team[]>([]);
  const latest = useRef<ReviewState | null>(null);
  const [links, setLinks] = useState<ClientLink[]>([]);

  // Client answers: load now, then check again every 30 s and whenever the user comes back to this tab.
  const loadLinks = useCallback(() => {
    clientLinks
      .list(id)
      .then((l) => {
        setLinks(l);
        if (l.some((x) => x.answered_at))
          setStatus((st) =>
            st === "draft" || st === "questions_sent" ? "client_answered" : st,
          );
        else if (l.length > 0)
          setStatus((st) => (st === "draft" ? "questions_sent" : st));
      })
      .catch(() => {});
  }, [id]);
  useEffect(() => {
    if (!user) return;
    loadLinks();
    const t = setInterval(loadLinks, 30_000);
    window.addEventListener("focus", loadLinks);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", loadLinks);
    };
  }, [user, loadLinks]);

  useEffect(() => {
    if (!user) return;
    projects
      .get(id)
      .then((p) => {
        saved.current = p.state;
        version.current = p.version;
        setMeta(p);
        setState(p.state);
        setStatus(p.status);
      })
      .catch((e) =>
        setError(
          e instanceof ApiError && e.status === 404
            ? "Project not found"
            : "Could not open the project",
        ),
      );
  }, [id, user]);

  useEffect(() => {
    if (!user) return;
    teams
      .list()
      .then(setMyTeams)
      .catch(() => setMyTeams([]));
  }, [user]);

  const send = useCallback(
    (next: ReviewState) => {
      queue.current = queue.current.then(async () => {
        if (blocked.current || next === saved.current) return;
        try {
          const r = await projects.save(id, next, version.current);
          saved.current = next;
          version.current = r.version;
          setMeta(r);
          if (latest.current === next) setSave("saved");
        } catch (e) {
          if (e instanceof ApiError && e.status === 409) {
            blocked.current = true;
            setConflict(e.message);
            setSave("conflict");
          } else setSave("error");
        }
      });
    },
    [id],
  );

  // Autosave: after each change, wait for a short pause, then send the latest version once.
  useEffect(() => {
    latest.current = state;
    if (!state || state === saved.current || blocked.current) return;
    setSave("saving");
    const t = setTimeout(() => send(state), SAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [state, send]);

  // Leaving the page with an unsaved change: send it now instead of losing it.
  useEffect(
    () => () => {
      if (latest.current && latest.current !== saved.current)
        send(latest.current);
    },
    [send],
  );

  if (ready && !user) return <Navigate to={`/login?next=/p/${id}`} replace />;
  if (error) return <NotFound message={error} />;
  if (!state)
    return (
      <div
        className="flex min-h-screen items-center justify-center text-muted"
        role="status"
      >
        Opening your project…
      </div>
    );

  const dispatch = (a: Action) =>
    setState((s) => (s ? reviewReducer(s, a) : s));

  const changeStatus = async (next: ProjectStatus) => {
    const before = status;
    setStatus(next);
    await projects.setStatus(id, next).catch(() => setStatus(before));
  };

  const edited = meta ? editedBy(meta, user?.id) : null;
  const isOwner = !!meta && meta.owner_id === user?.id;
  const move = async (teamId: string | null) => {
    try {
      setMeta(await projects.move(id, teamId));
    } catch (e) {
      setError(
        e instanceof ApiError && e.message
          ? e.message
          : "Could not move the project.",
      );
    }
  };
  // FR-22: the owner chooses who shares the project; a member just sees which team it belongs to.
  const shareControl =
    isOwner && myTeams.length > 0 ? (
      <label className="flex items-center gap-1.5 text-xs text-muted">
        Shared with
        <select
          value={meta?.team_id ?? ""}
          onChange={(e) => move(e.target.value || null)}
          className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm font-medium text-ink"
        >
          <option value="">Only me</option>
          {myTeams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
    ) : meta?.team_name ? (
      <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
        {meta.team_name}
      </span>
    ) : null;

  const toolbar = (
    <>
      <Link
        to="/dashboard"
        className="rounded-lg px-2 py-1.5 font-medium text-muted hover:text-ink"
      >
        ← My work
      </Link>
      <label className="flex items-center gap-1.5 text-muted">
        <span className="sr-only">Project status</span>
        <select
          value={status}
          onChange={(e) => changeStatus(e.target.value as ProjectStatus)}
          className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm font-medium text-ink"
        >
          {Object.entries(STATUS_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      {shareControl}
      {conflict ? (
        <span
          role="alert"
          className="flex items-center gap-2 rounded-lg bg-miss-bg px-2 py-1 text-xs font-semibold text-miss"
        >
          Not saved: {conflict}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md bg-miss px-2 py-0.5 text-white hover:opacity-90"
          >
            Reload
          </button>
        </span>
      ) : (
        <span
          role="status"
          className={`text-xs whitespace-nowrap ${save === "error" ? "font-semibold text-miss" : "text-muted"}`}
        >
          {save === "saved"
            ? edited
              ? `✓ Saved · ${edited}`
              : "✓ Saved"
            : save === "saving"
              ? "Saving…"
              : "Not saved: check your connection"}
        </span>
      )}
    </>
  );

  const questionsExtra = {
    client: {
      projectId: id,
      thread: (questionId: string) => threadFor(links, questionId),
      onChange: loadLinks,
      panel: (
        <ClientLinkPanel
          projectId={id}
          projectName={state.edits.projectName ?? state.review.project_name}
          toSend={splitForReview(state.review).shortlist}
          links={links}
          onChange={loadLinks}
          language={state.clientLanguage ?? "en"}
        />
      ),
    },
  };

  return (
    <Review
      state={state}
      dispatch={dispatch}
      onNew={() => navigate("/new")}
      toolbar={toolbar}
      questionsExtra={questionsExtra}
      documentsExtra={{ projectId: id, preparedBy: user?.name ?? null }}
      initialTab={status === "client_answered" ? "questions" : "review"}
    />
  );
}
