import { details } from "./config/validation.ts";
import { useId, useState } from "react";
import {
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/max";
import { useWords } from "./ui";

import CountryPicker from "./CountryPicker";

export const initial = {
  name: "",
  phone: "",
  country: "IN",
  email: "",
  consent: false,
  whatsappReminders: false,
};
export default function Fields({
  value,
  set,
  next,
}: {
  value: typeof initial;
  set: (v: typeof initial) => void;
  next: () => void;
}) {
  const { t } = useWords();
  const [submitted, validate] = useState(false);
  const [touched, touch] = useState({ phone: false, email: false });
  const contactId = useId();
  const result = details.safeParse(value);
  function invalid(field: Exclude<keyof typeof initial, "whatsappReminders">) {
    const show =
      submitted || ((field === "phone" || field === "email") && touched[field]);
    return (
      show && result.error?.issues.some((issue) => issue.path[0] === field)
    );
  }
  function error(field: Exclude<keyof typeof initial, "whatsappReminders">) {
    return invalid(field) ? (
      <span id={`${contactId}-${field}-error`} role="alert">
        {t[`bad${field}`]}
      </span>
    ) : null;
  }
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        validate(true);
        if (result.success) next();
      }}
    >
      <label>
        {t.name}
        <input
          autoComplete="name"
          value={value.name}
          maxLength={100}
          onChange={(e) => set({ ...value, name: e.target.value })}
        />
        {error("name")}
      </label>
      <CountryPicker
        country={value.country as CountryCode}
        onSelect={(country) => set({ ...value, country })}
      />
      {error("country")}
      <label htmlFor={contactId + "-phone"}>{t.phone}</label>
      <input
        id={contactId + "-phone"}
        aria-invalid={invalid("phone") || undefined}
        aria-describedby={
          invalid("phone") ? contactId + "-phone-error" : undefined
        }
        onBlur={() => touch((previous) => ({ ...previous, phone: true }))}
        type="tel"
        autoComplete="tel"
        maxLength={40}
        value={value.phone}
        onChange={(e) => {
          const phone = e.target.value;
          const country =
            phone.trim().startsWith("+") &&
            parsePhoneNumberFromString(phone)?.country;
          set({ ...value, phone, country: country || value.country });
        }}
      />
      {error("phone")}
      <label htmlFor={contactId + "-email"}>{t.email}</label>
      <input
        id={contactId + "-email"}
        aria-invalid={invalid("email") || undefined}
        aria-describedby={
          invalid("email") ? contactId + "-email-error" : undefined
        }
        onBlur={() => touch((previous) => ({ ...previous, email: true }))}
        type="email"
        autoComplete="email"
        value={value.email}
        onChange={(e) => set({ ...value, email: e.target.value })}
      />
      {error("email")}
      <label className="agree">
        <input
          type="checkbox"
          checked={value.consent}
          onChange={(e) => set({ ...value, consent: e.target.checked })}
        />
        {t.consent}
      </label>
      {error("consent")}
      <label className="agree">
        <input
          type="checkbox"
          checked={value.whatsappReminders}
          onChange={(e) =>
            set({ ...value, whatsappReminders: e.target.checked })
          }
        />
        {t.whatsappConsent}
      </label>
      <a href="#privacy" target="_blank" rel="noopener">
        {t.privacy}
      </a>
      <button className="cta">{t.review}</button>
    </form>
  );
}
