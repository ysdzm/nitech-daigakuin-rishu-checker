export type CourseRecord = {
  id: string;
  code: string;
  title: string;
  category: string;
  credits: number;
  teacher: string;
  schedule: string;
};

export const quarters = [1, 2, 3, 4];
export const days = ["月", "火", "水", "木", "金"];
export const periods = [1, 3, 5, 7, 9, 11, 13];
export const syllabusSearch = "https://syllabus.ict.nitech.ac.jp/search2.php";

export function normalize(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

export function parseCourse(record: CourseRecord) {
  const { schedule, title, code, teacher, id } = record;
  const quarter = schedule.match(/^第([1-4])クォーター/);
  const active = quarter ? [Number(quarter[1])] : [
    ...(schedule.includes("前期") ? [1, 2] : []),
    ...(schedule.includes("後期") ? [3, 4] : []),
  ];
  const term = quarter ? `${quarter[1]}Q` : active.length === 4 ? "通年" : schedule.slice(0, 2);
  const slots = Array.from(schedule.matchAll(/([月火水木金])曜(\d+)-(\d+)限/g),
    ([, day, start, end]) => ({ day, start: Number(start), end: Number(end) }));
  const format = schedule.includes("全遠隔") ? "全遠隔" : schedule.includes("集中") ? "集中" : "";
  return {
    ...record, term, active, slots, format,
    searchText: normalize([title, code, teacher, id, schedule, term, record.category].join("|")),
    link: `https://syllabus.ict.nitech.ac.jp/view.php?id=${id}`,
  };
}

export type Course = ReturnType<typeof parseCourse>;

// 時間割は2時限で1枠。曜日未指定の検索でも同じ範囲を使う。
export function meetsAt(course: Course, day: string, period: number): boolean {
  return course.slots.some(slot =>
    (!day || slot.day === day) && slot.start <= period + 1 && slot.end >= period
  );
}

export function coursesBySlot(courses: Course[], quarter: number): Map<string, Course[]> {
  const active = courses.filter(course => course.active.includes(quarter));
  const slots = new Map<string, Course[]>();
  for (const period of periods) {
    for (const day of days) {
      slots.set(`${day}${period}`, active.filter(c => meetsAt(c, day, period)));
    }
  }
  for (const format of ["全遠隔", "集中"]) {
    slots.set(format, active.filter(c => c.format === format));
  }
  return slots;
}

export const defaultFilters = {
  query: "", term: "", day: "", period: "", category: "", selectedOnly: false,
};
export type Filters = typeof defaultFilters;
export type SortKey = "code" | "title" | "category" | "term" | "day" | "credits";
export type Sort = { key: SortKey; descending: boolean };

const collator = new Intl.Collator("ja", { numeric: true });

function sortValue(course: Course, key: SortKey) {
  if (key === "term") return course.active[0] * 10 + course.active.length;
  if (key === "day") {
    const slot = course.slots[0];
    return slot ? days.indexOf(slot.day) * 20 + slot.start : course.format === "全遠隔" ? 110 : 120;
  }
  return course[key];
}

export function filterCourses(courses: Course[], filters: Filters, selected: Set<string>, sort: Sort) {
  const { query, term, day, period, category, selectedOnly } = filters;
  const words = query.trim().split(/\s+/).map(normalize);
  const result = courses.filter(course => {
    if (selectedOnly && !selected.has(course.id)) return false;
    if (category && category !== course.category) return false;
    if (term && !course.active.includes(Number(term))) return false;
    if (period && !meetsAt(course, day, Number(period))) return false;
    if (!period && day && day !== course.format && !course.slots.some(slot => slot.day === day)) return false;
    return words.every(word => course.searchText.includes(word));
  });

  return result.sort((a, b) => {
    const left = sortValue(a, sort.key);
    const right = sortValue(b, sort.key);
    const order = typeof left === "number" && typeof right === "number"
      ? left - right : collator.compare(String(left), String(right));
    return (sort.descending ? -order : order) || a.code.localeCompare(b.code);
  });
}

// 候補を選ぶ段階でも、表示中の枠以外の曜日・クォーターを含めて照合する。
export function overlapsWith(a: Course, b: Course): boolean {
  return a.id !== b.id && a.active.some(q => b.active.includes(q)) &&
    a.slots.some(x => b.slots.some(y =>
      x.day === y.day && x.start <= y.end && y.start <= x.end
    ));
}

export function conflicts(courses: Course[]) {
  const overlaps = new Map<string, Course[]>();
  const weekly = courses.filter(course => course.slots.length);
  for (const [index, a] of weekly.entries()) {
    for (const b of weekly.slice(index + 1)) {
      if (overlapsWith(a, b)) {
        overlaps.set(a.id, [...(overlaps.get(a.id) ?? []), b]);
        overlaps.set(b.id, [...(overlaps.get(b.id) ?? []), a]);
      }
    }
  }
  return overlaps;
}

export function credits(courses: Course[]) {
  return courses.reduce((total, course) => total + course.credits, 0);
}

// 2026年度 学生生活案内 pp.72–73。上限に含まない科目は修了要件の集計には含める。
export function isRegistrationExempt(course: Course) {
  return /^(フロンティア科学特別講究[ⅠⅡ]|工学専攻特別講義（.+）[AB]?|グローバルプレゼンテーション|研究インターンシップ|工学特別実習[ⅠⅡⅢⅣ])$/.test(course.title);
}

export function registrationLoad(courses: Course[]) {
  const counted = courses.filter(course => !isRegistrationExempt(course));
  return quarters.map(q => counted.reduce((sum, course) =>
    sum + (course.active.includes(q) ? course.credits / course.active.length : 0), 0));
}

export function courseCsv(courses: Course[], mathCodes: string[] = []) {
  const rows = [
    ["時間割番号", "講義名", "担当教員", "科目区分", "開講日時", "単位", "シラバス"],
    ...courses.map(c => [c.code, c.title, c.teacher, mathCodes.includes(c.code) ? "専門教育科目（数理情報に振替）" : c.category, c.schedule, c.credits, c.link]),
  ];
  return "\uFEFF" + rows.map(row => row.map(value =>
    `"${String(value).replaceAll('"', '""')}"`
  ).join(",")).join("\r\n");
}
