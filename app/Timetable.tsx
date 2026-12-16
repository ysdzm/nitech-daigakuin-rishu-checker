import { useState } from "react";
import { CalendarRange, CircleAlert, Clock3, Monitor, MousePointerClick, Plus } from "lucide-react";
import { type Course, coursesBySlot, days, periods, quarters } from "./courses";
import { SlotPicker, type PickerActions } from "./SlotPicker";

const times = [
  "8:50–10:20", "10:30–12:00", "13:00–14:30", "14:40–16:10",
  "16:20–17:50", "18:00–19:30", "19:40–21:10",
];
const flexible = [
  { format: "全遠隔", icon: Monitor },
  { format: "集中", icon: CalendarRange },
];

type TimetableProps = PickerActions & {
  courses: Course[];
  quarter: number;
  setQuarter: (q: number) => void;
  load: number[] | null;
};

export function Timetable({ courses, quarter, setQuarter, load, ...actions }: TimetableProps) {
  const [slot, setSlot] = useState<{ key: string; title: string; time?: string } | null>(null);
  const options = coursesBySlot(courses, quarter);
  const chosen = coursesBySlot(actions.selected, quarter);

  return (
    <section className="planner">
      <div className="section-title">
        <h1>時間割</h1>
        <span className="grid-hint"><MousePointerClick size={16} />マスを選ぶと講義の候補が開きます</span>
      </div>
      <div className="quarters" role="group" aria-label="表示するクォーター">
        {quarters.map(q => (
          <button key={q} aria-pressed={quarter === q} onClick={() => setQuarter(q)}>
            <strong>{q}Q</strong><span>{q <= 2 ? "前" : "後"}期{q % 2 ? "前" : "後"}半</span>
          </button>
        ))}
      </div>
      <div className="panel schedule-panel">
        <table className="timetable" aria-label={`${quarter}Qの時間割`}>
          <thead><tr>
            <th scope="col" aria-label="時限"><Clock3 size={17} /></th>
            {days.map(d => <th scope="col" key={d}>{d}<span>曜日</span></th>)}
          </tr></thead>
          <tbody>
            {periods.map((p, i) => (
              <tr key={p}>
                <th scope="row">{p}–{p + 1}限<small>{times[i]}</small></th>
                {days.map(day => {
                  const key = day + p;
                  const title = `${day}曜 ${p}–${p + 1}限`;
                  const count = options.get(key)!.length;
                  const placed = chosen.get(key)!;
                  const collision = placed.length > 1;
                  return (
                    <td key={day} className={collision ? "collision" : ""}>
                      {count ? (
                        <button className={placed.length ? "slot filled" : "slot available"}
                          aria-label={`${title}　${placed.map(c => c.title).join("、")}　候補${count}件`}
                          aria-haspopup="dialog" onClick={() => setSlot({ key, title, time: times[i] })}>
                          {collision && <span className="conflict"><CircleAlert size={13} />重複</span>}
                          {placed.length ? placed.map(c => {
                            const continued = chosen.get(day + (p - 2))?.includes(c);
                            const continues = chosen.get(day + (p + 2))?.includes(c);
                            return (
                              <span key={c.id} className={c.category === "共通科目" ? "lecture common" : "lecture special"}
                                data-continued={continued && !collision || undefined}
                                data-continues={continues && !collision || undefined}>
                                {c.title}<small>{continued ? "前のコマから連続" : `${c.term} · ${c.credits}単位`}</small>
                              </span>
                            );
                          }) : <><Plus size={16} /><span>{count}件</span></>}
                        </button>
                      ) : <span className="unavailable" aria-label="開講なし">–</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid-footer">
          <span><i className="dot" />共通科目</span>
          <span><i className="dot teal" />専門教育科目</span>
          {load && <span className={load[quarter - 1] > 12 ? "limit exceeded" : "limit"}>
            {quarter}Q 登録上限　<b>{load[quarter - 1]}</b> / 12 単位
          </span>}
        </div>
      </div>
      <div className="flexible">
        {flexible.map(({ format, icon: Icon }) => {
          const count = options.get(format)!.length;
          const placed = chosen.get(format)!;
          return (
            <button className="panel" key={format} aria-haspopup="dialog" disabled={!count}
              onClick={() => setSlot({ key: format, title: format })}>
              <Icon size={19} />
              <span>{format}<small>{placed.length ? `${placed.length}件選択中` : `候補 ${count}件`}</small></span>
              <Plus size={17} />
            </button>
          );
        })}
      </div>
      <p className="schedule-note">全遠隔・集中講義の日程はシラバスで確認してください。</p>
      {slot && <SlotPicker {...actions} title={`${quarter}Q　${slot.title}`} time={slot.time}
        options={options.get(slot.key)!} close={() => setSlot(null)} />}
    </section>
  );
}
