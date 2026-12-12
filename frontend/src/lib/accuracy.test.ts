import { describe, expect, it } from "vitest";
import saved from "../data/accuracy.json";
import {
  TARGETS,
  parseScorecard,
  percent,
  showValue,
  targetsMet,
  type Metrics,
} from "./accuracy";

const m = (over: Partial<Metrics> = {}): Metrics => ({
  cases: 1,
  quote_validity: 1,
  invented: 0,
  vague_confirmed: 0,
  label_accuracy: 0.9,
  missing_caught: 0.95,
  false_missing: 0,
  precision: 0.99,
  recall: 0.98,
  conflicts_expected: 1,
  conflicts_found: 1,
  false_conflicts: 0,
  partial: 0,
  median_secs: 9.3,
  ...over,
});
const run = () => ({
  run_at: "2026-12-12 18:00",
  models: "a / b",
  overall: m(),
  groups: [{ group: "Websites & shops", ...m() }],
  cases: [
    {
      id: "g01-cafe",
      group: "Websites & shops",
      made_up: false,
      labels: [5, 5],
      found: [5, 5],
      missing_caught: [3, 3],
      invented: 0,
      vague_confirmed: 0,
      false_missing: 0,
      conflicts: [0, 0],
      false_conflicts: 0,
      secs: 9.3,
    },
  ],
});

describe("accuracy scorecard (FR-19)", () => {
  it("reads a run written by the eval script", () => {
    const s = parseScorecard(run());
    expect(s?.overall.cases).toBe(1);
    expect(s?.cases[0].id).toBe("g01-cafe");
  });

  it("shows nothing rather than a broken or empty file", () => {
    expect(parseScorecard(null)).toBeNull();
    expect(parseScorecard("x")).toBeNull();
    expect(parseScorecard({ run_at: null })).toBeNull();
    expect(parseScorecard({ ...run(), run_at: "yesterday" })).toBeNull();
    expect(
      parseScorecard({ ...run(), overall: m({ label_accuracy: 1.4 }) }),
    ).toBeNull();
    expect(
      parseScorecard({ ...run(), overall: m({ invented: -1 }) }),
    ).toBeNull();
    expect(parseScorecard({ ...run(), cases: [{ id: "g01" }] })).toBeNull();
    expect(parseScorecard({ ...run(), overall: m({ cases: 40 }) })).toBeNull(); // counts must agree
  });

  it("the file in the site is either the pending note or a valid run", () => {
    const raw = saved as { run_at: unknown };
    if (raw.run_at === null) expect(parseScorecard(saved)).toBeNull();
    else expect(parseScorecard(saved)).not.toBeNull();
  });

  it("compares with the NFR-1 targets", () => {
    expect(targetsMet(m())).toEqual({
      met: TARGETS.length,
      total: TARGETS.length,
    });
    expect(targetsMet(m({ label_accuracy: 0.84, invented: 1 }))).toEqual({
      met: TARGETS.length - 2,
      total: TARGETS.length,
    });
    expect(targetsMet(m({ label_accuracy: null }))).toEqual({
      met: TARGETS.length - 1,
      total: TARGETS.length - 1,
    });
  });

  it("formats ratios as percents and counts as numbers", () => {
    expect(percent(0.995)).toBe("99%");
    expect(percent(1)).toBe("100%");
    expect(percent(0.85)).toBe("85%");
    expect(percent(null)).toBe("—");
    expect(showValue(m(), "label_accuracy")).toBe("90%");
    expect(showValue(m(), "invented")).toBe("0");
    expect(showValue(m({ median_secs: null }), "median_secs")).toBe("—");
  });
});
