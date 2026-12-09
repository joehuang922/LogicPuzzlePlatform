import CountryRoadEditor from "./CountryRoadEditor";
import { dumbbellFormatProblems, dumbbellWarnings } from "./dumbbellRules";

interface DumbbellEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

/** Dumbbell's board is Country Road's: the same wall and number editor, its own checks. */
export default function DumbbellEditor({ initialJson, onChange }: DumbbellEditorProps) {
  return (
    <CountryRoadEditor
      initialJson={initialJson}
      onChange={onChange}
      name="dumbbell"
      formatProblems={dumbbellFormatProblems}
      warnings={dumbbellWarnings}
      dashed
    />
  );
}
