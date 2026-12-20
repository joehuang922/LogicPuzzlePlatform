import LRingEditor from "./LRingEditor";

interface DoubleLRingEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

/**
 * Double L-Ring (type 68) has L-Ring's question, so it has L-Ring's editor: click a cell
 * to cycle empty -> up -> right -> down -> left. Every rectangular grid is a valid layout;
 * "no arrows" and arrows pointing off the board are overridable warnings.
 */
export default function DoubleLRingEditor({ initialJson, onChange }: DoubleLRingEditorProps) {
  return <LRingEditor initialJson={initialJson} onChange={onChange} label="Double L-Ring" />;
}
