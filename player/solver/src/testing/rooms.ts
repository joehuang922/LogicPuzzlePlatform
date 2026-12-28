/** Room ids: each pair of neighbouring cells is joined with chance `share`. */
export function randomRooms(rows: number, cols: number, rand: () => number, share = 0.45): number[][] {
  let room = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => r * cols + c));
  const join = (a: number, b: number) => (room = room.map((row) => row.map((x) => (x === a ? b : x))));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (c + 1 < cols && rand() < share) join(room[r][c], room[r][c + 1]);
      if (r + 1 < rows && rand() < share) join(room[r][c], room[r + 1][c]);
    }
  }
  return room;
}

/** The walls between rooms: h below a cell, v to its right. */
export function wallsOf(room: number[][]): { h: number[][]; v: number[][] } {
  const wall = (a: number, b: number) => (a === b ? 0 : 1);
  return {
    h: room.slice(1).map((row, r) => row.map((x, c) => wall(x, room[r][c]))),
    v: room.map((row) => row.slice(1).map((x, c) => wall(x, row[c]))),
  };
}
