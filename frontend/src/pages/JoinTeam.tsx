// FR-22: the page an invite link opens. It shows the team and a hint of the invited address before sign-in;
// joining needs an account with that exact email (the server checks it).
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { SiteFooter, SiteHeader } from "../components/SiteHeader";
import { teams, type InvitePreview } from "../lib/account";
import { ApiError } from "../lib/api";
import { useTitle } from "../lib/useTitle";
import { useAuth } from "../state/auth";

const STATUS_TEXT: Record<Exclude<InvitePreview["status"], "open">, string> = {
  used: "This invite has already been used.",
  expired: "This invite has expired.",
  cancelled: "This invite was cancelled.",
};

export function JoinTeam() {
  useTitle("Join a team · ALIGNORA");
  const { token = "" } = useParams();
  const { user, ready } = useAuth();
  const navigate = useNavigate();
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    teams
      .preview(token)
      .then(setInvite)
      .catch((e) =>
        setError(
          e instanceof ApiError && e.status === 404
            ? "This invite link doesn’t exist."
            : "Could not open the invite.",
        ),
      );
  }, [token]);

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      await teams.accept(token);
      navigate("/teams", { replace: true });
    } catch (e) {
      setError(
        e instanceof ApiError && e.message
          ? e.message
          : "Could not join the team.",
      );
      setBusy(false);
    }
  };

  const here = `/join/${encodeURIComponent(token)}`;
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-md flex-1 px-5 pt-14 pb-16">
        <div className="rounded-2xl border border-line bg-white p-6">
          <p className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">
            Team invite
          </p>
          {!invite && !error && (
            <p className="mt-3 text-muted">Opening the invite…</p>
          )}
          {invite && (
            <>
              <h1 className="mt-2 font-display text-2xl font-bold">
                Join {invite.team}
              </h1>
              <p className="mt-2 text-sm text-muted">
                {invite.invited_by
                  ? `${invite.invited_by} invited `
                  : "You were invited as "}
                <b className="text-ink">{invite.email_hint}</b>. Members see and
                edit the team’s projects; your own projects stay private.
              </p>
              {invite.status !== "open" ? (
                <p
                  role="alert"
                  className="mt-4 rounded-lg bg-warn-bg px-3 py-2 text-sm text-warn"
                >
                  {STATUS_TEXT[invite.status]} Ask the team’s owner for a new
                  link.
                </p>
              ) : !ready ? null : user ? (
                <div className="mt-5">
                  <p className="text-sm">
                    Signed in as <b>{user.email}</b>
                  </p>
                  <button
                    type="button"
                    onClick={join}
                    disabled={busy}
                    className="mt-3 w-full rounded-xl bg-ink px-5 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                  >
                    Join {invite.team}
                  </button>
                </div>
              ) : (
                <div className="mt-5 flex flex-col gap-2">
                  <Link
                    to={`/login?next=${encodeURIComponent(here)}`}
                    className="rounded-xl bg-ink px-5 py-3 text-center font-semibold text-white hover:bg-brand-700"
                  >
                    Log in to join
                  </Link>
                  <Link
                    to={`/login?mode=signup&next=${encodeURIComponent(here)}`}
                    className="rounded-xl border border-line px-5 py-3 text-center font-semibold hover:border-ink"
                  >
                    Create an account
                  </Link>
                  <p className="text-xs text-muted">
                    Use the email address the invite was sent to.
                  </p>
                </div>
              )}
            </>
          )}
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-lg bg-miss-bg px-3 py-2 text-sm text-miss"
            >
              {error}
            </p>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
