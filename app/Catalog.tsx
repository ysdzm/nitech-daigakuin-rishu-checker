import { useEffect, useRef, useState } from "react";
import {
  ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight,
  CircleAlert, ExternalLink, RotateCcw, Search, SearchX, X,
} from "lucide-react";
import {
  type Course, type Filters, type Sort, type SortKey,
  days, defaultFilters, filterCourses, periods, quarters,
} from "./courses";
import { courseGroup, isMathCourse } from "./requirements";

type CatalogProps = {
  visible: boolean;
  courses: Course[];
  current: boolean;
  selected: Set<string>;
  overlaps: Map<string, Course[]>;
  select: (ids: string[], add: boolean) => void;
};

const columns: [SortKey, string][] = [
  ["title", "講義名"], ["category", "科目区分"], ["term", "開講期"],
  ["day", "曜日・時限"], ["credits", "単位"],
];
const pageSize = 20;
const categories = ["共通科目", "専門教育科目"];
const math = "数理情報（代替含む）";

function Dropdown({ label, value, onChange, children }: {
  label: string; value: string; onChange: (value: string) => void; children: React.ReactNode;
}) {
  return (
    <label className={value ? "select active" : "select"}>
      <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
        <option value="">{label}</option>
        {children}
      </select>
      <ChevronDown size={16} />
    </label>
  );
}

function When({ course }: { course: Course }) {
  return course.format || course.slots.map(s =>
    <span className="slot-label" key={s.day}>{s.day} {s.start}–{s.end}限</span>
  );
}

export function Catalog({ visible, courses, current, selected, overlaps, select }: CatalogProps) {
  const [filters, setFilters] = useState(defaultFilters);
  const [sort, setSort] = useState<Sort>({ key: "code", descending: false });
  const [page, setPage] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!visible) return;
    function focusSearch(event: KeyboardEvent) {
      if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey &&
        !(event.target instanceof HTMLInputElement) && search.current?.offsetWidth) {
        event.preventDefault();
        search.current.focus();
      }
    }
    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, [visible]);

  // 時間割に戻っても検索条件とページは保持し、一覧を表示するときだけ集計する。

  if (!visible) return null;
  const groups = current ? [...new Set(courses.map(c => courseGroup(c.code)))].filter(Boolean) : [];
  const { category } = filters;
  const subGroup = category && !categories.includes(category);
  const pool = subGroup ? courses.filter(c =>
    category === math ? isMathCourse(c.code) : courseGroup(c.code) === category
  ) : courses;
  const results = filterCourses(pool, { ...filters, category: subGroup ? "" : category }, selected, sort);
  const pages = Math.ceil(results.length / pageSize);
  const index = Math.max(0, Math.min(page, pages - 1));
  const rows = results.slice(index * pageSize, (index + 1) * pageSize);
  const checked = rows.filter(c => selected.has(c.id)).length;

  function change(patch: Partial<Filters>) {
    setFilters({ ...filters, ...patch });
    setPage(0);
  }
  function order(key: SortKey) {
    setSort(sort.key === key && sort.descending
      ? { key: "code", descending: false }
      : { key, descending: sort.key === key });
    setPage(0);
  }
  function goTo(next: number) {
    setPage(next);
    top.current?.scrollIntoView({ block: "start" });
  }
  const reset = <button className="reset" onClick={() => {
    change(defaultFilters);
    setSort({ key: "code", descending: false });
  }}><RotateCcw size={15} />リセット</button>;

  return (
    <section ref={top} className="catalog">
      <div className="section-title">
        <h1>講義を探す<span className="count" aria-live="polite">{results.length}件</span></h1>
        <label className="switch">
          <input type="checkbox" role="switch" checked={filters.selectedOnly}
            onChange={e => change({ selectedOnly: e.target.checked })} />
          選択中のみ
        </label>
      </div>
      <div className="search">
        <Search size={21} />
        <input ref={search} value={filters.query} aria-label="講義検索"
          placeholder="講義名・担当教員・時間割番号で検索"
          onChange={e => change({ query: e.target.value })} />
        {filters.query
          ? <button className="icon" aria-label="検索語を消去" onClick={() => { change({ query: "" }); search.current?.focus(); }}><X size={18} /></button>
          : <kbd>/</kbd>}
      </div>
      <div className="filters">
        <Dropdown label="開講期" value={filters.term} onChange={term => change({ term })}>
          {quarters.map(q => <option key={q} value={q}>{q}Q（{q <= 2 ? "前" : "後"}期{q % 2 ? "前" : "後"}半）</option>)}
        </Dropdown>
        <Dropdown label="曜日" value={filters.day} onChange={day => change({ day })}>
          {days.map(d => <option key={d} value={d}>{d}曜日</option>)}
          <option>全遠隔</option><option>集中</option>
        </Dropdown>
        <Dropdown label="時限" value={filters.period} onChange={period => change({ period })}>
          {periods.map(p => <option key={p} value={p}>{p}–{p + 1}限</option>)}
        </Dropdown>
        <Dropdown label="科目区分" value={category} onChange={category => change({ category })}>
          {categories.map(c => <option key={c}>{c}</option>)}
          {current && <optgroup label="修了要件の区分">
            {groups.map(g => <option key={g}>{g}</option>)}
            <option>{math}</option>
          </optgroup>}
        </Dropdown>
        {reset}
      </div>
      <div className="panel table-panel">
        <div className="mobile-sort">
          <Dropdown label="時間割番号順" value={sort.key === "code" ? "" : sort.key}
            onChange={value => { setSort({ key: (value || "code") as SortKey, descending: false }); setPage(0); }}>
            {columns.map(([key, label]) => <option key={key} value={key}>{label}順</option>)}
          </Dropdown>
          <button className="icon" aria-label="昇順・降順を切り替える" onClick={() => {
            setSort({ ...sort, descending: !sort.descending }); setPage(0);
          }}>{sort.descending ? <ArrowDown size={17} /> : <ArrowUp size={17} />}</button>
          {reset}
        </div>
        <table className="course-table">
          <thead>
            <tr>
              <th className="check-cell">
                <input type="checkbox" aria-label="このページの講義をすべて選択"
                  ref={node => { if (node) node.indeterminate = checked > 0 && checked < rows.length; }}
                  disabled={!rows.length} checked={!!rows.length && checked === rows.length}
                  onChange={e => select(rows.map(c => c.id), e.target.checked)} />
              </th>
              {columns.map(([key, label]) => (
                <th key={key} className={key}
                  aria-sort={sort.key === key ? sort.descending ? "descending" : "ascending" : undefined}>
                  <button onClick={() => order(key)}>
                    {label}{sort.key !== key ? <ArrowUpDown size={13} /> : sort.descending ? <ArrowDown size={14} /> : <ArrowUp size={14} />}
                  </button>
                </th>
              ))}
              <th className="syllabus">シラバス</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(c => {
              const active = selected.has(c.id);
              const clash = overlaps.get(c.id);
              return (
                <tr key={c.id} className={active ? "chosen" : ""}
                  onClick={event => {
                    if (!(event.target as Element).closest("input, a") && !window.getSelection()?.toString()) select([c.id], !active);
                  }}>
                  <td className="check-cell">
                    <input type="checkbox" checked={active} aria-label={`${c.code} ${c.title}を選択`}
                      onChange={e => select([c.id], e.target.checked)} />
                  </td>
                  <td className="title">
                    <strong>{c.title}</strong>
                    <span className="caption">{c.code}<span className="divider" />{c.teacher.replaceAll("　", " ")}</span>
                    {clash && <span className="conflict"><CircleAlert size={13} />{clash[0].title}{clash.length > 1 && " ほか"}と重複</span>}
                  </td>
                  <td className="category" title={current ? courseGroup(c.code) : undefined}>
                    <span className={c.category === "共通科目" ? "tag common" : "tag special"}>{c.category}</span>
                  </td>
                  <td className="term">{c.term}</td>
                  <td className="day" title={c.schedule}><When course={c} /></td>
                  <td className="credits">{c.credits}<span>単位</span></td>
                  <td className="syllabus">
                    <a className="icon" href={c.link} target="_blank" rel="noreferrer"
                      aria-label={`${c.code} ${c.title}のシラバス（新しいタブ）`}><ExternalLink size={17} /></a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && <div className="empty">
          <SearchX size={32} /><h3>該当する講義はありません</h3>
          <button className="outline" onClick={() => change(defaultFilters)}>すべての講義を表示</button>
        </div>}
        {!!rows.length && (
          <div className="pagination">
            <span>{results.length}件中 {index * pageSize + 1}–{index * pageSize + rows.length}件</span>
            <button className="icon" aria-label="前のページ" disabled={!index} onClick={() => goTo(index - 1)}><ChevronLeft size={18} /></button>
            <select aria-label="ページ" value={index} onChange={e => goTo(Number(e.target.value))}>
              {Array.from({ length: pages }, (_, i) => <option key={i} value={i}>{i + 1} / {pages}</option>)}
            </select>
            <button className="icon" aria-label="次のページ" disabled={index + 1 === pages} onClick={() => goTo(index + 1)}><ChevronRight size={18} /></button>
          </div>
        )}
      </div>
    </section>
  );
}
