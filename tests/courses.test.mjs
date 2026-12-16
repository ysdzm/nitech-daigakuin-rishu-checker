import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  conflicts, courseCsv, coursesBySlot, credits, days, defaultFilters, filterCourses, meetsAt,
  overlapsWith, parseCourse, periods, quarters, registrationLoad,
} from "../app/courses.ts";

function catalog(year) {
  const url = new URL(`../public/courses-${year}.json`, import.meta.url);
  return JSON.parse(readFileSync(url, "utf8")).map(parseCourse);
}

const current = catalog(2026);
const byCode = new Map(current.map(course => [course.code, course]));

function courses(...codes) {
  return codes.map(code => {
    assert.ok(byCode.has(code), `不明な時間割番号 ${code}`);
    return byCode.get(code);
  });
}

function search(list, filters, selected = new Set(), sort = { key: "code", descending: false }) {
  return filterCourses(list, { ...defaultFilters, ...filters }, selected, sort).map(c => c.code);
}

for (const [year, count, syllabus, quarter] of [
  [2024, 652, "79952", 2], [2025, 645, "83966", 2], [2026, 640, "87945", 1],
]) {
  test(`${year}年度の全科目の開講時期・授業枠と年度別のシラバスを確認できる`, () => {
    const list = catalog(year);
    assert.equal(list.length, count);
    assert.equal(new Set(list.map(c => c.id)).size, count);
    assert.equal(new Set(list.map(c => c.code)).size, count);
    for (const c of list) {
      assert.ok(c.active.length, c.schedule);
      assert.equal(c.slots.length, c.schedule.split("曜").length - 1, c.schedule);
      if (!c.slots.length) assert.ok(["全遠隔", "集中"].includes(c.format), c.schedule);
    }
    const foundation = list.find(c => c.code === "0100");
    assert.equal(foundation.link, `https://syllabus.ict.nitech.ac.jp/view.php?id=${syllabus}`);
    assert.equal(foundation.format, "全遠隔");
    assert.deepEqual(list.find(c => c.code === "5106").active, [quarter]);
    if (year === 2024) {
      const intensive = list.find(c => c.code === "6612");
      assert.equal(intensive.term, "通年");
      assert.deepEqual(intensive.active, [1, 2, 3, 4]);
    }
  });
}

test("全年度の時間割で、該当するクォーターの各授業枠と全遠隔・集中にだけ候補を表示する", () => {
  const keys = periods.flatMap(p => days.map(d => d + p)).concat("全遠隔", "集中");
  for (const year of [2024, 2025, 2026]) {
    const list = catalog(year);
    for (const q of quarters) {
      const slots = coursesBySlot(list, q);
      assert.deepEqual([...slots.keys()], keys);
      for (const course of list) {
        const expected = new Set();
        if (course.active.includes(q)) {
          if (course.format) expected.add(course.format);
          for (const { day, start, end } of course.slots) {
            for (let p = start; p <= end; p += 2) expected.add(day + p);
          }
        }
        const actual = keys.filter(key => slots.get(key).includes(course));
        assert.deepEqual(new Set(actual), expected, `${year}年度 ${q}Q ${course.code} ${course.schedule}`);
      }
    }
  }
});

test("複数曜日・連続時限をまたいでも、空き枠の候補は講義一覧の絞り込みと一致する", () => {
  const [workshop, structure, evening] = courses("7501", "5103", "5205");
  assert.equal(meetsAt(workshop, "月", 1), true);
  assert.equal(meetsAt(workshop, "金", 9), true);
  assert.equal(meetsAt(workshop, "金", 1), false);
  assert.equal(meetsAt(structure, "火", 1), true);
  assert.equal(meetsAt(evening, "月", 13), true);
  for (const term of ["3", "4"]) {
    const slots = coursesBySlot(current, Number(term));
    for (const [day, period] of [["月", "1"], ["金", "9"], ["月", "13"], ["全遠隔", ""], ["集中", ""]]) {
      assert.deepEqual(slots.get(day + period).map(c => c.code), search(current, { term, day, period }));
    }
  }
});

test("候補の重複予告は別クォーター・別曜日の重複も検出し、同じ講義や全遠隔・集中は含めない", () => {
  const [workshop, fourth, first, semester, second, remote, intensive] =
    courses("7501", "1304", "0101", "7404", "0102", "0100", "5401");
  // 3Q金曜9–10限で見つけた半期科目が、4Q月曜1–2限で重なる。
  assert.ok(coursesBySlot(current, 3).get("金9").includes(workshop));
  assert.ok(overlapsWith(workshop, fourth));
  assert.ok(overlapsWith(fourth, workshop));
  assert.ok(overlapsWith(semester, first));
  assert.ok(overlapsWith(semester, second));
  assert.equal(overlapsWith(first, second), false);
  assert.equal(overlapsWith(first, { ...first }), false);
  assert.equal(overlapsWith(first, remote), false);
  assert.equal(overlapsWith(first, intensive), false);
});

test("全半角や英字の大小を区別せず、講義名・教員名・時間割番号の複数語を検索できる", () => {
  assert.deepEqual(search(current, { query: "  数理科学通論a　平澤美可三  ０１０１ " }), ["0101"]);
  const selected = new Set(courses("0101", "0102", "5106").map(c => c.id));
  const filters = { selectedOnly: true, category: "共通科目", term: "1" };
  assert.deepEqual(search(current, filters, selected), ["0101"]);
  assert.deepEqual(search(current, filters), []);
});

test("曜日と時限は同じ授業枠で照合し、半期科目は両方のクォーターで見つかる", () => {
  const list = courses("7501", "5106", "5205", "0100", "5401");
  for (const term of ["3", "4"]) {
    assert.deepEqual(search(list, { term, day: "金", period: "9" }), ["7501"]);
    assert.deepEqual(search(list, { term, day: "月", period: "9" }), []);
  }
  assert.deepEqual(search(list, { period: "3" }), ["5106"]);
  assert.deepEqual(search(list, { period: "13" }), ["5205"]);
  assert.deepEqual(search(list, { day: "全遠隔" }), ["0100"]);
  assert.deepEqual(search(list, { day: "集中", term: "2" }), ["5401"]);
  assert.deepEqual(search(list, { day: "集中", period: "1" }), []);
});

test("曜日・時限順と単位降順の並べ替えで元の配列を変更せず、同順位は時間割番号順にする", () => {
  const codes = ["5401", "0100", "5205", "1001", "0101", "1009"];
  const list = courses(...codes);
  assert.deepEqual(search(list, {}, undefined, { key: "day", descending: false }),
    ["1009", "1001", "5205", "0101", "0100", "5401"]);
  assert.deepEqual(search(list, {}, undefined, { key: "credits", descending: true }),
    ["5401", "5205", "0100", "0101", "1001", "1009"]);
  assert.deepEqual(list.map(c => c.code), codes);
});

test("半期科目と各クォーターの部分的な重複を双方向に返す", () => {
  const [semester, first, second] = courses("7404", "0101", "0102");
  const result = conflicts([semester, first, second]);
  assert.deepEqual(result.get(semester.id), [first, second]);
  assert.deepEqual(result.get(first.id), [semester]);
  assert.deepEqual(result.get(second.id), [semester]);
});

test("複数曜日で重なっても1回だけ警告し、隣接時限・別学期・全遠隔・集中は除外する", () => {
  const [workshop, other] = courses("7501", "1304");
  const both = parseCourse({ ...other, schedule: "第4クォーター 月曜1-2限 金曜9-10限" });
  assert.deepEqual(conflicts([workshop, both]).get(workshop.id), [both]);
  const friday = parseCourse({ ...other, schedule: "第3クォーター 金曜9-10限" });
  assert.deepEqual(conflicts([workshop, friday]).get(workshop.id), [friday]);
  assert.equal(conflicts(courses("5106", "1001", "5111", "0100", "0107", "5401", "5402")).size, 0);
});

test("CAP対象外科目は登録単位のみから除外し、名称が似た対象科目は算入する", () => {
  const excluded = courses("6444", "6502", "6601", "6611", "6612", "9448", "9493",
    "9463", "9477", "9701", "9828");
  assert.equal(credits(excluded), 15);
  assert.deepEqual(registrationLoad(excluded), [0, 0, 0, 0]);
  assert.deepEqual(registrationLoad(courses("5401", "2012")), [3, 2, 0, 0]);
});

test("半期科目を均等に配分し、0.5単位を丸めず複数曜日でも二重計上しない", () => {
  const list = courses("0100", "7404", "5506", "7501");
  assert.equal(credits(list), 6);
  assert.deepEqual(registrationLoad(list), [2, 1, 1.5, 1.5]);
});

test("CSVはBOM・CRLF・先頭ゼロを保持し、カンマと二重引用符をエスケープする", () => {
  const [first] = courses("0100");
  const csv = courseCsv([{ ...first, title: '演習 "A"', teacher: "甲,乙" }]);
  assert.equal(csv, '\uFEFF"時間割番号","講義名","担当教員","科目区分","開講日時","単位","シラバス"\r\n' +
    '"0100","演習 ""A""","甲,乙","共通科目","第1クォーター 全遠隔 (15-16限)","1",' +
    '"https://syllabus.ict.nitech.ac.jp/view.php?id=87945"');
});
