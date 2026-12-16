"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookOpen, CalendarDays, ChevronDown, CircleHelp, ClipboardCheck, ExternalLink,
  GraduationCap, X,
} from "lucide-react";
import data2024 from "@/public/courses-2024.json";
import data2025 from "@/public/courses-2025.json";
import data2026 from "@/public/courses-2026.json";
import { conflicts, parseCourse, registrationLoad, syllabusSearch } from "./courses";
import { checkRequirements, isMathSubstitute, programs } from "./requirements";
import { Catalog } from "./Catalog";
import { Summary } from "./Summary";
import { Timetable } from "./Timetable";
import { Review } from "./Review";

const catalogs = {
  2026: data2026.map(parseCourse),
  2025: data2025.map(parseCourse),
  2024: data2024.map(parseCourse),
};
type Year = keyof typeof catalogs;
const years: Year[] = [2026, 2025, 2024];
const tabs = [
  { title: "時間割", icon: CalendarDays },
  { title: "講義一覧", icon: BookOpen },
  { title: "履修チェック", icon: ClipboardCheck },
] as const;
type View = typeof tabs[number]["title"];

const storageKey = "nitech-rishu:plan:v1";
type Plan = {
  year: Year;
  program: string;
  ids: Record<Year, string[]>;
  mathCodes: string[];
  quarter: Record<Year, number>;
};

const initialPlan: Plan = {
  year: 2026, program: "", ids: { 2024: [], 2025: [], 2026: [] },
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
    ids, mathCodes, quarter,
  };
}

export default function Home() {
  const [plan, setPlan] = useState(initialPlan);
  const [saved, setSaved] = useState<boolean | null>(null);
  const [view, setView] = useState<View>("時間割");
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

  const { year, program } = plan;
  const courses = catalogs[year];
  const ids = new Set(plan.ids[year]);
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

  function navigate(to: View) {
    setView(to);
    window.scrollTo(0, 0);
  }

  return (
    <>
      <header className="site-header">
        <div className="wrap header-inner">
          <div className="brand">
            <span className="brand-icon"><GraduationCap size={27} strokeWidth={2.1} /></span>
            <span>名工大院<span className="brand-space">履修チェッカー</span></span>
          </div>
          <nav aria-label="メインメニュー">
            {tabs.map(({ title, icon: Icon }) => (
              <button key={title} aria-current={view === title ? "page" : undefined}
                onClick={() => navigate(title)}>
                <Icon size={18} />{title}
                {title === "時間割" && overlaps.size > 0 && <span className="alert-dot" />}
              </button>
            ))}
          </nav>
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
        <div className="workspace-main">
          <Catalog key={year} visible={view === "講義一覧"} courses={courses} current={current} selected={ids}
            overlaps={overlaps} select={(ids, add) => changeCourses(add ? ids : [], add ? [] : ids)} />
          {view === "時間割" && <Timetable key={year} courses={courses} selected={selected}
            quarter={plan.quarter[year]} setQuarter={setQuarter} load={cap ? load : null}
            current={current} mathCodes={plan.mathCodes} changeCourses={changeCourses} />}
          {view === "履修チェック" && <Review report={report} selected={selected}
            program={program} setProgram={setProgram}
            mathCodes={plan.mathCodes} setMathCodes={mathCodes => setPlan({ ...plan, mathCodes })}
            load={load} cap={cap} overlaps={overlaps}
            showTimetable={() => {
              const first = selected.find(c => overlaps.has(c.id));
              const other = first && overlaps.get(first.id)?.[0];
              const conflictQuarter = first?.active.find(q => other?.active.includes(q));
              if (conflictQuarter) setQuarter(conflictQuarter);
              navigate("時間割");
            }} />}
        </div>
        <Summary year={year} selected={selected} saved={saved} overlaps={overlaps} overLimit={overLimit}
          mathCodes={current ? plan.mathCodes : []}
          remove={ids => changeCourses([], ids)} report={view === "履修チェック" ? null : report}
          program={program} setProgram={setProgram}
          action={view === "履修チェック" ? "時間割に戻る" : "履修チェック"}
          onAction={() => navigate(view === "履修チェック" ? "時間割" : "履修チェック")} />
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
        <p>時間割の数字は、そのコマで開講される講義の数です。マスを押して講義を追加します。前期の講義は1・2Q、後期の講義は3・4Qにまとめて入ります。</p>
        <h3>2. 入れ替え・取り消し</h3>
        <p>講義の入ったマスを押すと入れ替えや解除ができます。連続する時限や複数の曜日にまたがる講義は全枠が連動します。全遠隔・集中は表の下から選べます。詳しい日程はシラバスで確認してください。</p>
        <h3>3. 履修計画を確認する</h3>
        <p>2026年度は所属プログラムを選ぶと、講義を変更するたびに不足単位が更新されます。数理情報に振り替える講義は個別に指定してください。実際の登録は大学の教務情報システムで行ってください。</p>
        <h3>講義名から探すとき</h3>
        <p>講義一覧では教員名や時間割番号も検索できます。こちらで選んだ講義も時間割に反映され、重複するコマは赤で表示されます。</p>
        <h3>保存と書き出し</h3>
        <p>選択内容は開講年度ごとにこのブラウザーに保存します。選択した講義はCSVでダウンロードできます。ブラウザーのデータを消すと選択も消えます。</p>
        <a href={syllabusSearch} target="_blank" rel="noreferrer">名工大の公式シラバスを開く<ExternalLink size={15} /></a>
      </dialog>
    </>
  );
}
