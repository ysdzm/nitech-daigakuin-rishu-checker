"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown, CircleHelp, ExternalLink,
  GraduationCap, X,
} from "lucide-react";
import data2024 from "@/public/courses-2024.json";
import { CsvImport } from "./CsvImport";
import data2025 from "@/public/courses-2025.json";
import data2026 from "@/public/courses-2026.json";
import { conflicts, parseCourse, registrationLoad, syllabusSearch } from "./courses";
import { checkRequirements, courseGroup, isMathSubstitute, programs } from "./requirements";
import { FieldFilter } from "./FieldFilter";
import { Catalog } from "./Catalog";
import { RequirementsBar, Summary } from "./Summary";
import { Timetable } from "./Timetable";
import { Review } from "./Review";

const catalogs = {
  2026: data2026.map(parseCourse),
  2025: data2025.map(parseCourse),
  2024: data2024.map(parseCourse),
};
type Year = keyof typeof catalogs;
const years: Year[] = [2026, 2025, 2024];
const groups = [...new Set(years.flatMap(y => catalogs[y].map(c => courseGroup(c.code))))];
const storageKey = "nitech-rishu:plan:v1";
type Plan = {
  fields: string[];
  year: Year;
  program: string;
  ids: Record<Year, string[]>;
  mathCodes: string[];
  quarter: Record<Year, number>;
};

const initialPlan: Plan = {
  fields: [], year: 2026, program: "", ids: { 2024: [], 2025: [], 2026: [] },
  mathCodes: [], quarter: { 2024: 1, 2025: 1, 2026: 1 },
};

function readPlan() {
  const data = JSON.parse(localStorage.getItem(storageKey) ?? "null");
  if (!data) return initialPlan;
  const ids = { ...initialPlan.ids };
  const quarter = { ...initialPlan.quarter };
  for (const year of years) {
    const saved = new Set<string>(Array.isArray(data.ids?.[year]) ? data.ids[year] : []);
    ids[year] = catalogs[year].map(c => c.id).filter(id => saved.has(id));
    const q = data.quarter?.[year];
    quarter[year] = [1, 2, 3, 4].includes(q) ? q :
      catalogs[year].find(c => saved.has(c.id))?.active[0] ?? 1;
  }
  const mathCodes = catalogs[2026].filter(c =>
    ids[2026].includes(c.id) && isMathSubstitute(c.code) &&
    Array.isArray(data.mathCodes) && data.mathCodes.includes(c.code)
  ).map(c => c.code);
  return {
    year: years.find(y => y === data.year) ?? initialPlan.year,
    program: programs.find(p => p === data.program) ?? "",
    fields: groups.filter(g => Array.isArray(data.fields) && data.fields.includes(g)),
    ids, mathCodes, quarter,
  };
}

export default function Home() {
  const [plan, setPlan] = useState(initialPlan);
  const [saved, setSaved] = useState<boolean | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const search = useRef<HTMLDialogElement>(null);
  const details = useRef<HTMLDialogElement>(null);
  const help = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    try {
      setPlan(readPlan());
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, []);

  useEffect(() => {
    if (saved === null) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(plan));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [plan, saved]);

  const { year, program, fields } = plan;
  const courses = catalogs[year];
  const ids = new Set(plan.ids[year]);
  const candidates = fields.length ? courses.filter(c => fields.includes(courseGroup(c.code))) : courses;
  const selected = courses.filter(c => ids.has(c.id));
  const overlaps = conflicts(selected);
  const load = registrationLoad(selected);
  const current = year === 2026;
  const report = current ? checkRequirements(selected, program, plan.mathCodes) : null;
  const cap = current && program !== "社会人イノベーション";
  const overLimit = cap && load.some(n => n > 12);

  function setQuarter(q: number) {
    setPlan(prev => ({ ...prev, quarter: { ...prev.quarter, [year]: q } }));
  }

  function setProgram(program: string) {
    setPlan(prev => ({ ...prev, program }));
  }

  function changeCourses(add: string[], remove: string[], math?: { code: string; enabled: boolean }) {
    setPlan(prev => {
      const next = new Set(prev.ids[year]);
      for (const id of remove) next.delete(id);
      for (const id of add) next.add(id);
      const mathCodes = new Set(prev.mathCodes);
      if (current) {
        for (const c of courses) {
          if (!next.has(c.id)) mathCodes.delete(c.code);
          else if (c.code === math?.code && isMathSubstitute(c.code)) {
            if (math.enabled) mathCodes.add(c.code);
            else mathCodes.delete(c.code);
          }
        }
      }
      return { ...prev, mathCodes: [...mathCodes], ids: { ...prev.ids, [year]: [...next] } };
    });
  }

  return (
    <>
      <header className="site-header">
        <div className="wrap header-inner">
          <div className="brand">
            <span className="brand-icon"><GraduationCap size={27} strokeWidth={2.1} /></span>
            <span>名工大院<span className="brand-space">履修チェッカー</span></span>
          </div>
          <div className="header-end">
            <label className="select year">
              <select aria-label="開講年度" value={year} onChange={e => {
                setPlan({ ...plan, year: Number(e.target.value) as Year });
                window.scrollTo(0, 0);
              }}>
                {years.map(y => <option key={y} value={y}>{y}年度</option>)}
              </select>
              <ChevronDown size={16} />
            </label>
            <button className="help" aria-label="使い方" onClick={() => help.current?.showModal()}>
              <CircleHelp size={19} /><span>使い方</span>
            </button>
          </div>
        </div>
      </header>

      <main className="wrap workspace">
        <RequirementsBar report={report} selected={selected} program={program} setProgram={setProgram}
          overlaps={overlaps.size} overLimit={overLimit} onDetails={() => details.current?.showModal()} />
        <Timetable key={year} courses={candidates}
          fieldFilter={<FieldFilter groups={groups} fields={fields}
            apply={fields => setPlan(prev => ({ ...prev, fields }))} />} selected={selected}
          quarter={plan.quarter[year]} setQuarter={setQuarter} load={cap ? load : null}
          current={current} mathCodes={plan.mathCodes} changeCourses={changeCourses}
          onSearch={() => { setSearchOpen(true); search.current?.showModal(); }} />
        <Summary year={year} selected={selected} saved={saved} overlaps={overlaps}
          mathCodes={current ? plan.mathCodes : []} remove={ids => changeCourses([], ids)}>
          <CsvImport key={year} year={year} courses={courses} selected={selected}
            add={(added, math) => {
              changeCourses(added, []);
              if (current && math.length) setPlan(prev => ({
                ...prev, mathCodes: [...new Set([...prev.mathCodes, ...math.filter(isMathSubstitute)])],
              }));
            }} />
        </Summary>
        <dialog className="modal sheet" ref={search} onClose={() => setSearchOpen(false)} aria-label="講義を探す">
          <form method="dialog"><button className="icon" aria-label="閉じる"><X /></button></form>
          <Catalog visible={searchOpen} key={[year, ...fields].join("-")} courses={candidates} current={current} selected={ids}
            overlaps={overlaps} select={(ids, add) => changeCourses(add ? ids : [], add ? [] : ids)} />
        </dialog>
        <dialog className="modal sheet requirements-detail" ref={details} aria-label="履修要件の詳細">
          <form method="dialog"><button className="icon" aria-label="閉じる"><X /></button></form>
          <Review report={report} selected={selected} program={program} setProgram={setProgram}
            mathCodes={plan.mathCodes} setMathCodes={mathCodes => setPlan({ ...plan, mathCodes })}
            load={load} cap={cap} overlaps={overlaps}
            showTimetable={() => {
              const first = selected.find(c => overlaps.has(c.id));
              const other = first && overlaps.get(first.id)?.[0];
              const q = first?.active.find(q => other?.active.includes(q));
              if (q) setQuarter(q);
              details.current?.close();
            }} />
        </dialog>
      </main>

      <footer className="wrap footer">
        <span>名古屋工業大学大学院 工学研究科 博士前期課程向けの非公式ツールです。</span>
        <a href={syllabusSearch} target="_blank" rel="noreferrer">公式シラバス<ExternalLink size={14} /></a>
      </footer>
      <dialog className="modal" ref={help} aria-labelledby="help-title">
        <div className="row-between">
          <h2 id="help-title">使い方</h2>
          <button className="icon" aria-label="閉じる" onClick={() => help.current?.close()}><X /></button>
        </div>
        <h3>1. 空きコマから選ぶ</h3>
        <p>時間割には開講される講義名が並びます。同名の講義はまとめて表示します。マスを押して担当教員や時間割番号を確認し、講義を追加します。前期の講義は1・2Q、後期の講義は3・4Qにまとめて入ります。</p>
        <h3>2. 入れ替え・取り消し</h3>
        <p>講義の入ったマスを押すと入れ替えや解除ができます。連続する時限や複数の曜日にまたがる講義は全枠が連動します。全遠隔・集中は表の下から選べます。詳しい日程はシラバスで確認してください。</p>
        <h3>3. 履修計画を確認する</h3>
        <p>2026年度は所属プログラムを選ぶと、講義を変更するたびに不足単位が更新されます。「詳細」で不足項目を確認し、数理情報に振り替える講義を指定できます。実際の登録は大学の教務情報システムで行ってください。</p>
        <h3>講義名から探すとき</h3>
        <p>「全分野」で候補を絞れます。設定は全年度共通で、CSV読み込みには影響しません。「講義を探す」では教員名や時間割番号も検索できます。こちらで選んだ講義も時間割に反映され、重複するコマは赤で表示されます。</p>
        <h3>CSVから追加する</h3>
        <p>開講年度を合わせて「CSVを読み込む」を押します。成績表の「科目」「合否」列を使い、修得年度・修得学期があれば候補を絞ります。同名の講義は時間割番号を選んでください。既存の選択は残ります。</p>
        <h3>保存と書き出し</h3>
        <p>選択内容は開講年度ごとにこのブラウザーに保存します。選択した講義はCSVでダウンロードできます。ブラウザーのデータを消すと選択も消えます。</p>
        <a href={syllabusSearch} target="_blank" rel="noreferrer">名工大の公式シラバスを開く<ExternalLink size={15} /></a>
      </dialog>
    </>
  );
}
