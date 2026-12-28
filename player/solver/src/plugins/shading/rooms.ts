/** Cell -> its orthogonal neighbours; with `diagonal`, all eight around it. */
export function neighbours(rows: number, cols: number, diagonal = false): number[][] {
  return Array.from({ length: rows * cols }, (_, x) => {
    const [r, c] = [Math.floor(x / cols), x % cols];
    const out: number[] = [];
    for (let y = Math.max(r - 1, 0); y <= Math.min(r + 1, rows - 1); y++) {
      for (let z = Math.max(c - 1, 0); z <= Math.min(c + 1, cols - 1); z++) {
        const steps = Math.abs(y - r) + Math.abs(z - c);
        if (steps === 1 || (diagonal && steps === 2)) out.push(y * cols + z);
      }
    }
    return out;
  });
}

/** One value per cell as rows. */
export function toRows<T>(cells: T[], cols: number): T[][] {
  return Array.from({ length: cells.length / cols }, (_, r) => cells.slice(r * cols, (r + 1) * cols));
}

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
