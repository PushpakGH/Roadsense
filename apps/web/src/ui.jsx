import React from "react";
import {useSelector} from "react-redux";
import {store} from "./state/store.js";
import {Link} from "./navigation.jsx";
export {useData} from "./state/hooks.js";
import {
  Droplets,
  Lightbulb,
  Trash2,
  Construction,
  ChevronRight,
  MapPin,
} from "lucide-react";
import { api, categories, errorText, statuses } from "./data.js";
export const icons = {
  water_leak: Droplets,
  streetlight: Lightbulb,
  garbage: Trash2,
  pothole: Construction,
};
export let lang = store.getState().preferences.language;
store.subscribe(()=>{lang=store.getState().preferences.language;});
export const t = (en, hi) => (lang === "hi" ? hi : en);
const names = {
  publication: "सार्वजनिक दृश्यता बदली",
  edited: "रिपोर्ट बदली",
  note: "अपडेट",
  submitted: "दर्ज",
  assigned: "आवंटित",
  in_progress: "कार्य जारी",
  resolved: "हल हुआ",
  withdrawn: "वापस लिया",
  water_leak: "पानी का रिसाव",
  streetlight: "स्ट्रीटलाइट",
  garbage: "कचरा",
  pothole: "गड्ढा",
};
export const label = (k) =>
  lang === "hi" ? names[k] || k : categories[k] || statuses[k] || ({publication:"Publication changed",edited:"Report edited",note:"Update"})[k] || k;
export const date = (v) =>
  v
    ? new Date(v).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", {
        month: "short",
        day: "numeric",
      })
    : "—";
export function Badge({ value }) {
  return <span className={"badge " + value}>{label(value)}</span>;
}
export function Notice({ state }) {
  return state.error ? (
    <p role="alert" className="error">
      {state.error}{" "}
      {state.data && <span>{t('Showing previously loaded data.','पहले लोड किया गया डेटा दिख रहा है।')} </span>}
      <button onClick={() => state.refetch?.()}>
        {t("Retry", "फिर प्रयास करें")}
      </button>
    </p>
  ) : state.loading ? (
    <p role="status">{t("Loading…", "लोड हो रहा है…")}</p>
  ) : null;
}
export function Rows({ rows = [], base = "/reports", triage = false }) {
  useSelector(state=>state.preferences.language);
  if (!rows.length)
    return <p>{t("No matching reports.", "कोई रिपोर्ट नहीं मिली।")}</p>;
  return (
    <div className="rows">
      {rows.map((r) => {
        const Icon = icons[r.category] || Construction;
        return (
          <Link
            className={"row" + (triage ? ' queueRow' : '')}
            key={r.publicId}
            href={
              base +
              "/" +
              encodeURIComponent(base === "/reports" ? r.publicId : r.id)
            }
          >
            <span className={"icon " + r.category}>
              <Icon size={21} />
            </span>
            <span className="rowContent">
              <strong>{label(r.category)}</strong>
              <small>
                <MapPin size={13} />
                {r.location?.label || t("Unknown location", "स्थान अज्ञात")}
              </small>
              {triage && r.triage && <span className="queueTriage"><b>{t('Priority', 'प्राथमिकता')} {r.triage.priority ?? '—'}</b>{r.triage.overdue && <span className="overdueLabel">{t('Overdue', 'समय सीमा पार')}</span>}<span>{t('Due', 'समय सीमा')} <time dateTime={r.triage.dueAt} title={r.triage.dueAt ? new Date(r.triage.dueAt).toLocaleString() : undefined}>{date(r.triage.dueAt)}</time></span></span>}
            </span>
            <Badge value={r.status} />
            <ChevronRight size={16} />
          </Link>
        );
      })}
    </div>
  );
}
export function Heading({ title, children }) {
  return (
    <div className="heading">
      <h1>{title}</h1>
      {children}
    </div>
  );
}
