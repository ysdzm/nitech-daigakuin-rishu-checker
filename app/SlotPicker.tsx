import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRightLeft, Check, ExternalLink, Minus, Plus, Search, X } from "lucide-react";
import { type Course, normalize, overlapsWith } from "./courses";
import { courseGroup, isMathSubstitute } from "./requirements";

export type PickerActions = {
  selected: Course[];
  current: boolean;
  mathCodes: string[];
  changeCourses: (add: string[], remove: string[], math?: { code: string; enabled: boolean }) => void;
};

type PickerProps = PickerActions & {
  title: string;
  time?: string;
  options: Course[];
  close: () => void;
};

function schedule(c: Course) {
  return c.schedule.replace(/第(\d)クォーター/, "$1Q");
}

export function SlotPicker({ title, time, options, selected, current, mathCodes, changeCourses, close }: PickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [swap, setSwap] = useState<{ add: Course; remove: Course[]; math: boolean } | null>(null);
  const chosen = new Set(selected.map(c => c.id));
  const keywords = query.trim().split(/\s+/).map(normalize);
  const visible = options.filter(c =>
    (!selectedOnly || chosen.has(c.id)) && keywords.every(word => c.searchText.includes(word))
  );
  if (time) visible.sort((a, b) => Number(chosen.has(b.id)) - Number(chosen.has(a.id)));

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function add(c: Course, math: boolean, replace: Course[] = []) {
    changeCourses([c.id], replace.map(other => other.id), { code: c.code, enabled: math });
    if (time) dialog.current?.close();
  }

  return (
    <dialog className="modal picker" ref={dialog} aria-labelledby="picker-title" onClose={close}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div className="picker-shell">
        <div className="picker-header">
          <div className="row-between">
            <h2 id="picker-title">{swap ? "講義を入れ替えますか？" : title}
              {!swap && time && <small>{time}</small>}
            </h2>
            <button className="icon" aria-label="閉じる" onClick={() => dialog.current?.close()}><X size={21} /></button>
          </div>
          {!swap && <div className="row-between">
            <p>{visible.length}件の候補{!time && "・複数選択可"}</p>
            {!time && <label className="switch">
              <input type="checkbox" role="switch" checked={selectedOnly}
                onChange={e => setSelectedOnly(e.target.checked)} />
              選択中のみ
            </label>}
          </div>}
          {!time && <div className="search">
            <Search size={17} />
            <input aria-label="候補を絞り込む" placeholder="講義名・担当教員・時間割番号で検索"
              value={query} onChange={e => setQuery(e.target.value)} />
            {query && <button className="icon" aria-label="検索をクリア" onClick={() => setQuery("")}><X size={16} /></button>}
          </div>}
        </div>
        {swap ? (
          <div className="swap">
            <p>時間が重なる次の講義を、他の曜日やクォーターの分も含めて外します。</p>
            {swap.remove.map(c => <div className="old-course" key={c.id}>
              <strong>{c.title}</strong><small>{c.code} · {schedule(c)} · {c.credits}単位</small>
            </div>)}
            <ArrowDown size={18} />
            <div className="new-course">
              <strong>{swap.add.title}</strong><small>{swap.add.code} · {schedule(swap.add)} · {swap.add.credits}単位{swap.math && " · 数理情報科目"}</small>
            </div>
            <div className="swap-buttons">
              <button className="outline" onClick={() => setSwap(null)}>戻る</button>
              <button className="primary" onClick={() => add(swap.add, swap.math, swap.remove)}>入れ替える</button>
            </div>
          </div>
        ) : (
          <ul className="options">
            {visible.map(c => {
              const active = chosen.has(c.id);
              const clashes = active || !time ? [] : selected.filter(other => overlapsWith(c, other));
              const elsewhere = clashes.filter(other => !options.includes(other));
              const canChooseMath = current && isMathSubstitute(c.code);
              const math = active && canChooseMath && mathCodes.includes(c.code);
              const ActionIcon = clashes.length ? ArrowRightLeft : Plus;
              const action = clashes.length ? "入れ替え" : "追加";
              function choose(asMath: boolean) {
                if (clashes.length) setSwap({ add: c, remove: clashes, math: asMath });
                else add(c, asMath);
              }
              return (
                <li key={c.id} className={active ? "picked" : ""}>
                  <div className="option-info">
                    <a href={c.link} target="_blank" rel="noreferrer" title="シラバスを開く">
                      {c.title}<ExternalLink size={13} />
                    </a>
                    <span className="caption">{c.code} · {c.teacher.replaceAll("　", " ")} · {c.credits}単位</span>
                    <div className="option-meta">
                      <span className={c.category === "共通科目" ? "tag common" : "tag special"}>
                        {math ? "数理情報科目" : current ? courseGroup(c.code) : c.category}
                      </span>
                      <span>{schedule(c)}</span>
                    </div>
                    {active && canChooseMath && (
                      <label className="option-math">
                        <input type="checkbox" checked={math} onChange={e =>
                          changeCourses([], [], { code: c.code, enabled: e.target.checked })} />
                        数理情報として登録
                      </label>
                    )}
                    {elsewhere.length > 0 && <span className="conflict">
                      別のコマで{elsewhere.map(other => `「${other.title}」`).join("、")}と重複
                    </span>}
                  </div>
                  {active ? (
                    <div className="picked-action">
                      <span><Check size={13} />選択中</span>
                      <button className="icon-action" onClick={() => {
                        changeCourses([], [c.id]);
                        if (time) dialog.current?.close();
                      }}><Minus size={14} />外す</button>
                    </div>
                  ) : (
                    <div className="add-actions">
                      <button className="icon-action" onClick={() => choose(false)}>
                        <ActionIcon size={15} />{canChooseMath ? "通常" + action : action}
                      </button>
                      {canChooseMath && <button className="icon-action as-math" onClick={() => choose(true)}>
                        <ActionIcon size={15} />数理情報として{action}
                      </button>}
                    </div>
                  )}
                </li>
              );
            })}
            {!visible.length && <li className="empty">該当する講義はありません</li>}
          </ul>
        )}
      </div>
    </dialog>
  );
}
