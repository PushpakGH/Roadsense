import React, { useEffect, useRef, useState } from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { t } from "./ui";

const options = [
  { value: "light", Icon: Sun, en: "Light", hi: "लाइट" },
  { value: "dark", Icon: Moon, en: "Dark", hi: "डार्क" },
  { value: "system", Icon: Monitor, en: "System", hi: "सिस्टम" },
];

export default function ThemeSelect() {
  const [choice, setChoice] = useState(() => document.documentElement.dataset.theme || "system");
  const menu = useRef(null);
  const CurrentIcon = options.find(option => option.value === choice).Icon;

  function apply(value) {
    const root = document.documentElement;
    if (value === "light" || value === "dark") root.dataset.theme = value;
    else delete root.dataset.theme;
    setChoice(root.dataset.theme || "system");
  }

  useEffect(() => {
    function sync(event) {
      if (event.storageArea === localStorage && (event.key === "civicfix.theme" || event.key === null)) {
        apply(event.newValue);
      }
    }
    function dismiss(event) {
      if (!menu.current?.contains(event.target)) menu.current?.removeAttribute("open");
    }
    window.addEventListener("storage", sync);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      window.removeEventListener("storage", sync);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, []);

  return <details className="themeMenu" ref={menu} onKeyDown={event => {
    if (event.key === "Escape") {
      menu.current.removeAttribute("open");
      menu.current.querySelector("summary").focus();
    }
  }}>
    <summary aria-label={t("Change colour theme", "रंग थीम बदलें")} title={t("Change colour theme", "रंग थीम बदलें")}>
      <CurrentIcon size={18} aria-hidden="true" />
    </summary>
    <fieldset className="themePanel">
      <legend>{t("Appearance", "दिखावट")}</legend>
      {options.map(({ value, Icon, en, hi }) => <label className="themeOption" key={value}>
        <input type="radio" name="colour-theme" value={value} checked={choice === value} onChange={() => {
          apply(value);
          try {
            if (value === "system") localStorage.removeItem("civicfix.theme");
            else localStorage.setItem("civicfix.theme", value);
          } catch { /* The choice still applies when storage is unavailable. */ }
        }} />
        <Icon size={17} aria-hidden="true" />
        <span>{t(en, hi)}</span>
        <Check size={15} className="themeCheck" aria-hidden="true" />
      </label>)}
      <p>{t("System follows your device.", "सिस्टम आपके डिवाइस की थीम अपनाता है।")}</p>
    </fieldset>
  </details>;
}
