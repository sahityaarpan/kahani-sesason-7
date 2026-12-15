import { details } from "./config/validation.ts";
import { useEffect, useRef, useState } from "react";
import { event, label, type Role, type Schedule } from "./config/event";
import { useWords, type Key } from "./ui";
import Calendar from "./Calendar";
import Fields, { initial } from "./Fields";
import Confirmation from "./Confirmation";
type Widget = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Widget;
  }
}
const api = import.meta.env.VITE_API;
async function request(path: string, body?: unknown) {
  if (!api) throw Error();
  const res = await fetch(api + "/api/" + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const json = await res.json();
  if (!res.ok) throw json.error;
  return json;
}
export default function Register({ role }: { role: Role }) {
  const { lang, t } = useWords();
  const [data, save] = useState<Schedule>(),
    [month, move] = useState(-1),
    [date, select] = useState(""),
    [step, go] = useState(0),
    [form, set] = useState(initial);
  const [error, warn] = useState<Key>(),
    [busy, lock] = useState(false),
    [reference, done] = useState(""),
    [token, verify] = useState(""),
    [attempt, reset] = useState(0),
    [open, setOpen] = useState(false);
  const widget = useRef<HTMLDivElement>(null),
    key = useRef(""),
    pending = useRef(false),
    sequence = useRef(0);
  const person = details.safeParse(form).data;
  async function refresh() {
    const n = ++sequence.current;
    const [schedule, config] = await Promise.all([
      request("availability?role=" + role) as Promise<Schedule>,
      request("config"),
    ]);
    if (n === sequence.current) {
      save(schedule);
      setOpen(config.open);
      move((m) =>
        m >= 0
          ? m
          : Number(
              schedule.slots
                .find((s) => s.status === "available")
                ?.date.slice(5, 7) || 1,
            ) - 1,
      );
      warn((e) => (e === "network" && !key.current ? undefined : e));
    }
    return schedule;
  }
  useEffect(() => {
    function sync() {
      if (!document.hidden && !pending.current)
        refresh().catch(() => warn("network"));
    }
    sync();
    const timer = setInterval(sync, 30000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [month]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step, reference]);
  useEffect(() => {
    if (step !== 2 || reference) return;
    verify("");
    let id: string | undefined,
      active = true;
    function render() {
      if (!active || !widget.current) return;
      try {
        id = window.turnstile!.render(widget.current, {
          sitekey: import.meta.env.VITE_SITE_KEY,
          action: "register",
          size: "flexible",
          language: lang,
          callback: verify,
          "expired-callback": () => verify(""),
          "error-callback": () => {
            verify("");
            warn("security");
          },
        });
      } catch {
        warn("security");
      }
    }
    if (window.turnstile) render();
    else {
      const script = document.createElement("script");
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.onload = render;
      script.onerror = () => warn("security");
      document.head.append(script);
    }
    return () => {
      active = false;
      if (id) window.turnstile?.remove(id);
    };
  }, [step, lang, attempt, reference]);
  const available = data?.slots.some(
    (s) => s.date === date && s.status === "available",
  );
  function conflict() {
    key.current = "";
    select("");
    go(0);
    warn("conflict");
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    if (date && !available && !key.current && !pending.current && !reference)
      conflict();
  }, [available, date, reference]);
  async function confirm() {
    if (pending.current || !token || !person) return;
    pending.current = true;
    lock(true);
    warn(undefined);
    try {
      const latest = await refresh();
      if (
        !key.current &&
        !latest.slots.some((s) => s.date === date && s.status === "available")
      ) {
        conflict();
        return;
      }
      key.current ||= crypto.randomUUID();
      const result = await request("register", {
        date,
        role,
        details: form,
        key: key.current,
        token,
      });
      if (!result.reference) throw Error();
      done(result.reference);
      await refresh().catch(() => undefined);
    } catch (e) {
      if (e === "conflict") conflict();
      else warn(typeof e === "string" && e in t ? (e as Key) : "network");
      verify("");
      reset((v) => v + 1);
      await refresh().catch(() => undefined);
    } finally {
      pending.current = false;
      lock(false);
    }
  }
  if (reference && person)
    return <Confirmation {...{ date, role, reference, name: person.name }} />;
  return (
    <main className="panel">
      <div className="brand" lang="hi">
        {event.title}
      </div>
      {t.subtitle}
      <h1>
        {t[`${role}Title`]} {event.year}
      </h1>
      <p>
        {t.weekly} · {t.times}
      </p>
      <div className="progress" role="group" aria-label={t.step}>
        {[1, 2, 3].map((n) => (
          <b
            aria-current={n === step + 1 ? "step" : undefined}
            key={n}
            className={step + 1 >= n ? "active" : ""}
          >
            {n}
          </b>
        ))}
      </div>
      <h2 aria-live="polite">{[t.choose, t.enter, t.review][step]}</h2>
      {error && (
        <div role="alert">
          {t[error]}{" "}
          {error === "network" && !key.current && (
            <button onClick={() => refresh().catch(() => warn("network"))}>
              {t.retry}
            </button>
          )}
          {error === "security" && (
            <button onClick={() => reset((v) => v + 1)}>{t.retry}</button>
          )}
        </div>
      )}
      {data && !open && <p role="alert">{t.closed}</p>}
      {!step &&
        (!data ? (
          !error && t.loading
        ) : (
          <Calendar
            {...{ data, month, move, date }}
            select={(d) => {
              warn(undefined);
              select(d);
              requestAnimationFrame(() =>
                document
                  .querySelector(".choice")
                  ?.scrollIntoView({ block: "nearest" }),
              );
            }}
          />
        ))}
      {date && (
        <p className="choice" aria-live="polite">
          {t.selected} · {label(date, lang)}
        </p>
      )}
      {!step && (
        <button
          className="cta"
          disabled={!available || !open}
          onClick={() => go(1)}
        >
          {t.continue}
        </button>
      )}
      {step === 1 && <Fields value={form} set={set} next={() => go(2)} />}
      {step === 2 && person && (
        <>
          <dl>
            {(["name", "phone", "email"] as const).map((k) => (
              <div key={k}>
                <dt>{t[k]}</dt>
                <dd>{person[k]}</dd>
              </div>
            ))}
          </dl>
          <aside>{t.warning.replace("{year}", String(event.year))}</aside>
          <div ref={widget} className="widget" />
          <button
            className="cta"
            disabled={busy || !token || (!open && !key.current)}
            onClick={confirm}
          >
            {busy ? t.loading : t.confirm}
          </button>
        </>
      )}
      {!!step && (
        <button
          className="back"
          disabled={busy}
          onClick={() => {
            key.current = "";
            go(step - 1);
            warn(undefined);
          }}
        >
          {step === 2 ? t.edit : t.back}
        </button>
      )}
    </main>
  );
}
