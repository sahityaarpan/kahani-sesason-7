import { createRoot } from "react-dom/client";
import { HashRouter, useLocation } from "react-router-dom";
import { useState, useEffect } from "react";
import {
  ArrowRight,
  BookOpen,
  MicVocal,
  Radio,
  CalendarDays,
  Clock3,
  Info,
} from "lucide-react";
import { event, roles } from "./config/event";
import { Language, useWords, asset, type Lang } from "./ui";
import { lazy, Suspense } from "react";
const Register = lazy(() => import("./Register"));
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-devanagari";
import "@fontsource-variable/noto-serif-devanagari";
import "./theme.css";
const key = "kahaniyan2027_language";
function Home() {
  const { t } = useWords();
  return (
    <main className="home">
      <div className="hero">
        <div className="art">
          <div className="wave">
            {Array.from({ length: 65 }, (_, i) => (
              <i
                key={i}
                style={{
                  height:
                    6 + Math.abs(Math.sin(i * 0.53) * Math.cos(i * 0.15)) * 38,
                }}
              />
            ))}
          </div>
          <img
            fetchPriority="high"
            width="973"
            height="500"
            src={asset(event.poster)}
            alt={t.poster}
          />
        </div>
        <section>
          <div className="tags">
            <b>
              <Radio size={18} />
              {t.live}
            </b>
            <span>
              {t.season} {event.season}　·　{event.year}
            </span>
          </div>
          <h1 lang="hi">{event.title}</h1>
          {t.subtitle && <p className="subtitle">{t.subtitle}</p>}
          <p className="line">
            <CalendarDays />
            {t.weekly}
          </p>
          <p className="line">
            <Clock3 />
            {t.times}
          </p>
          {roles.map((r, i) => (
            <a key={r} className={"cta " + (i ? "dark" : "")} href={"#" + r}>
              {i ? <MicVocal /> : <BookOpen />}
              {t[`${r}CTA`]}
              <ArrowRight />
            </a>
          ))}
        </section>
      </div>
      <aside>
        <Info />
        {t.notice.replace("{year}", String(event.year))}
      </aside>
    </main>
  );
}
function App() {
  const [lang, set] = useState<Lang>(() => {
    try {
      return localStorage.getItem(key) === "en" ? "en" : "hi";
    } catch {
      return "hi";
    }
  });
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(key, lang);
    } catch {
      /* private browsing */
    }
  }, [lang]);
  return (
    <Language.Provider value={lang}>
      <Page change={set} />
    </Language.Provider>
  );
}
function Page({ change }: { change: (l: Lang) => void }) {
  const { t, lang } = useWords(),
    path = useLocation().pathname.slice(1) || "home";
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  const role = roles.find((r) => r === path);
  return (
    <>
      <header>
        <nav>
          <a href="#home">
            <span
              className="logo"
              style={{ backgroundImage: "url(" + asset(event.poster) + ")" }}
            />
            {t.org}
          </a>
          <div className="switch">
            {(["hi", "en"] as const).map((l) => (
              <button
                lang={l}
                aria-pressed={lang === l}
                key={l}
                onClick={() => change(l)}
              >
                {l === "hi" ? "हिन्दी" : "English"}
              </button>
            ))}
          </div>
        </nav>
      </header>
      {path === "home" ? (
        <Home />
      ) : role ? (
        <Suspense fallback={<main>{t.loading}</main>}>
          <Register key={role} role={role} />
        </Suspense>
      ) : (
        <main className="panel">
          <h1>{path === "privacy" ? t.privacy : t.missing}</h1>
          {path === "privacy" && <p>{t.policy}</p>}
          <a href="#home">{t.home}</a>
        </main>
      )}
      <footer>
        <a href="#home">{t.home}</a>✦<a href="#privacy">{t.privacy}</a>✦
        <a href={event.contact || event.site}>{t.contact}</a>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <HashRouter>
    <App />
  </HashRouter>,
);
