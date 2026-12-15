import { createContext, useContext } from "react";
import { times } from "./config/event";
import hi from "./i18n/hi.json";
import en from "./i18n/en.json";
export const words = { hi, en };
for (const t of Object.values(words)) t.times = times(t.times);
export type Lang = keyof typeof words;
export type Key = keyof typeof hi;
export const Language = createContext<Lang>("hi");
export function useWords() {
  const lang = useContext(Language);
  return { lang, t: words[lang] };
}
export const asset = (file: string) => import.meta.env.BASE_URL + file;
