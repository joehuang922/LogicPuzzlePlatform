/**
 * Question relays (docs/relay): a sudoku-family board can mark a cell with a
 * boxed letter whose digit is carried from the question before it. The parser
 * blanks such cells and reports them as relay labels.
 */

/** A relay label cell: its letter ("?" when unread) and 0-based row and column. */
export interface RelayLabel {
  label: string;
  r: number;
  c: number;
}

/**
 * The notice for a board parsed on its own (batch upload, New Question): its
 * label cells are blank, so it may have several solutions until the carried
 * digit is added. Null when the board has no labels.
 */
export function relayLabelNotice(labels: RelayLabel[] | undefined): string | null {
  if (!labels?.length) return null;
  const list = [...labels]
    .sort((a, b) => a.r - b.r || a.c - b.c)
    .map((l) => `${l.label} at row ${l.r + 1}, column ${l.c + 1}`)
    .join("; ");
  return (
    `Relay labels: ${list}. A label cell holds a digit carried from another question, ` +
    "so it is left blank: add the digit as a given, or the board may not have one solution."
  );
}
