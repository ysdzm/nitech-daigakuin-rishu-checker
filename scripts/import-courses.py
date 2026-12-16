"""名古屋工業大学の公開シラバスから博士前期課程の時間割を更新する。

公開システム https://syllabus.ict.nitech.ac.jp/ の「シラバス検索」を使用。
個々の講義ページにはアクセスせず、20件ずつの検索結果を取得する。
"""

import argparse
import json
import re
import time
import unicodedata
from html import unescape
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SEARCH_URL = "https://syllabus.ict.nitech.ac.jp/search2.php"
PAGE_SIZE = 20
# 検索フォームの「区分」と、講義詳細の「科目区分」の対応
CATEGORIES = {
    "工学研究科博士前期課程 共通科目": "共通科目",
    "工学研究科博士前期課程 工学専攻": "専門教育科目",
}


def search(year, group, page):
    form = urlencode({
        "sea_nendo": str(year)[-2:],
        "sea_category": group,
        "searchsubmit": "searchsubmit",
        "page": page,
    })
    request = Request(SEARCH_URL, data=form.encode("ascii"), headers={
        "Content-Type": "application/x-www-form-urlencoded; charset=utf-8",
    })
    with urlopen(request, timeout=30) as response:
        return response.read().decode("utf-8")


def cell_text(cell):
    return unescape(re.sub(r"<[^>]+>", " ", cell)).strip()


def parse_page(html, year, group):
    count = re.search(r"<h2>(\d+)\s*科目</h2>", html)
    if not count:
        raise ValueError("検索結果の件数を取得できませんでした")
    rows = []
    for row in re.findall(r"<tr>(.*?)</tr>", html[count.end():], re.S):
        cells = re.findall(r"<td\b[^>]*>(.*?)</td>", row, re.S)
        if not cells:
            continue
        if len(cells) != 8 or cell_text(cells[0]) != group:
            raise ValueError(f"想定外の検索結果です: {cell_text(row)}")
        code = re.fullmatch(rf"(\d{{4}})\s*\(\s*{year}4\1\s*\)", cell_text(cells[1]))
        syllabus = re.search(r"view\.php\?id=(\d+)", cells[3])
        title = cell_text(cells[2].split("<br>", 1)[0])
        credits = float(cell_text(cells[5]))
        schedule = unicodedata.normalize("NFKC", cell_text(cells[7]))
        teacher = cell_text(cells[6])
        if not all((code, syllabus, title, schedule, teacher)) or credits <= 0:
            raise ValueError(f"講義情報が不正です: {cell_text(row)}")
        rows.append({
            "id": syllabus[1],
            "code": code[1],
            "title": title,
            "credits": int(credits) if credits.is_integer() else credits,
            "category": CATEGORIES[group],
            "schedule": " ".join(schedule.split()),
            "teacher": teacher,
        })
    return int(count[1]), rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("year", type=int, nargs="?", default=2026, choices=range(2024, 2027))
    year = parser.parse_args().year
    output = Path(__file__).resolve().parents[1] / "public" / f"courses-{year}.json"
    courses = []
    for group in CATEGORIES:
        total = None
        page = 0
        while total is None or PAGE_SIZE * page < total:
            if courses:
                time.sleep(1.1)
            count, rows = parse_page(search(year, group, page), year, group)
            if total is None:
                total = count
            expected = min(PAGE_SIZE, total - PAGE_SIZE * page)
            if count != total or not rows or len(rows) != expected:
                raise ValueError(f"{group} {page + 1}ページ目の取得件数が不正です")
            courses.extend(rows)
            page += 1
            print(f"{group} {min(page * PAGE_SIZE, total)}/{total}", flush=True)

    for key in ("id", "code"):
        if len({course[key] for course in courses}) != len(courses):
            raise ValueError(f"{key} が重複しています")
    # 取得に失敗した場合に既存のデータを上書きしないよう、全件確認してから保存する。
    lines = [json.dumps(course, ensure_ascii=False, allow_nan=False) for course in courses]
    output.write_text("[\n  " + ",\n  ".join(lines) + "\n]\n", encoding="utf-8", newline="\n")
    print(f"{len(courses)} 科目を {output.name} に保存しました")


if __name__ == "__main__":
    main()
