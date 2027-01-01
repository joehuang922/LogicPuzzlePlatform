import { describe, expect, it } from "vitest";
import { RelayMemberState, RelayRun, completedRun, runBefore } from "./relayPlay";
import { solveGain, summarizeXp } from "./xp";

const ISSUE_1 = "2027-01-01 10:00:00";
const ISSUE_2 = "2027-02-01 10:00:00";
const member = (n: number, createdAt: string, firstFinishedAt: string | null, solveXp = 25): RelayMemberState => ({
  puzzleId: `q${n}`, createdAt, solveXp, firstFinishedAt,
});

describe("completedRun", () => {
  it("is the whole chain once every question is solved", () => {
    const run = completedRun([
      member(164, ISSUE_1, "2027-01-02 09:00:00"),
      member(165, ISSUE_1, "2027-01-03 09:00:00"),
      member(166, ISSUE_1, "2027-01-02 12:00:00"),
    ]);
    expect(run).toEqual({ length: 3, completedAt: "2027-01-03 09:00:00", xp: 38 });
  });

  it("is nothing while a question of the batch is unsolved", () => {
    expect(completedRun([member(164, ISSUE_1, "2027-01-02 09:00:00"), member(165, ISSUE_1, null)])).toBeNull();
    expect(completedRun([member(164, ISSUE_1, null), member(165, ISSUE_1, "2027-01-02 09:00:00")])).toBeNull();
  });

  it("keeps the run finished before the relay was continued", () => {
    const chain = [
      member(164, ISSUE_1, "2027-01-02 09:00:00"),
      member(165, ISSUE_1, "2027-01-03 09:00:00"),
      member(178, ISSUE_2, null),
      member(179, ISSUE_2, null),
    ];
    expect(completedRun(chain)).toEqual({ length: 2, completedAt: "2027-01-03 09:00:00", xp: 25 });
    chain[2].firstFinishedAt = "2027-02-02 09:00:00";
    expect(completedRun(chain)!.length).toBe(2);
    chain[3].firstFinishedAt = "2027-02-03 09:00:00";
    expect(completedRun(chain)).toEqual({ length: 4, completedAt: "2027-02-03 09:00:00", xp: 50 });
  });

  it("doesn't count a first batch finished only after the next one came", () => {
    const chain = [member(164, ISSUE_1, "2027-03-01 09:00:00"), member(178, ISSUE_2, null)];
    expect(completedRun(chain)).toBeNull();
  });
});

describe("relay XP", () => {
  const run = (states: RelayMemberState[]): RelayRun => ({
    groupId: 1, name: "Q164–166", members: states.length, states, ...completedRun(states)!,
  });

  it("adds completed relays to the total", () => {
    const summary = summarizeXp([], [], [], [{ xp: 40 }, { xp: 10 }]);
    expect(summary.fromRelays).toBe(50);
    expect(summary.total).toBe(50);
  });

  it("reports the relay a solve completed, and only the growth of a continued one", () => {
    const solves = [
      { typeId: 1, difficulty: 3, size: null, firstFinishedAt: "2027-01-02 09:00:00" },
      { typeId: 1, difficulty: 3, size: null, firstFinishedAt: "2027-01-03 09:00:00" },
    ];
    const complete = run([member(164, ISSUE_1, "2027-01-02 09:00:00"), member(165, ISSUE_1, "2027-01-03 09:00:00")]);
    const gain = solveGain(solves, [], "2027-01-03 09:00:00", 1, new Map(), [], [complete]);
    expect(gain.fromRelays).toBe(25);
    expect(gain.fromSolves).toBe(25);
    expect(gain.earned).toBe(50);
    expect(gain.fromMissions).toBe(0);
    expect(gain.relaysCompleted).toEqual([{ groupId: 1, name: "Q164–166", length: 2, members: 2, xp: 25 }]);

    const continued = run([
      member(164, ISSUE_1, "2027-01-02 09:00:00"),
      member(165, ISSUE_1, "2027-01-03 09:00:00"),
      member(178, ISSUE_2, "2027-02-02 09:00:00"),
    ]);
    expect(runBefore(continued, "2027-02-02 09:00:00")).toEqual({ length: 2, completedAt: "2027-01-03 09:00:00", xp: 25 });
    const more = solveGain(
      [...solves, { typeId: 1, difficulty: 3, size: null, firstFinishedAt: "2027-02-02 09:00:00" }],
      [], "2027-02-02 09:00:00", 1, new Map(), [], [continued],
    );
    expect(more.fromRelays).toBe(13); // 38 now, 25 before
    expect(more.relaysCompleted.map((r) => r.length)).toEqual([3]);
  });
});
