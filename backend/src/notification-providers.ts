import { event, label, start, type Role } from "../../src/config/event";
export const organizer = "hindisahityaarpan@gmail.com";
export interface Providers {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REFRESH_TOKEN?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_GRAPH_VERSION?: string;
  WHATSAPP_TEMPLATE_NAME?: string;
  WHATSAPP_TEMPLATE_LANGUAGE?: string;
}
export type Kind =
  "confirmation" | "calendar" | "email_reminder" | "whatsapp_reminder";
export interface Delivery {
  registration_id: number;
  kind: Kind;
  date: string;
  role: Role;
  email: string;
  phone: string;
  name: string;
  reference: string;
}
export class ProviderError extends Error {
  constructor(
    public code: string,
    public retryable: boolean,
  ) {
    super(code);
  }
}
const encode = (text: string) =>
  btoa(
    Array.from(new TextEncoder().encode(text), (byte) =>
      String.fromCharCode(byte),
    ).join(""),
  );
const base64url = (text: string) =>
  encode(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
export function googleReady(env: Providers) {
  return Boolean(
    env.GOOGLE_CLIENT_ID &&
    env.GOOGLE_CLIENT_SECRET &&
    env.GOOGLE_REFRESH_TOKEN,
  );
}
export function whatsappReady(env: Providers) {
  return Boolean(
    env.WHATSAPP_ACCESS_TOKEN &&
    /^\d+$/.test(env.WHATSAPP_PHONE_NUMBER_ID ?? "") &&
    /^v\d+\.\d+$/.test(env.WHATSAPP_GRAPH_VERSION ?? "") &&
    env.WHATSAPP_TEMPLATE_NAME &&
    env.WHATSAPP_TEMPLATE_LANGUAGE,
  );
}
export async function googleToken(env: Providers) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      refresh_token: env.GOOGLE_REFRESH_TOKEN!,
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok)
    throw new ProviderError("google_auth_" + response.status, true);
  const result = (await response.json()) as { access_token?: string };
  if (!result.access_token)
    throw new ProviderError("google_auth_missing_token", true);
  return result.access_token;
}
const roleName = {
  anchor: "Anchor / संचालक",
  storyteller: "Storyteller / कहानीकार",
};
const timing = "9:00 PM IST / 7:30 PM GST";
function message(job: Delivery) {
  const subject =
    job.kind === "confirmation"
      ? "Registration confirmed | Kahaniyan Season 7"
      : "Event reminder | Kahaniyan Season 7";
  const body = [
    `Hi ${job.name},`,
    "",
    job.kind === "confirmation"
      ? "Your registration is confirmed."
      : "Your Kahaniyan session is in five days.",
    event.title,
    `Role: ${roleName[job.role]}`,
    `Date: ${label(job.date, "en")}`,
    `Time: ${timing}`,
    `Booking reference: ${job.reference}`,
    "",
    "Sahitya Arpan Dubai",
  ].join("\r\n");
  return base64url(
    [
      `From: Sahitya Arpan Dubai <${organizer}>`,
      `To: ${job.email}`,
      `Subject: ${subject}`,
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      encode(body)
        .match(/.{1,76}/g)!
        .join("\r\n"),
    ].join("\r\n"),
  );
}
export async function deliver(env: Providers, job: Delivery, token?: string) {
  let url: string, payload: unknown;
  const calendar = job.kind === "calendar";
  if (calendar) {
    const begin = start(job.date);
    url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(organizer)}/events?sendUpdates=all`;
    payload = {
      id: "k" + job.reference.toLowerCase().replace(/[^0-9a-v]/g, ""),
      summary: event.title + " · " + roleName[job.role],
      description: `Kahaniyan Season 7 · ${timing}\nBooking reference: ${job.reference}`,
      start: { dateTime: begin.toISOString(), timeZone: event.zone },
      // Google requires an end field even for events whose end time is unspecified.
      end: {
        dateTime: new Date(begin.getTime() + 60000).toISOString(),
        timeZone: event.zone,
      },
      endTimeUnspecified: true,
      visibility: "private",
      guestsCanSeeOtherGuests: false,
      guestsCanInviteOthers: false,
      attendees: [{ email: job.email }],
    };
  } else if (job.kind === "whatsapp_reminder") {
    token = env.WHATSAPP_ACCESS_TOKEN;
    url = `https://graph.facebook.com/${env.WHATSAPP_GRAPH_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
    payload = {
      messaging_product: "whatsapp",
      to: job.phone.slice(1),
      type: "template",
      template: {
        name: env.WHATSAPP_TEMPLATE_NAME,
        language: { code: env.WHATSAPP_TEMPLATE_LANGUAGE },
        components: [
          {
            type: "body",
            parameters: [roleName[job.role], label(job.date, "en"), timing].map(
              (value) => ({ type: "text", text: value }),
            ),
          },
        ],
      },
    };
  } else {
    url = `https://gmail.googleapis.com/gmail/v1/users/${encodeURIComponent(organizer)}/messages/send`;
    payload = { raw: message(job) };
  }
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
    });
    // Stable event IDs make a retry safe even when the first Calendar response was lost.
    if (response.ok || (calendar && response.status === 409)) return;
    throw new ProviderError(
      "provider_" + response.status,
      response.status === 429 || (calendar && response.status >= 500),
    );
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    throw new ProviderError("provider_response_unknown", calendar);
  }
}
