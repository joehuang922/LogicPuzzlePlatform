/** The rooms that walls cut a grid into. Cells are ids, row * cols + col. */
export interface Rooms {
  /** Room -> its cells. */
  rooms: number[][];
  /** Cell -> the neighbouring cells with no wall between. */
  near: number[][];
}

/** `h[r][c]` = 1 is a wall below cell (r, c), `v[r][c]` = 1 one to its right. */
export function roomsOf(rows: number, cols: number, { h, v }: { h: number[][]; v: number[][] }): Rooms {
  const near: number[][] = Array.from({ length: rows * cols }, () => []);
  near.forEach((_, x) => {
    const [r, c] = [Math.floor(x / cols), x % cols];
    const joined = [];
    if (c < cols - 1 && !v[r][c]) joined.push(x + 1);
    if (r < rows - 1 && !h[r][c]) joined.push(x + cols);
    for (const y of joined) {
      near[x].push(y);
      near[y].push(x);
    }
  });
  const rooms: number[][] = [];
  const placed = new Set<number>();
  near.forEach((_, start) => {
    if (placed.has(start)) return;
    const room = [start];
    placed.add(start);
    for (const x of room) {
      for (const y of near[x]) {
        if (placed.has(y)) continue;
        placed.add(y);
        room.push(y);
      }
    }
    rooms.push(room);
  });
  return { rooms, near };
}
