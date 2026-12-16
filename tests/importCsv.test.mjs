import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { courseCsv, parseCourse } from "../app/courses.ts";
import { decodeCsv, matchCsv } from "../app/importCsv.ts";

function catalog(year) {
  return JSON.parse(readFileSync(new URL(`../public/courses-${year}.json`, import.meta.url))).map(parseCourse);
}
const courses = catalog(2024);

test("合格科目を年度・学期で絞り、同名の候補を残す", () => {
  const csv = "科目,合否,修得年度,修得学期\r\n技術者基盤,合,2024,前期\r\n技術と倫理,合格,2024,後期\r\n文化表象論,否,2024,前期\r\n知識表現特論,合,2025,前期\r\n未掲載,合,2024,前期";
  const { rows, excluded, otherYear } = matchCsv(csv, courses, 2024, []);
  assert.equal(excluded, 1);
  assert.equal(otherYear, 1);
  assert.deepEqual(rows.map(r => r.candidates.length), [1, 4, 0]);
  assert.deepEqual(rows.map(r => r.id), ["80788", "", ""]);
  const existing = rows[1].candidates[2];
  assert.equal(matchCsv(csv, courses, 2024, [existing]).rows[1].id, existing.id);
});

test("ダウンロードした計画を数理情報の振替指定とともに復元する", () => {
  const all = catalog(2026);
  const csv = courseCsv(all, ["4004"]);
  const { rows } = matchCsv(csv, all, 2026, []);
  assert.deepEqual(rows.map(r => r.id), all.map(c => c.id));
  assert.deepEqual(rows.filter(r => r.math).map(r => r.candidates[0].code), ["4004"]);
});

test("Shift_JISと引用符付きの科目名を扱い、不正な形式は拒否する", () => {
  assert.equal(decodeCsv(Uint8Array.of(0x89, 0xc8, 0x96, 0xda).buffer), "科目");
  const parse = csv => matchCsv(csv, courses, 2024, []);
  assert.equal(parse('科目,合否\n"医療ICT管理学特論",合').rows[0].id, "80724");
  assert.equal(parse('科目,合否\n"A,B",合').rows[0].title, "A,B");
  assert.throws(() => parse("科目,評語\n講義,優"));
  assert.throws(() => parse("科目,合否\n講義,合,余分"));
});
