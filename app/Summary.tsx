import { useRef } from "react";
import {
  Bookmark, ChevronRight, CircleAlert, Check, Download, Trash2, X,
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
  children: React.ReactNode;
  year: number;
  selected: Course[];
  mathCodes: string[];
  saved: boolean | null;
  overlaps: Map<string, Course[]>;
  remove: (ids: string[]) => void;
};

type BarProps = {
  report: RequirementReport | null;
  selected: Course[];
  program: string;
  setProgram: (program: string) => void;
  overlaps: number;
  overLimit: boolean;
  onDetails: () => void;
};

export function RequirementsBar({ report, selected, program, setProgram, overlaps, overLimit, onDetails }: BarProps) {
  const goals = program ? report?.items : undefined;
  const missing = goals?.filter(item => item.value < item.target).length;
  const total = credits(selected);
  const common = credits(selected.filter(c => c.category === "共通科目"));
  const completed = goals?.filter(item => item.value >= item.target).length ?? 0;
  const duplicate = new Set(selected.map(c => c.title.normalize("NFKC"))).size < selected.length;
  return <section className="panel requirements-bar" aria-label="履修要件">
    <div className="bar-heading">
      <h2>{report ? "履修要件" : "選択単位"}</h2>
      {report && <ProgramSelect program={program} setProgram={setProgram} />}
      <span className={missing === 0 ? "met" : ""} role="status">
        {!report ? "過年度は要件判定の対象外" : missing === undefined ? "所属選択前は標準の目安" :
          missing ? "未達の要件あり" : <><Check size={16} />単位要件を充足</>}
      </span>
      <button className="link" onClick={onDetails}>詳細<ChevronRight size={15} /></button>
    </div>
    {report ? <div className="meters" aria-live="polite">
      {goals && <div className="completion" role="img"
        aria-label={`全${goals.length}項目のうち${completed}項目を充足`} title={`充足 ${completed} / ${goals.length} 項目`}>
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="20" />
          <circle cx="24" cy="24" r="20" pathLength={goals.length}
            strokeDasharray={`${completed} ${goals.length}`} />
        </svg>
        全体
      </div>}
      {report.items.slice(0, 3).map(({ label, value, target }) => {
        const met = !!goals && value >= target;
        return <div key={label} className={met ? "gauge met" : "gauge"}>
          <div className="row-between">
            <strong>{label}{met && <Check size={15} />}</strong>
            <small>{value} / {target} 単位</small>
          </div>
          <div className="track" role="meter" aria-label={label} aria-valuemin={0}
            aria-valuenow={Math.min(value, target)} aria-valuemax={target}
            aria-valuetext={`${value} / ${target} 単位`}
            style={{ backgroundSize: `${100 / target}% 100%` }}>
            <div style={{ width: `${Math.min(100, 100 * value / target)}%` }} />
          </div>
        </div>;
      })}
    </div> : <div className="distribution" aria-live="polite">
      <div className="row-between">
        <strong>合計 {total}単位</strong>
        <span>共通科目 {common}単位</span>
        <span>専門教育科目 {total - common}単位</span>
      </div>
      <div className={total ? "track split" : "track"} aria-hidden="true">
        <div style={{ width: total ? `${100 * common / total}%` : 0 }} />
      </div>
    </div>}
    <div className="warnings" role="status">
      {overlaps > 0 && <span>時間割の重複（{overlaps}科目）</span>}
      {duplicate && <span>同じ講義名の選択があります</span>}
      {overLimit && <span>登録上限の12単位を超えています</span>}
      {program && !!report?.notes.length && <span>詳細に確認事項があります</span>}
    </div>
  </section>;
}

export function Summary({ children, year, selected, mathCodes, overlaps, remove, saved }: SummaryProps) {
  const confirm = useRef<HTMLDialogElement>(null);
  return (
    <section className="panel selection">
      <div className="row-between">
        <h2><Bookmark size={19} />選択した講義<span className="count">{selected.length}</span></h2>
        <div className="csv-actions">
          {children}
          {!!selected.length && <button className="outline download" onClick={() => download(selected, year, mathCodes)}>
            <Download size={16} />CSV出力
          </button>}
          {!!selected.length && <button className="icon" title="すべて解除" aria-label="すべて解除"
            onClick={() => confirm.current?.showModal()}><Trash2 size={17} /></button>}
        </div>
      </div>
      {selected.length ? (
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
      ) : <p className="selection-hint">時間割の講義名を押して講義を追加できます。</p>}
      {saved === false && <p className="save-status error"><CircleAlert size={15} />このブラウザーには保存できません</p>}
      <dialog className="modal" ref={confirm} aria-labelledby="clear-title">
        <h2 id="clear-title">選択をすべて解除しますか？</h2>
        <p>{year}年度の{selected.length}科目を履修プランから外します。</p>
        <form method="dialog">
          <button className="outline">キャンセル</button>
          <button className="primary danger" onClick={() => remove(selected.map(c => c.id))}>すべて解除</button>
        </form>
      </dialog>
    </section>
  );
}
