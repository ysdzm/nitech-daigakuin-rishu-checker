import { useRef, useState } from "react";
import {
  ArrowLeft, Bookmark, ChevronDown, ChevronRight, CircleAlert, ClipboardCheck,
  Check, Download, ListChecks, MonitorCheck, Trash2, X,
} from "lucide-react";
import { type Course, courseCsv, credits } from "./courses";
import { ProgramSelect } from "./ProgramSelect";
import type { RequirementReport } from "./requirements";

function download(courses: Course[], year: number, mathCodes: string[]) {
  const url = URL.createObjectURL(new Blob([courseCsv(courses, mathCodes)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `履修計画-${year}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type SummaryProps = {
  year: number;
  selected: Course[];
  mathCodes: string[];
  report: RequirementReport | null;
  program: string;
  setProgram: (program: string) => void;
  saved: boolean | null;
  overlaps: Map<string, Course[]>;
  overLimit: boolean;
  remove: (ids: string[]) => void;
  action: string;
  onAction: () => void;
};

function LiveProgress({ items }: RequirementReport) {
  const [, common, specialized, ...details] = items;
  return <div className="live-progress" aria-live="polite">
    {[common, specialized].map(({ label, value, target }) => (
      <div className="live-group" key={label}>
        <div className="row-between">
          <strong>{label}</strong>
          <span><b>{value}</b> / {target} 単位</span>
        </div>
        <progress aria-label={label} value={Math.min(value, target)} max={target} />
      </div>
    ))}
    <ul>
      {details.map(({ label, target, value, unit = "単位" }) => (
        <li className="row-between" key={label}>
          <span>{label}</span>
          {value >= target ? <Check aria-label="充足" size={15} /> : <span>あと{target - value}{unit}</span>}
        </li>
      ))}
    </ul>
  </div>;
}

export function Summary({ year, selected, mathCodes, overlaps, overLimit, remove, saved, action, onAction, report, program, setProgram }: SummaryProps) {
  const confirm = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const common = selected.filter(c => c.category === "共通科目");
  const total = credits(selected);
  const review = action === "履修チェック";
  const goal = program && report ? report.items[0] : null;
  const hasDuplicates = new Set(selected.map(c => c.title.normalize("NFKC"))).size < selected.length;
  return (
    <aside aria-label="履修プラン">
      <section className={report ? "panel summary planning" : "panel summary"}>
        <div className={total >= 100 ? "summary-art large" : "summary-art"}>
          <h2>{goal ? "修了単位の見込み" : "履修サマリー"}</h2>
          <div className="totals" aria-live="polite">
            {goal ? <><b>{goal.value}</b> / {goal.target} 単位</> :
              <><b>{total}</b>単位<span className="rule" /><b>{selected.length}</b>科目</>}
          </div>
        </div>
        <div className="summary-content">
          {report && <ProgramSelect program={program} setProgram={setProgram} />}
          {report && !program && <p className="program-hint">選択すると不足単位を自動計算します</p>}
          {goal && report ? <LiveProgress {...report} /> : <div className="breakdown">
            <span><i className="dot" />共通科目</span>
            <span><strong>{credits(common)}</strong> 単位</span>
            <span><i className="dot teal" />専門教育科目</span>
            <span><strong>{total - credits(common)}</strong> 単位</span>
          </div>}
          <div className="warnings" role="status">
            {overlaps.size > 0 && <span><CircleAlert size={15} />時間割の重複あり（{overlaps.size}科目）</span>}
            {hasDuplicates && <span><CircleAlert size={15} />同じ講義名の選択があります</span>}
            {overLimit && <span><CircleAlert size={15} />登録上限の12単位を確認してください</span>}
            {goal && report && report.notes.length > 0 && <span><CircleAlert size={15} />履修チェックに確認事項があります</span>}
          </div>
          <button className="primary" onClick={onAction}>
            {review ? <ClipboardCheck size={18} /> : <ArrowLeft size={18} />}
            {action}{review && <ChevronRight className="next" size={17} />}
          </button>
        </div>
      </section>
      <section className={expanded ? "panel selection expanded" : "panel selection"}>
        <div className="row-between">
          <h2><Bookmark size={19} />選択した講義<span className="count">{selected.length}</span></h2>
          <button className="mobile-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <Bookmark size={17} />選択した講義<span className="count">{selected.length}</span><ChevronDown size={16} />
          </button>
          {!!selected.length && <button className="icon" title="すべて解除" aria-label="すべて解除"
            onClick={() => confirm.current?.showModal()}><Trash2 size={17} /></button>}
        </div>
        {selected.length ? (
          <>
            <ul className="selection-list">
              {selected.map(c =>
                <li key={c.id} className={overlaps.has(c.id) ? "overlap" : ""}>
                  <div>
                    <a href={c.link} target="_blank" rel="noreferrer">{c.title}</a>
                    <p>{c.code} · {c.term} {c.format || c.slots.map(s => `${s.day}${s.start}–${s.end}限`).join(" / ")} · {c.credits}単位</p>
                  </div>
                  <button className="icon" aria-label={`${c.code} ${c.title}を解除`}
                    onClick={() => remove([c.id])}><X size={16} /></button>
                </li>)}
            </ul>
            <button className="outline download" onClick={() => download(selected, year, mathCodes)}>
              <Download size={16} /> CSVをダウンロード
            </button>
          </>
        ) : (
          <div className="empty selection-empty">
            <div><ListChecks size={30} /></div>
            <p>時間割の空きコマから<br />講義を追加できます</p>
          </div>
        )}
      </section>
      <p role="status" className={saved === false ? "save-status error" : "save-status"}>
        {saved === false
          ? <><CircleAlert size={15} />このブラウザーには保存できません</>
          : <><MonitorCheck size={16} />このブラウザーに自動保存</>}
      </p>
      <dialog className="modal" ref={confirm} aria-labelledby="clear-title">
        <h2 id="clear-title">選択をすべて解除しますか？</h2>
        <p>{year}年度の{selected.length}科目を履修プランから外します。</p>
        <form method="dialog">
          <button className="outline">キャンセル</button>
          <button className="primary danger" onClick={() => remove(selected.map(c => c.id))}>すべて解除</button>
        </form>
      </dialog>
    </aside>
  );
}
