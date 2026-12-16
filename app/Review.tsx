import { Check, ChevronRight, CircleAlert, CircleCheck, ExternalLink, Info } from "lucide-react";
import { type Course, credits, isRegistrationExempt } from "./courses";
import { type RequirementReport, isMathSubstitute } from "./requirements";
import { ProgramSelect } from "./ProgramSelect";

type ReviewProps = {
  report: RequirementReport | null;
  selected: Course[];
  program: string;
  setProgram: (p: string) => void;
  mathCodes: string[];
  setMathCodes: (codes: string[]) => void;
  load: number[];
  cap: boolean;
  overlaps: Map<string, Course[]>;
  showTimetable: () => void;
};

export function Review({ report, selected, program, setProgram, mathCodes, setMathCodes, load, cap, overlaps, showTimetable }: ReviewProps) {
  const candidates = selected.filter(c => isMathSubstitute(c.code));
  const exempt = selected.filter(isRegistrationExempt);
  const unscheduled = selected.filter(c => !c.slots.length).length;
  const aboveLimit = cap && load.some(n => n > 12);

  return (
    <section className="review">
      <div className="section-title"><h1>履修要件の詳細</h1></div>
      <div className="panel review-card">
        <div className="row-between">
          <h2>時間割の重複</h2>
          <button className="link" onClick={showTimetable}>時間割へ<ChevronRight size={16} /></button>
        </div>
        {overlaps.size ? (
          <ul className="conflict-list">
            {[...overlaps].map(([id, others]) => {
              const course = selected.find(c => c.id === id)!;
              return <li key={id}>
                <strong>{course.code} {course.title}</strong>
                <span>{others.map(c => c.code).join("・")} と重複</span>
              </li>;
            })}
          </ul>
        ) : selected.length > unscheduled
          ? <p className="okay"><CircleCheck size={17} />曜日・時限が重なる講義はありません</p>
          : <p>曜日・時限の決まった講義が選択されていません。</p>}
        {!!unscheduled && <p>全遠隔・集中の{unscheduled}科目は、個別に日程を確認してください。</p>}
      </div>

      {report ? (
        <>
          <div className="panel review-card">
            <h2>修了に必要な単位</h2>
            <p>2026年度入学者向けの目安です。選択した2026年度の講義を集計します。</p>
            <ProgramSelect program={program} setProgram={setProgram} />
            {candidates.length > 0 && <fieldset className="math-options">
              <legend>数理情報科目として登録する講義</legend>
              <p>チェックした講義は、専門工学分野や指定科目から外して数理情報に算入します。教務情報システムでも同じ区分を選択してください。</p>
              {candidates.map(c => <label key={c.code}>
                <input type="checkbox" checked={mathCodes.includes(c.code)}
                  onChange={e => setMathCodes(e.target.checked
                    ? [...mathCodes, c.code] : mathCodes.filter(code => code !== c.code))} />
                {c.code}　{c.title}（{c.credits}単位）
              </label>)}
            </fieldset>}
            {program && <>
              <p>各項目に算入できる単位数と、修了に必要な最低単位数を表示します。</p>
              <ul className="progress-list">
                {report.items.map(({ label, target, value, unit = "単位" }) => (
                  <li key={label} className={value >= target ? "met" : ""}>
                    <span>{label}</span>
                    <progress aria-label={label} max={target} value={Math.min(value, target)} />
                    <span><b>{value}</b> / {target} {unit}</span>
                    {value >= target ? <Check aria-label="充足" size={17} />
                      : <small>あと{target - value}{unit}</small>}
                  </li>
                ))}
              </ul>
            </>}
            {report.notes.map(note => <p key={note} className="note"><Info size={16} />{note}</p>)}
            {program === "創造工学" && <p>学部で大学院の倫理科目が認定済みの場合、倫理科目は再履修できません。</p>}
            <p>1年次は原則20単位以上の履修を計画します。既修得・認定単位、学年による履修制限、研究指導や学位審査は判定に含みません。履修前に指導教員と確認してください。</p>
          </div>
          <div className="panel review-card">
            <h2>履修登録の上限</h2>
            {cap ? <>
              <div className="loads">{load.map((n, index) =>
                <div key={index} className={n > 12 ? "above" : ""}>
                  <small>{index + 1}Q</small><strong>{n}</strong> / 12
                </div>)}
              </div>
              {aboveLimit && <p className="conflict"><CircleAlert size={16} />12単位を超えるクォーターがあります。</p>}
              <p>各クォーターの上限は12単位です。半期科目は2等分し、上限の対象外となる科目を除いています。社会人イノベーションプログラムは対象外です。</p>
            </> : <p>社会人イノベーションプログラムには12単位の上限は適用されません。</p>}
            {exempt.length > 0 && <p className="note"><Info size={16} />選択した講義のうち{exempt.length}科目（{credits(exempt)}単位）は通常の履修登録の対象外です。Moodleでの手続きを確認してください。</p>}
          </div>
          <p>参照　2026年度『大学院 学生生活案内』34頁、別表2（40〜53頁）、別表4（57〜60頁）、63〜69頁、72〜73頁</p>
          <a href="https://course.web.nitech.ac.jp/graduate.html" target="_blank" rel="noreferrer">大学院生向け履修登録案内<ExternalLink size={15} /></a>
        </>
      ) : <div className="panel review-card">
        <h2>過年度の履修計画</h2>
        <p>単位要件と登録上限のチェックは2026年度版のみに対応しています。修了に必要な単位は入学年度の学生生活案内で確認してください。</p>
      </div>}
    </section>
  );
}
