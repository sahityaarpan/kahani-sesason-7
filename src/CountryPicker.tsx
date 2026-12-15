import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import {
  getCountries,
  getCountryCallingCode,
  type CountryCode,
} from "libphonenumber-js/max";
import { useWords } from "./ui";

const preferred: CountryCode[] = [
  "IN",
  "AE",
  "US",
  "GB",
  "CA",
  "AU",
  "SA",
  "QA",
  "OM",
  "SG",
];
const countries = [...new Set([...preferred, ...getCountries()])];
const english = new Intl.DisplayNames("en", { type: "region" });

export default function CountryPicker({
  country,
  onSelect,
}: {
  country: CountryCode;
  onSelect: (country: CountryCode) => void;
}) {
  const { lang, t } = useWords();
  const inputId = useId();
  const listId = inputId + "-options";
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState<CountryCode>();
  const names = new Intl.DisplayNames(lang, { type: "region" });
  const title = (code: CountryCode) =>
    `${names.of(code)} +${getCountryCallingCode(code)}`;
  const search = query?.trim().toLowerCase() ?? "";
  const options = countries.filter((code) =>
    `${title(code)} ${code} ${english.of(code)}`.toLowerCase().includes(search),
  );
  const activeId = open && active ? `${listId}-${active}` : undefined;

  useEffect(() => {
    if (activeId)
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function close() {
    setOpen(false);
    setQuery(null);
    setActive(undefined);
  }

  function choose(code: CountryCode) {
    onSelect(code);
    close();
  }

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      const choice = active ?? (!search ? country : options[0]);
      if (choice) choose(choice);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const index = active ? options.indexOf(active) : -1;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const next =
        index === -1
          ? direction === 1
            ? 0
            : options.length - 1
          : index + direction;
      setActive(options[Math.max(0, Math.min(next, options.length - 1))]);
    }
  }

  return (
    <div className="country-picker">
      <label htmlFor={inputId}>{t.country}</label>
      <div className="country-control">
        <input
          id={inputId}
          role="combobox"
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={open}
          aria-activedescendant={activeId}
          autoComplete="off"
          placeholder={t.search}
          value={query ?? title(country)}
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onClick={() => {
            if (!open) {
              setOpen(true);
              setQuery("");
            }
          }}
          onBlur={close}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(undefined);
            setOpen(true);
          }}
          onKeyDown={navigate}
        />
        <ChevronDown aria-hidden="true" />
      </div>
      <ul
        id={listId}
        className="country-options"
        role="listbox"
        aria-label={t.country}
        hidden={!open}
      >
        {open &&
          options.map((code) => (
            <li
              key={code}
              id={`${listId}-${code}`}
              role="option"
              aria-selected={code === country}
              data-active={code === active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(code)}
            >
              {title(code)}
            </li>
          ))}
      </ul>
      {open && options.length === 0 && (
        <p className="country-no-results" role="status">
          {t.noCountries}
        </p>
      )}
    </div>
  );
}
