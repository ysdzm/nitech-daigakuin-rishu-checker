import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { credits, type Course } from "./courses";
import { decodeCsv, matchCsv } from "./importCsv";

type Props = {
  year: number;
  courses: Course[];
  selected: Course[];
  add: (ids: string[], mathCodes: string[]) => void;
};

export function CsvImport({ year, courses, selected, add }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<ReturnType<typeof matchCsv>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function read(file: File) {
    setPreview(undefined);
    setError("");
    setBusy(true);
    try {
      if (file.size > 2_000_000) throw new Error("2MB以下のファイルを選んでください。");
      const text = decodeCsv(await file.arrayBuffer());
      setPreview(matchCsv(text, courses, year, selected));
    } catch (e) {
      setError(e instanceof Error && !(e instanceof TypeError) ? e.message : "ファイルを読み込めませんでした。");
    } finally {
      setBusy(false);
    }
  }
  const existing = new Set(selected.map(c => c.id));
  const ids = new Set(preview?.rows.map(row => row.id));
  const added = courses.filter(c => ids.has(c.id) && !existing.has(c.id));
  function apply() {
    const math = new Set(preview?.rows.filter(r => r.math).map(r => r.id));
    add(added.map(c => c.id), added.filter(c => math.has(c.id)).map(c => c.code));
    dialog.current?.close();
  }
  return <>
    <button className="outline download" onClick={() => dialog.current?.showModal()}>
      <Upload size={16} />CSVを読み込む
    </button>
    <dialog className="modal csv-import" ref={dialog} aria-labelledby="import-title"
      onClose={() => { setPreview(undefined); setError(""); }}>
      <h2 id="import-title">{year}年度に講義を追加</h2>
      <p>成績表（科目・合否）または履修計画のCSVを選択してください。成績表は「合」「合格」のみ取り込みます。ファイルはブラウザー内で処理します。</p>
      <input type="file" accept=".csv,.tsv,text/csv" aria-label="CSVファイル" disabled={busy}
        onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void read(file);
        }} />
      {error && <p role="alert">{error}</p>}
      {preview && <>
        <p>合格以外 {preview.excluded}件 ／ 年度違い {preview.otherYear}件 ／ 一致なし {preview.rows.filter(r => !r.candidates.length).length}件</p>
        <div className="csv-rows">
          {preview.rows.map(({ title, candidates, id }, index) =>
            <div key={index}>
              <strong>{title}</strong>
              {candidates.length ? <select aria-label={title} value={id} onChange={e => {
                const rows = [...preview.rows];
                rows[index] = { ...rows[index], id: e.target.value };
                setPreview({ ...preview, rows });
              }}>
                <option value="">{candidates.length > 1 ? "候補を選択（未選択はスキップ）" : "追加しない"}</option>
                {candidates.map(c => <option key={c.id} value={c.id}>
                  {existing.has(c.id) ? "選択済み " : ""}{c.code} {c.schedule} {c.teacher}
                </option>)}
              </select> : <span>一致なし</span>}
            </div>)}
        </div>
        <p role="status">追加予定 <b>{added.length}科目・{credits(added)}単位</b>（選択済み・重複を除く）</p>
      </>}
      <form method="dialog">
        <button className="outline">キャンセル</button>
        <button className="primary" type="button" disabled={!added.length} onClick={apply}>追加する</button>
      </form>
    </dialog>
  </>;
}
