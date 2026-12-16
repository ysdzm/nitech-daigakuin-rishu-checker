import { useRef, useState } from "react";
import { ListFilter } from "lucide-react";

type Props = {
  groups: string[];
  fields: string[];
  apply: (fields: string[]) => void;
};

export function FieldFilter({ groups, fields, apply }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(fields);
  const label = fields.length === 0 ? "全分野" : fields.length === 1 ? fields[0] : `${fields.length}分野`;
  return <>
    <button className="link field-filter" aria-haspopup="dialog" title={fields.join("、") || "分野を絞り込む"}
      onClick={() => { setDraft(fields); dialog.current?.showModal(); }}>
      <ListFilter size={16} /><span>{label}</span>
    </button>
    <dialog className="modal fields" ref={dialog} aria-labelledby="fields-title">
      <h2 id="fields-title">講義の分野を絞り込む</h2>
      <p>時間割と講義検索に表示する分野を選んでください。選択済みの講義は残ります。</p>
      <div className="field-options">
        {groups.map(group => <label key={group}>
          <input type="checkbox" checked={draft.includes(group)}
            onChange={e => setDraft(e.target.checked ? [...draft, group] : draft.filter(g => g !== group))} />
          {group}
        </label>)}
      </div>
      <form method="dialog">
        <button className="link" type="button" onClick={() => setDraft([])}>絞り込み解除</button>
        <button className="outline">キャンセル</button>
        <button className="primary" onClick={() => apply(draft.length === groups.length ? [] : draft)}>
          {draft.length && draft.length < groups.length ? "適用" : "全分野を表示"}
        </button>
      </form>
    </dialog>
  </>;
}
