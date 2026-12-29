/**
 * Count literals in unary: the returned literals say "more than k of `lits` are true", for
 * k from 0 up to the number of literals, or only up to `limit` of them.
 */
export function moreThan(
  lits: number[],
  fresh: () => number,
  clause: (...lits: number[]) => void,
  limit = lits.length,
): number[] {
  return lits.reduce<number[]>((before, q, seen) => {
    const now: number[] = [];
    for (let k = 0; k <= seen && k < limit; k++) {
      const sum = fresh();
      now.push(sum);
      // sum = before[k] or (q and before[k - 1]), where before[-1] is true.
      const [same, less] = [before[k], before[k - 1]];
      clause(sum, q ^ 1, ...(k > 0 ? [less ^ 1] : []));
      if (same !== undefined) clause(sum, same ^ 1);
      clause(sum ^ 1, q, ...(same !== undefined ? [same] : []));
      if (k > 0) clause(sum ^ 1, less, ...(same !== undefined ? [same] : []));
    }
    return now;
  }, []);
}
