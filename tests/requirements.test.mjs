import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkRequirements, courseGroup, isMathCourse, isMathSubstitute, programs } from "../app/requirements.ts";

const catalog = JSON.parse(readFileSync(new URL("../public/courses-2026.json", import.meta.url), "utf8"));
const byCode = new Map(catalog.map((course) => [course.code, course]));

function selected(...codes) {
  return codes.map((code) => {
    assert.ok(byCode.has(code), `時間割番号 ${code} が見つかりません`);
    return byCode.get(code);
  });
}

function plan(program, ...codes) {
  return checkRequirements(selected(...codes), program);
}

function item(result, label) {
  const match = result.items.find((row) => row.label === label);
  assert.ok(match, label);
  return match;
}

test("2026年度の19プログラムと科目区分、数理情報の代替指定", () => {
  assert.equal(new Set(programs).size, 19);
  for (const program of programs) {
    const result = plan(program);
    assert.deepEqual(result.items.slice(0, 3).map((row) => row.target),
      program === "創造工学" ? [34, 4, 28] : [30, 4, 24]);
    assert.ok(result.items.every((row) => row.value === 0));
  }
  assert.ok(catalog.every((c) => courseGroup(c.code) !== "未分類"));
  assert.equal(catalog.filter((c) => isMathCourse(c.code)).length, 57 + 4);
  assert.equal(catalog.filter((c) => isMathSubstitute(c.code)).length, 57);
  assert.equal(courseGroup("4106"), "情報工学系");
  assert.equal(courseGroup("6601"), "複合分野・先端科目");
  assert.equal(courseGroup("5407"), "社会工学系");
  assert.ok(isMathCourse("5407"));
  assert.ok(isMathCourse("8301"));
  assert.ok(!isMathSubstitute("8301"));
  assert.ok(!isMathCourse("4012")); // 代数特論Ⅰ
  assert.ok(isMathCourse("4112")); // 代数特論Ⅱ
});

test("同名の別開講を1科目として扱い、倫理科目は1科目だけをリテラシーに算入", () => {
  const result = plan("ネットワーク", "0100", "0107", "0108", "0220", "0212", "0213");
  assert.equal(item(result, "合計").value, 4);
  assert.equal(item(result, "一般共通").value, 2);
  assert.equal(item(result, "工学研究者基盤（必修）").value, 1);
  assert.equal(item(result, "産業・経営リテラシー").value, 2);
  assert.equal(item(result, "倫理科目").value, 2);
  assert.match(result.notes.join(" "), /文化表象論/);
  assert.match(result.notes.join(" "), /倫理科目/);
});

test("所属系8単位・他系等2単位を含む計30単位で全条件を満たす", () => {
  const result = plan("知能情報",
    "0100", "0101", "0212", "0201",
    "4001", "4004", "4005", "4007", "4008", "4009", "4010", "4011",
    "1001", "6609",
    "7401", "7501", "7403", "7001", "8001",
    "9401", "9501", "9417", "9517");
  assert.deepEqual(result.items.slice(0, 3).map((row) => row.value), [30, 4, 26]);
  assert.equal(item(result, "専門工学（情報工学系）").value, 8);
  assert.equal(item(result, "専門工学（他系・複合・先端）").value, 2);
  assert.ok(result.items.every(({ value, target }) => value >= target));
});

test("数理情報の代替は選択した科目だけを自系・他系から移し、総単位数を変えない", () => {
  const courses = selected("4001", "5407", "4012", "0100");
  const normal = checkRequirements(courses, "知能情報");
  assert.equal(item(normal, "専門工学（情報工学系）").value, 2);
  assert.equal(item(normal, "専門工学（他系・複合・先端）").value, 2);
  assert.equal(item(normal, "数理情報科目（代替含む）").value, 0);
  // 対象外の4012・0100、未選択の4106、重複指定した5407は余計に加算しない。
  const moved = checkRequirements(courses, "知能情報", ["4001", "5407", "5407", "4012", "0100", "4106"]);
  assert.equal(item(moved, "専門工学（情報工学系）").value, 1);
  assert.equal(item(moved, "専門工学（他系・複合・先端）").value, 0);
  assert.equal(item(moved, "数理情報科目（代替含む）").value, 3);
  assert.deepEqual(moved.items.slice(0, 3), normal.items.slice(0, 3));
});

test("全プログラムで数理情報に充当した科目を専門工学に重複加算しない", () => {
  for (const program of programs) {
    const result = checkRequirements(selected("4106", "8001"), program, ["4106"]);
    assert.ok(result.items.filter((i) => i.label.startsWith("専門工学")).every((i) => i.value === 0));
    assert.equal(item(result, "専門教育科目").value, 2);
    assert.equal(item(result, "数理情報科目（代替含む）").value, 2);
  }
});

test("情報数理の特別講義A・Bは他系要件のみ上限1単位", () => {
  for (const program of ["情報数理", "メディア情報"]) {
    const result = plan(program, "6611", "6612");
    assert.equal(item(result, "専門教育科目").value, 2);
    assert.equal(item(result, "専門工学（他系・複合・先端）").value, program === "情報数理" ? 1 : 2);
  }
});

test("修了単位に含まれない建築系4科目と単位不明の科目を除外", () => {
  const result = plan("建築・デザイン", "5401", "5402", "5403", "5404", "5405");
  assert.equal(item(result, "合計").value, 2);
  assert.equal(item(result, "専門工学（社会工学系）").value, 2);
  assert.match(result.notes.join(" "), /建築構造・施工実験演習/);
  const invalid = checkRequirements([{ ...byCode.get("5405"), credits: NaN }], "環境都市");
  assert.equal(item(invalid, "合計").value, 0);
  assert.match(invalid.notes.join(" "), /確認できない/);
});

test("創造工学は特別講究・ワークショップ・研究インターンシップを内数として確認", () => {
  const result = plan("創造工学", "6444", "6501", "7401", "7501", "9493", "9593", "9401", "9501", "9448");
  assert.equal(item(result, "フロンティア科学特別講究").value, 1);
  assert.equal(item(result, "工学デザインワークショップ").value, 4);
  assert.equal(item(result, "工学デザイン科目").target, 8);
  assert.equal(item(result, "実践演習科目").value, 10);
  assert.equal(item(result, "実践演習科目").target, 10);
  assert.equal(item(result, "研究インターンシップ").value, 4);
});

test("社会人イノベーションのデザイン6単位の内訳と異種セミナーの警告", () => {
  const result = plan("社会人イノベーション", "7401", "7501", "7405", "9401", "9491");
  assert.equal(item(result, "工学デザイン科目").value, 6);
  assert.equal(item(result, "工学デザインワークショップ").value, 4);
  assert.equal(item(result, "技術プレゼンテーション").value, 2);
  assert.equal(item(result, "工学または学術セミナー").value, 2);
  assert.equal(item(result, "実践演習科目").value, 2);
  assert.equal(item(result, "専門教育科目").value, 8);
  assert.equal(item(result, "合計").value, 8);
  assert.match(result.notes.join(" "), /同時履修/);
});

test("異種セミナーは単位数の多い系列だけを認め、Ⅲ・Ⅳの1年次制限を知らせる", () => {
  const result = plan("情報数理", "9401", "9491", "9492");
  assert.equal(item(result, "合計").value, 4);
  assert.equal(item(result, "実践演習科目").value, 4);
  assert.match(result.notes.join(" "), /工学セミナーを修了単位/);
  assert.match(result.notes.join(" "), /1年次/);
  assert.doesNotMatch(plan("社会人イノベーション", "9492").notes.join(" "), /1年次/);
});

test("工学デザインワークショップⅢ・Ⅳの全開講枠で1年次の制限を示し、Ⅰ・Ⅱや社会人イノベーションを除く", () => {
  for (const code of ["7403", "7404", "7504", "7505"]) {
    const result = plan("創造工学", code);
    assert.match(result.notes.join(" "), /工学デザインワークショップ[ⅢⅣ].*1年次/);
    assert.equal(item(result, "工学デザインワークショップ").value, 2);
    assert.doesNotMatch(plan("社会人イノベーション", code).notes.join(" "), /1年次/);
  }
  assert.doesNotMatch(plan("創造工学", "7401", "7501").notes.join(" "), /1年次/);
});

test("カーボンニュートラル特論の3単位を専門工学10単位に含める", () => {
  const result = plan("カーボンニュートラル", "6102", "6202", "6301");
  assert.equal(item(result, "カーボンニュートラル特論Ⅰ～Ⅲ").value, 3);
  assert.equal(item(result, "専門工学分野科目").value, 3);
  assert.equal(item(result, "専門工学分野科目").target, 10);
});

test("医学工学は指定科目が余っても自動で数理情報に割り当てない", () => {
  const oneGroup = plan("医学工学", "6401", "4106", "6001", "6101");
  assert.equal(item(oneGroup, "医学工学デザイン特論").value, 2);
  assert.equal(item(oneGroup, "指定科目の単位数").value, 3);
  assert.equal(item(oneGroup, "指定科目の区分数").value, 1);
  assert.equal(item(oneGroup, "数理情報科目（代替含む）").value, 0);
  assert.match(oneGroup.notes.join(" "), /B（3110・3214・3306・3211・4104）/);
  const courses = selected("4106", "6001", "3211");
  const spare = checkRequirements(courses, "医学工学");
  assert.equal(item(spare, "指定科目の単位数").value, 4);
  assert.equal(item(spare, "指定科目の区分数").value, 2);
  assert.equal(item(spare, "数理情報科目（代替含む）").value, 0);
  const moved = checkRequirements(courses, "医学工学", ["4106"]);
  assert.equal(item(moved, "指定科目の単位数").value, 3);
  assert.equal(item(moved, "数理情報科目（代替含む）").value, 1);
});

test("未来通信は指定区分AとBの両方が必要で、Bの唯一の科目を数理情報に兼用しない", () => {
  const codes = ["6003", "3016", "3008", "3104", "3203", "4101"];
  const result = plan("未来通信", ...codes);
  assert.equal(item(result, "未来通信特論").value, 1);
  assert.equal(item(result, "指定科目の区分数").value, 2);
  assert.equal(item(result, "指定科目の単位数").target, 4);
  assert.equal(item(result, "数理情報科目（代替含む）").value, 0);
  assert.equal(item(plan("未来通信", ...codes, "8001"), "数理情報科目（代替含む）").value, 1);
  const moved = checkRequirements(selected(...codes), "未来通信", ["4101"]);
  assert.equal(item(moved, "指定科目の区分数").value, 1);
  assert.equal(item(moved, "指定科目の単位数").value, 4);
  assert.equal(item(moved, "数理情報科目（代替含む）").value, 1);
});
