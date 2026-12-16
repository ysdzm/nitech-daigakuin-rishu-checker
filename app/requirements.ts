// 2026年度「大学院 学生生活案内」別表2・別表4（冊子 pp.40–60）と
// 「博士前期課程の履修について」（pp.63–69）。番号は2026年度の時間割番号。
const departments: Record<string, { name: string; programs: string[] }> = {
  1: { name: "生命・応用化学系", programs: ["生命・物質化学", "ソフトマテリアル", "環境セラミックス"] },
  2: { name: "物理工学系", programs: ["材料機能", "応用物理"] },
  3: { name: "電気・機械工学系", programs: ["電気電子", "機械工学"] },
  4: { name: "情報工学系", programs: ["ネットワーク", "知能情報", "メディア情報", "情報数理"] },
  5: { name: "社会工学系", programs: ["建築・デザイン", "環境都市", "経営システム"] },
};

export const programs = [
  ...Object.values(departments).flatMap((department) => department.programs),
  "創造工学", "社会人イノベーション", "カーボンニュートラル", "医学工学", "未来通信",
];

export function courseGroup(code: string): string {
  if (!/^\d{4}$/.test(code)) return "未分類";
  if (code.startsWith("01")) return "一般共通";
  if (code.startsWith("02")) {
    return code >= "0212" && code <= "0223" ? "倫理科目" : "産業・経営リテラシー";
  }
  switch (code[0]) {
    case "6": return "複合分野・先端科目";
    case "7": return "工学デザイン科目";
    case "8": return "数理情報科目";
    case "9": return "実践演習科目";
    default: return departments[code[0]]?.name ?? "未分類";
  }
}

// 別表2 pp.45–51 の備考欄で「数理情報科目」と指定された専門工学分野科目。
const mathSubstitutes = new Set([
  "2011", "3001", "3005", "3109", "3112", "3015",
  "4001", "4101", "4102", "4201", "4202", "4301", "4103", "4203", "4302", "4303",
  "4004", "4005", "4204", "4304", "4205", "4305", "4007", "4106", "4216", "4121",
  "4307", "4009", "4108", "4207", "4020", "4010", "4109", "4011", "4110", "4209",
  "4111", "4210", "4308", "4022", "4120", "4220", "4112", "4113", "4317", "4115",
  "4116", "4117", "4309", "4119", "4312", "4318",
  "5016", "5018", "5407", "5019", "5118",
]);

export function isMathSubstitute(code: string): boolean {
  return mathSubstitutes.has(code);
}

export function isMathCourse(code: string): boolean {
  return courseGroup(code) === "数理情報科目" || isMathSubstitute(code);
}

type Course = { code: string; title: string; credits: number; category: string };
type Requirement = { label: string; value: number; target: number; unit?: string };
export type RequirementReport = ReturnType<typeof checkRequirements>;

function sum(courses: readonly Course[]): number {
  return courses.reduce((total, course) => total + course.credits, 0);
}

// 別表4 注3。各配列は順に指定科目区分A・B・Cを表す。
const medical = [
  ["4106", "4108", "6001", "6101"],
  ["3110", "3214", "3306", "3211", "4104"],
  ["3015", "3115", "5010", "5107"],
];
const communications = [
  ["3016", "3008", "3104", "3203", "3105", "3201"],
  ["4101", "4303", "4019"],
];

function checkDesignated(courses: Course[], program: string, items: Requirement[], notes: string[]) {
  const groups = program === "医学工学" ? medical : communications;
  const target = program === "医学工学" ? 3 : 4;
  const group = (c: Course) => groups.findIndex((codes) => codes.includes(c.code));
  const designated = courses.filter((c) => group(c) !== -1);
  const credits = sum(designated);
  const covered = new Set(designated.map(group)).size;
  items.push(
    { label: "指定科目の単位数", value: credits, target },
    { label: "指定科目の区分数", value: covered, target: 2, unit: "区分" },
  );
  if (credits < target || covered < 2) {
    const codes = groups.map((list, i) => `${"ABC"[i]}（${list.join("・")}）`).join("、");
    notes.push(`指定科目は2区分以上から選びます。該当する時間割番号は${codes}です（学生生活案内 p.68）。`);
  }
}

export function checkRequirements(courses: readonly Course[], program: string, mathCodes: readonly string[] = []) {
  const notes: string[] = [];
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  const excluded: string[] = [];
  let ethics: Course | undefined;
  let ethicsCount = 0;
  const unique = courses.filter((course) => {
    const { code, title, credits } = course;
    const group = courseGroup(code);
    const category = code.startsWith("0") ? "共通科目" : "専門教育科目";
    if (!Number.isFinite(credits) || credits <= 0 || group === "未分類" || category !== course.category) {
      notes.push(`「${title}」の単位数または区分を確認できないため集計から除きました。`);
      return false;
    }
    // 別表2 p.49 建築系の4科目は履修登録できるが、修了単位には含めない。
    if (code >= "5401" && code <= "5404") {
      excluded.push(title);
      return false;
    }
    const isEthics = group === "倫理科目";
    if (isEthics) ethicsCount++;
    const key = title.normalize("NFKC").trim();
    if (seen.has(key)) {
      duplicates.add(title);
      return false;
    }
    seen.add(key);
    if (isEthics) {
      if (ethics) return false;
      ethics = course;
    }
    return true;
  });
  if (excluded.length) notes.push(`${excluded.join("、")}は修了単位に含まれません（別表2 p.49）。`);
  if (duplicates.size) {
    const examples = [...duplicates].slice(0, 3).join("、");
    const rest = duplicates.size > 3 ? ` ほか${duplicates.size - 3}科目` : "";
    notes.push(`同名科目は1回のみ集計しました（${examples}${rest}）。`);
  }
  if (ethicsCount > 1) {
    notes.push(`倫理科目は1科目のみ、同一年度に登録できるのは1回です。「${ethics?.title}」のみ集計しました。`);
  }

  // 別表2 p.53 工学セミナーと学術セミナーの同時履修は不可。
  // 両方が選択された場合、単位数の多い系列だけをすべての集計に用いる。
  const engineeringSeminar = sum(unique.filter((c) => c.title.startsWith("工学セミナー")));
  const academicSeminar = sum(unique.filter((c) => c.title.startsWith("学術セミナー")));
  let counted = unique;
  if (engineeringSeminar && academicSeminar) {
    const omit = engineeringSeminar >= academicSeminar ? "学術セミナー" : "工学セミナー";
    counted = unique.filter((c) => !c.title.startsWith(omit));
    notes.push(`工学セミナーと学術セミナーは同時履修できません。${omit}を修了単位の集計から外しました。`);
  }
  // 別表2 pp.52–53。学年は入力しないため、2年次の計画にも使えるよう単位は仮集計する。
  const working = program === "社会人イノベーション";
  if (!working) {
    const restricted = unique.filter(c =>
      /^(工学デザインワークショップ|工学セミナー|学術セミナー)[ⅢⅣ]$/.test(c.title)
    );
    if (restricted.length) {
      const titles = restricted.map(c => c.title).join("、");
      notes.push(`「${titles}」を1年次に履修できるのは社会人イノベーションプログラムのみです。学年による除外は行っていません（別表2 pp.52–53）。`);
    }
  }

  // 大学院の履修案内「数理情報科目について」。登録時に選択した区分だけに算入する。
  const assignedMath = new Set(mathCodes.filter(isMathSubstitute));
  const groupOf = (c: Course) => assignedMath.has(c.code) ? "数理情報科目" : courseGroup(c.code);
  const byGroup = (name: string) => sum(counted.filter((c) => groupOf(c) === name));
  const byCode = (...codes: string[]) => sum(counted.filter((c) => codes.includes(c.code)));
  const byTitle = (prefix: string) => sum(counted.filter((c) => c.title.startsWith(prefix)));
  const creative = program === "創造工学";
  const own = Object.values(departments).find((d) => d.programs.includes(program));
  const engineeringCourses = counted.filter((c) => /^[1-6]/.test(c.code) && !assignedMath.has(c.code));
  const engineering = sum(engineeringCourses);
  const items: Requirement[] = [
    { label: "合計", value: sum(counted), target: creative ? 34 : 30 },
    { label: "共通科目", value: sum(counted.filter((c) => c.category === "共通科目")), target: 4 },
    { label: "専門教育科目", value: sum(counted.filter((c) => c.category === "専門教育科目")), target: creative ? 28 : 24 },
    { label: "一般共通", value: byGroup("一般共通"), target: 2 },
    { label: "工学研究者基盤（必修）", value: byCode("0100"), target: 1 },
    { label: "産業・経営リテラシー", value: byGroup("産業・経営リテラシー") + (ethics?.credits ?? 0), target: 2 },
    { label: "倫理科目", value: ethics?.credits ?? 0, target: 1 },
  ];

  if (own) {
    const inside = byGroup(own.name);
    let outside = engineering - inside;
    if (program === "情報数理" && byCode("6611", "6612") > 1) {
      outside--;
      notes.push("工学専攻特別講義（情報数理）A・Bのうち、他系等の要件に使えるのは1単位です（別表4 注2）。");
    }
    items.push(
      { label: `専門工学（${own.name}）`, value: inside, target: 8 },
      { label: "専門工学（他系・複合・先端）", value: outside, target: 2 },
    );
  } else {
    items.push({ label: "専門工学分野科目", value: engineering, target: creative || working ? 8 : 10 });
    if (creative || working) {
      items.push(
        { label: "工学デザイン科目", value: byGroup("工学デザイン科目"), target: creative ? 8 : 6 },
        { label: "工学デザインワークショップ", value: byTitle("工学デザインワークショップ"), target: 4 },
      );
      if (creative) {
        items.push(
          { label: "フロンティア科学特別講究", value: byTitle("フロンティア科学特別講究"), target: 1 },
          { label: "研究インターンシップ", value: byTitle("研究インターンシップ"), target: 4 },
        );
      } else {
        items.push({ label: "技術プレゼンテーション", value: byTitle("技術プレゼンテーション"), target: 2 });
      }
    } else if (program === "カーボンニュートラル") {
      items.push({ label: "カーボンニュートラル特論Ⅰ～Ⅲ", value: byCode("6102", "6202", "6301"), target: 3 });
    } else if (program === "医学工学" || program === "未来通信") {
      items.push(program === "医学工学"
        ? { label: "医学工学デザイン特論", value: byCode("6401"), target: 2 }
        : { label: "未来通信特論", value: byCode("6003"), target: 1 });
      checkDesignated(engineeringCourses, program, items, notes);
    } else {
      notes.push("プログラムを選ぶと、所属に応じた要件を確認できます。");
    }
  }

  items.push(
    { label: "数理情報科目（代替含む）", value: byGroup("数理情報科目"), target: 1 },
    { label: "実践演習科目", value: byGroup("実践演習科目"), target: creative ? 10 : 8 },
    { label: "工学または学術セミナー", value: Math.max(engineeringSeminar, academicSeminar), target: 4 },
  );
  return { items, notes };
}
