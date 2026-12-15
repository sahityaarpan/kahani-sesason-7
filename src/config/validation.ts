import { z } from "zod";
import {
  parsePhoneNumberFromString,
  isSupportedCountry,
  type CountryCode,
} from "libphonenumber-js/max";
import { roles, sundays } from "./event.ts";
export const details = z
  .object({
    name: z
      .string()
      .trim()
      .overwrite((v) => v.replace(/\s+/gu, " "))
      .min(2)
      .max(100)
      .regex(/^(?=.*\p{L})[\p{L}\p{M} .’'·\-\u200c\u200d]+$/u),
    email: z.string().trim().max(254).toLowerCase().pipe(z.email()),
    country: z.string().refine(isSupportedCountry),
    phone: z
      .string()
      .trim()
      .max(40)
      .regex(/^\+?[\d ()-]+$/),
    consent: z.literal(true),
    whatsappReminders: z.boolean().optional(),
  })
  .transform((v, ctx) => {
    const p = parsePhoneNumberFromString(v.phone, {
      defaultCountry: v.country as CountryCode,
      extract: false,
    });
    if (!p?.isValid() || p.country !== v.country) {
      ctx.addIssue({ code: "custom", message: "phone", path: ["phone"] });
      return z.NEVER;
    }
    return { ...v, phone: p.number, dial: "+" + p.countryCallingCode };
  });
export const booking = z
  .object({
    role: z.enum(roles),
    date: z.string().refine((d) => sundays.includes(d)),
    details,
    key: z.uuidv4(),
    token: z.string().min(1).max(2048),
  })
  .strict();
