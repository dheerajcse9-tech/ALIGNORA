// FR-19: the public Accuracy Scorecard (no login). Every number comes from src/data/accuracy.json, which only
// `python -m tests.eval` writes after a full run of the gold set; nothing here is typed by hand.
import { Link } from "react-router";
import { SiteFooter, SiteHeader } from "../components/SiteHeader";
import { AlertIcon, CheckIcon, ShieldIcon } from "../components/icons";
import { useTitle } from "../lib/useTitle";
import {
  TARGETS,
  parseScorecard,
  percent,
  showValue,
  targetsMet,
  type Metrics,
  type Scorecard,
} from "../lib/accuracy";
import saved from "../data/accuracy.json";

const card = "rounded-2xl border border-line bg-white p-5 sm:p-6";
const eyebrow = "text-xs font-semibold tracking-[0.14em] text-muted uppercase";
const REPO =
  "https://github.com/dheerajcse9-tech/ALIGNORA/tree/claude/awesome-albattani-1ecwe3/backend/tests";

function Verdict({ ok }: { ok: boolean | null }) {
  if (ok === null)
    return <span className="text-xs text-muted">not measured</span>;
  return ok ? (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-ok">
      <CheckIcon width={14} height={14} aria-hidden /> Target met
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-warn">
      <AlertIcon width={14} height={14} aria-hidden /> Target missed
    </span>
  );
}

function Headline({ m }: { m: Metrics }) {
  return (
    <ul
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      aria-label="Results against the targets"
    >
      {TARGETS.map((t) => (
        <li key={t.key} className={card}>
          <p className="text-sm font-semibold text-ink">{t.name}</p>
          <p className="mt-2 font-display text-3xl font-bold">
            {showValue(m, t.key)}
          </p>
          <p className="mt-1 text-xs text-muted">Target {t.target}</p>
          <div className="mt-2">
            <Verdict ok={t.met(m)} />
          </div>
          <p className="mt-3 text-xs text-muted">{t.what}</p>
        </li>
      ))}
    </ul>
  );
}

function Groups({ s }: { s: Scorecard }) {
  const cols: [keyof Metrics, string][] = [
    ["cases", "Requests"],
    ["label_accuracy", "Right label"],
    ["missing_caught", "Missing caught"],
    ["invented", "Invented"],
    ["false_missing", "False missing"],
    ["recall", "Points found"],
    ["median_secs", "Median time (s)"],
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <caption className="sr-only">Results per kind of request</caption>
        <thead>
          <tr className="border-b border-line text-xs text-muted">
            <th scope="col" className="py-2 pr-3 font-semibold">
              Kind of request
            </th>
            {cols.map(([k, name]) => (
              <th key={k} scope="col" className="py-2 pr-3 font-semibold">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...s.groups, { ...s.overall, group: "All requests" }].map((g) => (
            <tr
              key={g.group}
              className={`border-b border-line ${g.group === "All requests" ? "font-semibold" : ""}`}
            >
              <th scope="row" className="py-2 pr-3 font-medium">
                {g.group}
              </th>
              {cols.map(([k]) => (
                <td key={k} className="py-2 pr-3">
                  {showValue(g, k)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cases({ s }: { s: Scorecard }) {
  const frac = ([a, b]: [number, number]) => (b === 0 ? "—" : `${a}/${b}`);
  return (
    <details className={card}>
      <summary className="cursor-pointer font-semibold">
        Every request ({s.cases.length})
      </summary>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <caption className="sr-only">Result of each request</caption>
          <thead>
            <tr className="border-b border-line text-xs text-muted">
              <th scope="col" className="py-2 pr-3 font-semibold">
                Request
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                Kind
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                Right label
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                Points found
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                Missing caught
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                Mistakes
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                Time
              </th>
            </tr>
          </thead>
          <tbody>
            {s.cases.map((c) => {
              const mistakes =
                c.invented +
                c.vague_confirmed +
                c.false_missing +
                c.false_conflicts;
              return (
                <tr key={c.id} className="border-b border-line">
                  <th
                    scope="row"
                    className="py-2 pr-3 font-mono text-xs font-medium"
                  >
                    {c.id}
                    {c.made_up ? (
                      <span className="ml-1 font-sans text-muted">
                        (made up)
                      </span>
                    ) : null}
                  </th>
                  <td className="py-2 pr-3">{c.group}</td>
                  <td className="py-2 pr-3">{frac(c.labels)}</td>
                  <td className="py-2 pr-3">{frac(c.found)}</td>
                  <td className="py-2 pr-3">{frac(c.missing_caught)}</td>
                  <td className="py-2 pr-3">
                    {mistakes === 0 ? "None" : mistakes}
                  </td>
                  <td className="py-2 pr-3">{c.secs} s</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function HowMeasured() {
  return (
    <section className={card} aria-labelledby="how">
      <h2 id="how" className="font-display text-xl font-bold">
        How this is measured
      </h2>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted">
        <li>
          A set of client requests (the “gold set”), each with an answer key
          written by hand <b>before</b> the AI saw it: which points the client
          confirmed (with their exact words), which are unclear, and which
          decisions are missing.
        </li>
        <li>
          <code>python -m tests.eval</code> sends every request through the same
          review the app uses, with the real AI, and compares the result with
          the key by code.
        </li>
        <li>
          The script saves the run as Markdown and JSON. This page shows that
          JSON file as it was saved; no number is typed by hand. Older runs and
          every change to the keys are kept in the repository.
        </li>
      </ol>
      <a
        href={REPO}
        className="mt-4 inline-block text-sm font-semibold text-brand-700 hover:underline"
      >
        The requests, keys and every run on GitHub
      </a>
    </section>
  );
}

function Limits() {
  return (
    <section className={card} aria-labelledby="limits">
      <h2 id="limits" className="font-display text-xl font-bold">
        Honest limits
      </h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">
        <li>
          The requests and their keys were written by the builder. 28 of the 40
          are made up (realistic, but not real clients), and are marked as such.
        </li>
        <li>
          40 requests catch mistakes well, but are too few to prove accuracy on
          every kind of request.
        </li>
        <li>
          The AI’s answers vary a little between runs even with the same
          settings, so one run is a sample, not a promise. The code checks hold
          on every run: a quote that is not in the message is never shown, and
          phone numbers and emails are hidden before the AI reads anything.
        </li>
        <li>
          Times include waiting for the AI platform’s shared limit of calls per
          minute.
        </li>
      </ul>
    </section>
  );
}

export function Accuracy() {
  useTitle("Accuracy scorecard · ALIGNORA");
  const s = parseScorecard(saved);
  const met = s ? targetsMet(s.overall) : null;
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl space-y-8 px-5 py-10">
        <header>
          <p className={eyebrow}>Accuracy scorecard</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
            How often is ALIGNORA right?
          </h1>
          <p className="mt-3 max-w-2xl text-muted">
            We don’t just say the review is accurate: we test it on client
            requests whose right answers were written down first, and publish
            the result, including what it gets wrong.
          </p>
        </header>

        {s && met ? (
          <>
            <section className={card} aria-labelledby="latest">
              <h2 id="latest" className="font-display text-xl font-bold">
                Latest run: {s.run_at}
              </h2>
              <p className="mt-2 text-sm text-muted">
                {s.overall.cases} requests · {met.met} of {met.total} targets
                met · points found {percent(s.overall.recall)} · points correct{" "}
                {percent(s.overall.precision)} · conflicts found{" "}
                {s.overall.conflicts_found}/{s.overall.conflicts_expected} ·
                median {s.overall.median_secs ?? "—"} s per review
                {s.overall.partial
                  ? ` · ${s.overall.partial} partial results (AI busy)`
                  : ""}
              </p>
              <p className="mt-1 text-xs text-muted">AI models: {s.models}</p>
            </section>
            <Headline m={s.overall} />
            <section className={card} aria-labelledby="groups">
              <h2 id="groups" className="mb-3 font-display text-xl font-bold">
                By kind of request
              </h2>
              <Groups s={s} />
            </section>
            <Cases s={s} />
          </>
        ) : (
          <section className={card} role="status">
            <p className="flex items-center gap-2 font-semibold">
              <ShieldIcon width={18} height={18} aria-hidden /> No full run
              published yet
            </p>
            <p className="mt-2 text-sm text-muted">
              The 40 requests and their answer keys are written; the first full
              run will appear here once the keys have been checked. Until then
              this page shows no numbers rather than made-up ones.
            </p>
          </section>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <HowMeasured />
          <Limits />
        </div>
        <p className="text-sm">
          <Link
            to="/new"
            className="font-semibold text-brand-700 hover:underline"
          >
            Try a review yourself
          </Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
