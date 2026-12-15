import { useState } from "react";
import { BadgeCheck } from "lucide-react";
import { event, label, start, type Role } from "./config/event";
import { useWords } from "./ui";
function download(url: string, filename: string) {
  const a = document.createElement("a");
  a.download = filename;
  a.href = url;
  a.click();
}
const stamp = (d: Date) =>
  d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
export default function Confirmation({
  role,
  date,
  name,
  reference,
}: {
  role: Role;
  date: string;
  name: string;
  reference: string;
}) {
  const { t, lang } = useWords(),
    [copied, set] = useState(false);
  const lines = [
    t.org,
    event.title + " · " + t.season + " " + event.season,
    t.shareText,
    name,
    t[role],
    label(date, lang),
    t.times,
    reference,
  ];
  function image() {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 960;
    const g = c.getContext("2d")!;
    g.fillStyle = "#202037";
    g.fillRect(0, 0, 1200, 960);
    g.strokeStyle = "#D6B878";
    g.lineWidth = 5;
    g.strokeRect(32, 32, 1136, 896);
    g.textAlign = "center";
    lines.forEach((l, i) => {
      g.font =
        (i === 1 ? "bold 62" : "44") +
        'px "Noto Sans Devanagari Variable", sans-serif';
      g.fillStyle = i % 3 === 1 ? "#f2cd85" : "white";
      g.fillText(l, 600, 150 + i * 103, 1060);
    });
    download(c.toDataURL(), "kahaniyan.png");
  }
  function calendar() {
    const content = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Sahitya Arpan//Event//EN",
      "BEGIN:VEVENT",
      "UID:" + reference + "@sahityaarpan.com",
      "DTSTAMP:" + stamp(new Date()),
      "DTSTART:" + stamp(start(date)),
      "SUMMARY:" + event.title,
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n");
    const url = URL.createObjectURL(
      new Blob([content], { type: "text/calendar;charset=utf-8" }),
    );
    download(url, "kahaniyan.ics");
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return (
    <main className="panel">
      <article>
        <BadgeCheck size={48} />
        <h1>{t.success}</h1>
        <p>{t.confirmed}</p>
        <hr />
        {t.org}
        <h2>{lines[1]}</h2>
        {t.subtitle}
        <h2>
          {name} · {t[role]}
        </h2>
        {lines[5]}
        <p>{t.times}</p>
        <small>{t.reference}</small>
        <br />
        <strong>{reference}</strong>
      </article>
      <div className="actions">
        <button onClick={image}>{t.image}</button>
        <button onClick={() => window.print()}>{t.print}</button>
        <button
          onClick={() =>
            navigator.clipboard
              ?.writeText(lines.join("\n"))
              .then(() => set(true))
              .catch(() => window.prompt(t.copy, lines.join("\n")))
          }
        >
          {copied ? t.copied : t.copy}
        </button>
        <a
          target="_blank"
          rel="noreferrer"
          href={
            "https://wa.me/?text=" +
            encodeURIComponent(
              lines.filter((_, i) => i !== 3 && i !== 7).join("\n"),
            )
          }
        >
          {t.whatsapp}
        </a>
        <button onClick={calendar}>{t.ics}</button>
        <a href="#home">{t.home}</a>
      </div>
    </main>
  );
}
