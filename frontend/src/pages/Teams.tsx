// FR-22: Teams. Create a team, invite people by email (an invite link to share), see members, remove or leave.
// Joining needs the link AND an account with the invited email (checked by the server). Projects are moved into a
// team from the project page; everyone in the team then sees and edits them.
import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router";
import { SiteFooter, SiteHeader } from "../components/SiteHeader";
import { Toast } from "../components/ui";
import { CopyIcon, PlusIcon, UserIcon } from "../components/icons";
import { joinUrl, shortDate, teams, type Team } from "../lib/account";
import { ApiError } from "../lib/api";
import { copyText } from "../lib/clipboard";
import { useTitle } from "../lib/useTitle";
import { useAuth } from "../state/auth";

const card = "rounded-2xl border border-line bg-white p-5 sm:p-6";
const input =
  "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none";
const primary =
  "rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50";
const quiet =
  "rounded-lg px-2.5 py-1 text-sm text-muted hover:bg-canvas hover:text-ink";

const message = (e: unknown, fallback: string) =>
  e instanceof ApiError && e.message ? e.message : fallback;

function TeamCard({
  t,
  me,
  onChange,
  onToast,
}: {
  t: Team;
  me: string;
  onChange: () => void;
  onToast: (m: string) => void;
}) {
  const owner = t.role === "owner";
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null); // what is waiting for "Yes": delete | leave | <member id>

  const run = async (what: () => Promise<unknown>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      await what();
      setConfirm(null);
      onChange();
      return true;
    } catch (e) {
      setError(message(e, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const invite = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    if (
      await run(
        () => teams.invite(t.id, email.trim()),
        "Could not make the invite.",
      )
    ) {
      setEmail("");
      onToast("Invite link made: copy it and send it to them");
    }
  };

  const copy = async (token: string) => {
    onToast(
      (await copyText(joinUrl(token)))
        ? "Invite link copied"
        : "Copy failed: select the link and copy it",
    );
  };

  const yesNo = (
    key: string,
    label: string,
    action: () => Promise<unknown>,
    fallback: string,
  ) =>
    confirm === key ? (
      <span className="inline-flex items-center gap-1 text-sm">
        <span className="text-muted">{label}</span>
        <button
          type="button"
          className={quiet}
          onClick={() => setConfirm(null)}
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          className="rounded-lg bg-miss px-2.5 py-1 font-semibold text-white hover:opacity-90"
          onClick={() => run(action, fallback)}
        >
          Yes
        </button>
      </span>
    ) : null;

  return (
    <section className={card} aria-labelledby={`team-${t.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`team-${t.id}`} className="font-display text-xl font-bold">
            {t.name}
          </h2>
          <p className="text-sm text-muted">
            {owner ? "You own this team" : "You are a member"} ·{" "}
            {t.members.length} {t.members.length === 1 ? "person" : "people"} ·{" "}
            {t.projects} shared {t.projects === 1 ? "project" : "projects"}
          </p>
        </div>
        {yesNo(
          owner ? "delete" : "leave",
          owner
            ? "Delete the team? Its projects go back to the people who made them."
            : "Leave this team?",
          () => (owner ? teams.remove(t.id) : teams.removeMember(t.id, me)),
          owner ? "Could not delete the team." : "Could not leave the team.",
        ) ?? (
          <button
            type="button"
            className={quiet}
            onClick={() => setConfirm(owner ? "delete" : "leave")}
          >
            {owner ? "Delete team" : "Leave team"}
          </button>
        )}
      </div>

      <h3 className="mt-5 text-sm font-semibold">Members</h3>
      <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
        {t.members.map((m) => (
          <li
            key={m.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm"
          >
            <UserIcon
              width={16}
              height={16}
              className="text-muted"
              aria-hidden
            />
            <span className="font-medium">
              {m.name}
              {m.id === me ? " (you)" : ""}
            </span>
            <span className="min-w-0 break-all text-muted">{m.email}</span>
            <span className="rounded-full bg-canvas px-2 py-0.5 text-xs font-semibold">
              {m.role === "owner" ? "Owner" : "Member"}
            </span>
            <span className="ml-auto">
              {owner && m.id !== me
                ? (yesNo(
                    m.id,
                    `Remove ${m.name.split(" ")[0]}?`,
                    () => teams.removeMember(t.id, m.id),
                    "Could not remove them.",
                  ) ?? (
                    <button
                      type="button"
                      className={quiet}
                      aria-label={`Remove ${m.name}`}
                      onClick={() => setConfirm(m.id)}
                    >
                      Remove
                    </button>
                  ))
                : null}
            </span>
          </li>
        ))}
      </ul>

      {owner && (
        <>
          <h3 className="mt-5 text-sm font-semibold">Invite someone</h3>
          <p className="text-xs text-muted">
            You get a link to send them (WhatsApp, email…). It works only for
            someone signed in with this email address, and only for 7 days.
          </p>
          <form
            onSubmit={invite}
            className="mt-2 flex flex-col gap-2 sm:flex-row"
          >
            <label className="sr-only" htmlFor={`invite-${t.id}`}>
              Their email address
            </label>
            <input
              id={`invite-${t.id}`}
              type="email"
              autoComplete="off"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={input}
            />
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className={`${primary} shrink-0`}
            >
              Make invite link
            </button>
          </form>
          {t.invites.length > 0 && (
            <ul className="mt-3 space-y-2" aria-label="Waiting invites">
              {t.invites.map((i) => (
                <li
                  key={i.id}
                  className="rounded-xl border border-line px-3 py-2 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 font-medium break-all">
                      {i.email}
                    </span>
                    <span className="text-xs text-muted">
                      waiting · link works until {shortDate(i.expires_at)}
                    </span>
                    <span className="ml-auto flex gap-1">
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 font-semibold hover:border-brand-500"
                        onClick={() => copy(i.token)}
                        aria-label={`Copy invite link for ${i.email}`}
                      >
                        <CopyIcon width={14} height={14} aria-hidden /> Copy
                        link
                      </button>
                      <button
                        type="button"
                        className={quiet}
                        onClick={() =>
                          run(
                            () => teams.cancelInvite(t.id, i.id),
                            "Could not cancel it.",
                          )
                        }
                        aria-label={`Cancel invite for ${i.email}`}
                      >
                        Cancel
                      </button>
                    </span>
                  </div>
                  <input
                    readOnly
                    value={joinUrl(i.token)}
                    aria-label={`Invite link for ${i.email}`}
                    onFocus={(e) => e.target.select()}
                    className="mt-2 w-full rounded-md bg-canvas px-2 py-1 font-mono text-xs text-muted"
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-miss-bg px-3 py-2 text-sm text-miss"
        >
          {error}
        </p>
      )}
    </section>
  );
}

export function Teams() {
  useTitle("Teams · ALIGNORA");
  const { user, ready } = useAuth();
  const [list, setList] = useState<Team[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = () =>
    teams
      .list()
      .then(setList)
      .catch((e) => setError(message(e, "Could not load your teams.")));

  useEffect(() => {
    if (user) void load();
  }, [user]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  if (ready && !user) return <Navigate to="/login?next=/teams" replace />;

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    try {
      await teams.create(name.trim());
      setName("");
      await load();
    } catch (err) {
      setError(message(err, "Could not create the team."));
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-5 pt-10 pb-16">
        <div>
          <Link
            to="/dashboard"
            className="text-sm font-medium text-muted hover:text-ink"
          >
            ← My work
          </Link>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">
            Teams
          </h1>
          <p className="mt-1 text-muted">
            Work on client projects together. Everyone in a team sees and edits
            its projects; your personal projects stay private. To share a
            project, open it and choose the team under “Shared with”.
          </p>
        </div>

        <form
          onSubmit={create}
          className={`${card} flex flex-col gap-2 sm:flex-row sm:items-end`}
        >
          <label className="flex-1 text-sm font-semibold" htmlFor="team-name">
            New team
            <input
              id="team-name"
              maxLength={80}
              placeholder="e.g. Pixel Studio"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`${input} mt-1 font-normal`}
            />
          </label>
          <button
            type="submit"
            disabled={!name.trim()}
            className={`${primary} inline-flex items-center justify-center gap-1`}
          >
            <PlusIcon width={16} height={16} aria-hidden /> Create team
          </button>
        </form>

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-miss-bg px-4 py-3 text-sm text-miss"
          >
            {error}
          </p>
        )}
        {list === null && !error && (
          <p className="text-muted">Loading your teams…</p>
        )}
        {list?.length === 0 && (
          <p className="text-muted">
            You are not in a team yet. Create one, or open an invite link.
          </p>
        )}
        {user &&
          list?.map((t) => (
            <TeamCard
              key={t.id}
              t={t}
              me={user.id}
              onChange={load}
              onToast={setToast}
            />
          ))}
      </main>
      <SiteFooter />
      <Toast message={toast} />
    </div>
  );
}
