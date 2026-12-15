import { z } from "zod";
import {
  parsePhoneNumberFromString,
  isSupportedCountry,
  type CountryCode,
} from "libphonenumber-js/max";
import { roles, sundays } from "./event.ts";

const phoneFields = z.object({
  country: z.string().refine(isSupportedCountry),
  phone: z
    .string()
    .trim()
    .max(40)
    .regex(/^\+?[\d ()-]+$/),
});

function parsePhone(value: z.output<typeof phoneFields>) {
  return parsePhoneNumberFromString(value.phone, {
    defaultCountry: value.country as CountryCode,
    extract: false,
  });
}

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
    ...phoneFields.shape,
    consent: z.literal(true),
    whatsappReminders: z.boolean().optional(),
  })
  .refine(
    (value) => {
      const phone = parsePhone(value);
      return phone?.isValid() && phone.country === value.country;
    },
    {
      path: ["phone"],
      message: "phone",
      // Check the number even when an unrelated field, such as email, is invalid.
      when: ({ value }) => phoneFields.safeParse(value).success,
    },
  )
  .transform((value) => {
    const phone = parsePhone(value)!;
    return {
      ...value,
      phone: phone.number,
      dial: "+" + phone.countryCallingCode,
    };
  });
const slotFields = {
  role: z.enum(roles),
  date: z.string().refine((date) => sundays.includes(date)),
};
const holdToken = z.uuidv4();
export const holdRequest = z.object({ ...slotFields, holdToken }).strict();
export type HoldRequest = z.infer<typeof holdRequest>;

export const booking = z
  .object({
    ...slotFields,
    holdToken: holdToken.optional(),
    details,
    key: z.uuidv4(),
    token: z.string().min(1).max(2048),
  })
  .strict();
