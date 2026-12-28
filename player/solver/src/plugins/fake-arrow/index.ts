import { SatPlugin } from "../../types";
import { FakeArrowCanon, FakeArrowSolution, classifyFakeArrow } from "./sat";

/** Fake Arrow (type 61). solution_repr is { edges, fakes }, without the player's marks. */
export const fakeArrowPlugin: SatPlugin<FakeArrowCanon, FakeArrowSolution> = {
  puzzleType: 61,
  classify: classifyFakeArrow,
};
