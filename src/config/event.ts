export const event = {
  year: 2027,
  season: 7,
  title: "कहानियाँ – भाव की दुनिया",
  site: "https://sahityaarpan.com",
  contact: "",
  zone: "Asia/Kolkata",
  dubai: "Asia/Dubai",
  utc: "15:30:00",
  policy: "2",
  retentionDays: 90,
  poster: "assets/event-poster.jpeg",
};
export const holdSeconds = 300;
export const roles = ["storyteller", "anchor"] as const;
export type Role = (typeof roles)[number];
export const sundays = Array.from(
  { length: 366 },
  (_, i) => new Date(Date.UTC(event.year, 0, 1 + i)),
)
  .filter((d) => d.getUTCDay() === 0 && d.getUTCFullYear() === event.year)
  .map((d) => d.toISOString().slice(0, 10));
export function start(date: string) {
  return new Date(date + "T" + event.utc + "Z");
}
export function times(pattern: string) {
  const time = (timeZone: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
      .format(start(sundays[0]))
      .split(/\s/)[0];
  return pattern
    .replace("{india}", time(event.zone))
    .replace("{uae}", time(event.dubai));
}
export function label(date: string, lang: string) {
  return start(date).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-GB", {
    dateStyle: "full",
    timeZone: event.zone,
  });
}
export type Slot = {
  date: string;
  role: Role;
  status: "available" | "blocked" | "booked" | "elapsed" | "held";
  updated: string;
};
export type Schedule = {
  slots: Slot[];
  counts: Record<Slot["status"] | "total", number>;
};
