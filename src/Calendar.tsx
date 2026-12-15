import {
  ChevronLeft,
  ChevronRight,
  Check,
  LockKeyhole,
  Ban,
  History,
} from "lucide-react";
import { useState } from "react";
import { type Schedule, event, label } from "./config/event";
import { useWords } from "./ui";
export default function Calendar({
  data,
  date,
  select,
  month,
  move,
}: {
  data: Schedule;
  date: string;
  select: (d: string) => void;
  month: number;
  move: (m: number) => void;
}) {
  const { t, lang } = useWords(),
    [list, toggle] = useState(false);
  const months = Array.from({ length: 12 }, (_, m) =>
    new Date(Date.UTC(event.year, m, 1)).toLocaleString(lang, {
      month: "long",
      timeZone: "UTC",
    }),
  );
  const available = (m: number) =>
    data.slots.filter(
      (s) => Number(s.date.slice(5, 7)) === m + 1 && s.status === "available",
    );
  const days = new Date(Date.UTC(event.year, month + 1, 0)).getUTCDate();
  const icons = {
    available: null,
    booked: <LockKeyhole />,
    blocked: <Ban />,
    elapsed: <History />,
  };
  return (
    <>
      <div className="counts">
        {(["total", "booked", "available", "blocked", "elapsed"] as const).map(
          (k) =>
            (!!data.counts[k] || (k !== "elapsed" && k !== "blocked")) && (
              <div key={k}>
                <strong>{data.counts[k]}</strong>
                {t[k]}
              </div>
            ),
        )}
      </div>
      <div className="tabs">
        {[false, true].map((v) => (
          <button
            key={String(v)}
            aria-pressed={list === v}
            onClick={() => toggle(v)}
          >
            {v ? t.list : t.calendar}
          </button>
        ))}
      </div>
      {!data.counts.available && <p>{t.empty}</p>}
      {list ? (
        <div className="list">
          {months.map(
            (name, m) =>
              available(m).length > 0 && (
                <div key={name}>
                  <h3>{name}</h3>
                  {available(m).map((s) => (
                    <button
                      className={date === s.date ? "selected" : "available"}
                      key={s.date}
                      onClick={() => select(s.date)}
                    >
                      {label(s.date, lang)}
                      {date === s.date && <Check />}
                    </button>
                  ))}
                </div>
              ),
          )}
        </div>
      ) : (
        <>
          <div className="month">
            <button
              aria-label={t.prev}
              disabled={!month}
              onClick={() => move(month - 1)}
            >
              <ChevronLeft />
            </button>
            <select
              aria-label={t.month}
              value={month}
              onChange={(e) => move(+e.target.value)}
            >
              {months.map((name, i) => (
                <option key={i} value={i}>
                  {name} {event.year}
                </option>
              ))}
            </select>
            <button
              aria-label={t.next}
              disabled={month === 11}
              onClick={() => move(month + 1)}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="grid">
            {t.week.split(" ").map((day) => (
              <b key={day}>{day}</b>
            ))}
            {Array.from({ length: days }, (_, i) => {
              const d = new Date(Date.UTC(event.year, month, i + 1)),
                iso = d.toISOString().slice(0, 10),
                s = data.slots.find((v) => v.date === iso);
              const style = { gridColumn: d.getUTCDay() + 1 };
              if (!s)
                return (
                  <span style={style} key={iso}>
                    {i + 1}
                  </span>
                );
              const status = date === iso ? "selected" : s.status;
              return (
                <button
                  style={style}
                  aria-label={label(iso, lang) + " " + t[status]}
                  aria-pressed={date === iso}
                  key={iso}
                  className={status}
                  disabled={s.status !== "available"}
                  onClick={() => select(iso)}
                >
                  {i + 1}
                  {status === "selected" ? <Check /> : icons[status]}
                </button>
              );
            })}
          </div>
          <p className="legend">
            <b>
              {t.available} · {available(month).length}
            </b>
            <span>
              <LockKeyhole />
              {t.booked}
            </span>
            <span>
              <Ban />
              {t.blocked}
            </span>
          </p>
        </>
      )}
    </>
  );
}
