import HeyawakeEditor from "./HeyawakeEditor";

interface HeyamaruEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

// Heyamaru's board is Heyawake's (rectangular rooms, a clue in a room's top-left cell),
// so it edits with the same room editor; only the clue cap (twice the room's cells,
// as ◎ counts 2) and the "No clues" warning differ.
export default function HeyamaruEditor({ initialJson, onChange }: HeyamaruEditorProps) {
  return <HeyawakeEditor initialJson={initialJson} onChange={onChange} variant="heyamaru" />;
}
