import { ChevronDown } from "lucide-react";
import { programs } from "./requirements";

export function ProgramSelect({ program, setProgram }: {
  program: string;
  setProgram: (program: string) => void;
}) {
  return (
    <label className="select program">
      <select aria-label="所属プログラム" value={program} onChange={e => setProgram(e.target.value)}>
        <option value="">所属プログラムを選択</option>
        {programs.map(p => <option key={p} value={p}>{p}プログラム</option>)}
      </select>
      <ChevronDown size={17} />
    </label>
  );
}
