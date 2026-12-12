// FR-19: the public Accuracy Scorecard. The numbers come only from the file the eval script writes after a full run
// (src/data/accuracy.json); this module just checks its shape and compares it with the targets of 04-test-plan.md.
// A broken or empty file gives `null`, and the page then says no run has been published (never made-up numbers).

export type Metrics = {
  cases: number;
  quote_validity: number | null;
  invented: number;
  vague_confirmed: number;
  label_accuracy: number | null;
  missing_caught: number | null;
  false_missing: number;
  precision: number | null;
  recall: number | null;
  conflicts_expected: number;
  conflicts_found: number;
  false_conflicts: number;
  partial: number;
  median_secs: number | null;
};

export type CaseResult = {
  id: string;
  group: string;
  made_up: boolean;
  labels: [number, number];
  found: [number, number];
  missing_caught: [number, number];
  invented: number;
  vague_confirmed: number;
  false_missing: number;
  conflicts: [number, number];
  false_conflicts: number;
  secs: number;
};

export type Scorecard = {
  run_at: string;
  models: string;
  overall: Metrics;
  groups: (Metrics & { group: string })[];
  cases: CaseResult[];
};

const num = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;
const ratio = (v: unknown): v is number | null =>
  v === null || (num(v) && v <= 1);
const pair = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v.every(num);

function isMetrics(m: unknown): m is Metrics {
  if (!m || typeof m !== "object") return false;
  const o = m as Record<string, unknown>;
  return (
    num(o.cases) &&
    [
      "quote_validity",
      "label_accuracy",
      "missing_caught",
      "precision",
      "recall",
    ].every((k) => ratio(o[k])) &&
    [
      "invented",
      "vague_confirmed",
      "false_missing",
      "conflicts_expected",
      "conflicts_found",
      "false_conflicts",
      "partial",
    ].every((k) => num(o[k])) &&
    (o.median_secs === null || num(o.median_secs))
  );
}

function isCase(c: unknown): c is CaseResult {
  if (!c || typeof c !== "object") return false;
  const o = c as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    typeof o.group === "string" &&
    typeof o.made_up === "boolean" &&
    ["labels", "found", "missing_caught", "conflicts"].every((k) =>
      pair(o[k]),
    ) &&
    [
      "invented",
      "vague_confirmed",
      "false_missing",
      "false_conflicts",
      "secs",
    ].every((k) => num(o[k]))
  );
}

/** The saved run, or null when there is none yet or the file is not what the eval script writes. */
export function parseScorecard(raw: unknown): Scorecard | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (
    typeof o.run_at !== "string" ||
    !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(o.run_at)
  )
    return null;
  if (typeof o.models !== "string" || !isMetrics(o.overall)) return null;
  if (
    !Array.isArray(o.groups) ||
    !o.groups.every(
      (g) =>
        isMetrics(g) && typeof (g as { group?: unknown }).group === "string",
    )
  )
    return null;
  if (!Array.isArray(o.cases) || !o.cases.every(isCase)) return null;
  if (o.cases.length !== o.overall.cases) return null;
  return raw as Scorecard;
}

export type Target = {
  key: keyof Metrics;
  name: string;
  what: string;
  target: string;
  met: (m: Metrics) => boolean | null;
};

const atLeast = (key: keyof Metrics, min: number) => (m: Metrics) => {
  const v = m[key] as number | null;
  return v === null ? null : v >= min;
};
const zero = (key: keyof Metrics) => (m: Metrics) => m[key] === 0;

/** The NFR-1 targets (04-test-plan.md §2), in the order the page shows them. */
export const TARGETS: Target[] = [
  {
    key: "quote_validity",
    name: "Quotes found in the message",
    what: "Quotes shown as the client’s words that really are in the message",
    target: "100%",
    met: atLeast("quote_validity", 1),
  },
  {
    key: "invented",
    name: "Invented confirmations",
    what: "Points marked Confirmed that the client never said",
    target: "0",
    met: zero("invented"),
  },
  {
    key: "vague_confirmed",
    name: "Vague words marked Confirmed",
    what: "A vague word (“modern”, “jaldi”) the key calls Unclear, marked Confirmed",
    target: "0",
    met: zero("vague_confirmed"),
  },
  {
    key: "label_accuracy",
    name: "Right label",
    what: "Points found with the label the answer key gives",
    target: "≥ 85%",
    met: atLeast("label_accuracy", 0.85),
  },
  {
    key: "missing_caught",
    name: "Missing decisions caught",
    what: "Decisions the client never made that the review leaves open",
    target: "≥ 90%",
    met: atLeast("missing_caught", 0.9),
  },
  {
    key: "false_missing",
    name: "False “Missing”",
    what: "Decisions the client did state but the review called Missing",
    target: "0",
    met: zero("false_missing"),
  },
  {
    key: "false_conflicts",
    name: "False conflicts",
    what: "Conflicts shown where the key has none",
    target: "0",
    met: zero("false_conflicts"),
  },
];

export function percent(v: number | null): string {
  // Rounded down, so a result is never shown better than it is (99.5% shows as 99%, never 100%).
  return v === null ? "—" : `${Math.floor(v * 100 + 1e-9)}%`;
}

export function showValue(m: Metrics, key: keyof Metrics): string {
  const v = m[key];
  if (typeof v !== "number") return "—";
  return [
    "quote_validity",
    "label_accuracy",
    "missing_caught",
    "precision",
    "recall",
  ].includes(key)
    ? percent(v)
    : String(v);
}

/** How many targets the run met, out of those it could measure. */
export function targetsMet(m: Metrics): { met: number; total: number } {
  const results = TARGETS.map((t) => t.met(m)).filter(
    (r): r is boolean => r !== null,
  );
  return { met: results.filter(Boolean).length, total: results.length };
}
