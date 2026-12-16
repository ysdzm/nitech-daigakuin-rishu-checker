import Papa from "papaparse";
import type { Course } from "./courses";

export function decodeCsv(bytes: ArrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("shift_jis", { fatal: true }).decode(bytes);
  }
}

export type ImportRow = {
  title: string;
  candidates: Course[];
  id: string;
  math: boolean;
};

export function matchCsv(text: string, courses: Course[], year: number, selected: Course[]) {
  const { data, errors } = Papa.parse<string[]>(text.trim(), {
    delimitersToGuess: [",", "\t"], skipEmptyLines: "greedy",
  });
  if (errors.length) throw new Error("CSVの区切り文字や引用符を確認してください。");
  const header = data.shift()?.map(s => s.trim()) ?? [];
  const grade = header.includes("合否");
  const required = grade ? ["科目", "合否"] : ["時間割番号", "講義名"];
  if (!required.every(key => header.includes(key)) || new Set(header).size !== header.length) {
    throw new Error("見出し行に「科目」「合否」または「時間割番号」「講義名」が必要です。");
  }
  if (!data.length || data.length > 3000) throw new Error("1〜3000件のCSVを選んでください。");
  const normalize = (s: string) => s.normalize("NFKC").replace(/\s/g, "").toLowerCase();
  const byTitle = new Map<string, Course[]>();
  for (const c of courses) {
    const key = normalize(c.title);
    if (!byTitle.has(key)) byTitle.set(key, []);
    byTitle.get(key)!.push(c);
  }
  const rows: ImportRow[] = [];
  let excluded = 0, otherYear = 0;
  for (const row of data) {
    if (row.length !== header.length) throw new Error("見出しと列数が異なる行があります。");
    const get = (key: string) => row[header.indexOf(key)]?.trim() ?? "";
    if (grade && !["合", "合格"].includes(get("合否"))) { excluded++; continue; }
    const y = get("修得年度") || get("開講年度");
    if (y && normalize(y).replace(/年度$/, "") !== String(year)) { otherYear++; continue; }
    const title = get(grade ? "科目" : "講義名");
    const term = get("修得学期");
    const code = normalize(get("時間割番号"));
    const candidates = (byTitle.get(normalize(title)) ?? []).filter(c =>
      (grade && !code || c.code === code.padStart(4, "0")) &&
      (!get("シラバス") || c.link === get("シラバス")) &&
      (!term || term === c.term || (term === "前期" && c.active[0] <= 2) ||
        (term === "後期" && c.active[0] >= 3))
    );
    const existing = candidates.find(c => selected.some(s => s.id === c.id));
    rows.push({
      title: title || "科目名なし", candidates,
      id: existing?.id ?? (candidates.length === 1 ? candidates[0].id : ""),
      math: !grade && get("科目区分") === "専門教育科目（数理情報に振替）",
    });
  }
  return { rows, excluded, otherYear };
}
