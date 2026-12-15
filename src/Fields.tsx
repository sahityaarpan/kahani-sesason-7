import { details } from "./config/validation.ts";
import { useState } from "react";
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
  const result = details.safeParse(value);
  function error(field: Exclude<keyof typeof initial, "whatsappReminders">) {
    return submitted &&
      result.error?.issues.some((x) => x.path[0] === field) ? (
      <span role="alert">{t[`bad${field}`]}</span>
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
      <label>
        {t.phone}
        <input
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
      </label>
      <label>
        {t.email}
        <input
          type="email"
          autoComplete="email"
          value={value.email}
          onChange={(e) => set({ ...value, email: e.target.value })}
        />
        {error("email")}
      </label>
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
