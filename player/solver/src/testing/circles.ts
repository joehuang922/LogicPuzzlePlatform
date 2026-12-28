import { MajorityCircle } from "../plugins/shading/circles";
import { Dice } from "./bruteForce";

/** The colour a circle at (dr, dc) has on these states (1 = shaded): 0 white, 1 black, 2 gray. */
export function colorAt(states: number[][], dr: number, dc: number): number {
  let [on, off] = [0, 0];
  states.forEach((row, r) =>
    row.forEach((s, c) => {
      if (Math.abs(2 * r + 1 - dr) > 1 || Math.abs(2 * c + 1 - dc) > 1) return;
      if (s) on++;
      else off++;
    }),
  );
  return on === off ? 2 : on > off ? 1 : 0;
}

/** Circles read off the states on this share of the edges and corners, a few of them wrong. */
export function randomCircles(states: number[][], share: number, wrong: number, { rand, pick }: Dice): MajorityCircle[] {
  const circles: MajorityCircle[] = [];
  for (let dr = 1; dr < 2 * states.length; dr++) {
    for (let dc = 1; dc < 2 * states[0].length; dc++) {
      if ((dr % 2 === 1 && dc % 2 === 1) || rand() >= share) continue;
      circles.push({ dr, dc, color: rand() < wrong ? pick(3) : colorAt(states, dr, dc) });
    }
  }
  return circles;
}
