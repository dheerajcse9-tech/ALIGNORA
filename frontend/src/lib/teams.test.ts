import { describe, expect, it } from "vitest";
import {
  editedBy,
  inWorkspace,
  joinUrl,
  shortDate,
  type ProjectSummary,
} from "./account";

const p = (over: Partial<ProjectSummary>): ProjectSummary => ({
  id: "p1",
  name: "Café",
  project_type: "website",
  status: "draft",
  readiness: 30,
  created_at: "2026-12-12T10:00:00",
  updated_at: "2026-12-12T10:00:00",
  version: 1,
  team_id: null,
  team_name: null,
  owner_id: "me",
  owner_name: "Ravi Kumar",
  updated_by: "me",
  updated_by_name: "Ravi Kumar",
  ...over,
});

describe("teams (FR-22)", () => {
  it("filters the dashboard by workspace", () => {
    const personal = p({});
    const shared = p({ id: "p2", team_id: "t1", team_name: "Pixel" });
    const other = p({ id: "p3", team_id: "t2" });
    const all = [personal, shared, other];
    expect(all.filter((x) => inWorkspace(x, "all"))).toHaveLength(3);
    expect(all.filter((x) => inWorkspace(x, "personal"))).toEqual([personal]);
    expect(all.filter((x) => inWorkspace(x, "t1"))).toEqual([shared]);
  });

  it("says who edited it only when it was someone else", () => {
    expect(editedBy(p({}), "me")).toBeNull();
    expect(
      editedBy(p({ updated_by: "u2", updated_by_name: "Sana Shaikh" }), "me"),
    ).toBe("Edited by Sana");
    expect(
      editedBy(p({ updated_by: null, updated_by_name: null }), "me"),
    ).toBeNull(); // projects saved before teams
  });

  it("makes the invite link on this site", () => {
    expect(joinUrl("abc_DEF-123", "https://alignora.example")).toBe(
      "https://alignora.example/join/abc_DEF-123",
    );
  });

  it("reads the server’s times as UTC", () => {
    expect(shortDate("2026-12-19T20:00:00")).toBe(
      shortDate("2026-12-19T20:00:00Z"),
    );
  });
});
