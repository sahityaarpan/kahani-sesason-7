import { Check, LockKeyhole, Ban, History, Clock3 } from "lucide-react";
import { type Schedule, event, label } from "./config/event";
import { useWords } from "./ui";

const statusIcons = {
  available: null,
  booked: LockKeyhole,
  blocked: Ban,
  elapsed: History,
  held: Clock3,
};

export default function Calendar({
  data,
  date,
  select,
}: {
  data: Schedule;
  date: string;
  select: (date: string) => void;
}) {
  const { t, lang } = useWords();
  const monthFormat = new Intl.DateTimeFormat(lang, {
    month: "long",
    timeZone: "UTC",
  });
  const months = Array.from({ length: 12 }, (_, index) => ({
    name: monthFormat.format(new Date(Date.UTC(event.year, index, 1))),
    slots: data.slots.filter(
      (slot) => Number(slot.date.slice(5, 7)) === index + 1,
    ),
  }));
  return (
    <>
      <div className="counts">
        {(
          [
            "total",
            "booked",
            "available",
            "blocked",
            "elapsed",
            "held",
          ] as const
        ).map(
          (key) =>
            (!!data.counts[key] ||
              (key !== "elapsed" && key !== "blocked" && key !== "held")) && (
              <div key={key}>
                <strong>{data.counts[key]}</strong>
                {t[key]}
              </div>
            ),
        )}
      </div>
      {!data.counts.available && <p>{t.empty}</p>}
      <div className="year-calendar">
        {months.map(({ name, slots }, index) => (
          <section
            className="calendar-month"
            key={name}
            aria-labelledby={`month-${index}`}
          >
            <h3 id={`month-${index}`}>{name}</h3>
            <div className="sunday-dates">
              {slots.map((slot) => {
                const selected = date === slot.date;
                const status = selected ? "selected" : slot.status;
                const Icon = selected ? Check : statusIcons[slot.status];
                return (
                  <button
                    aria-label={`${label(slot.date, lang)} · ${t[status]}`}
                    aria-pressed={selected}
                    key={slot.date}
                    className={status}
                    disabled={slot.status !== "available"}
                    onClick={() => select(slot.date)}
                  >
                    {Number(slot.date.slice(8))}
                    {Icon && <Icon aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
