import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  MapPin,
  CalendarDays,
  CheckCheck,
  Timer,
  ClipboardList,
} from "lucide-react";
import CityMap from "./CityMap";
import { demo, categories, statuses } from "./data";
import { useData, Notice, Rows, Heading, label, t } from "./ui";
export function Pulse() {
  const [rev, refresh] = useState(0),
    [view, setView] = useState("map");
  useEffect(() => {
    const tick = () => {
      if (!document.hidden) refresh((v) => v + 1);
    };
    const timer = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const pulse = useData("/city-pulse", rev),
    recent = useData("/reports?pageSize=6", rev),
    p = pulse.data || {};
  return (
    <>
      <div className="mast">
        <div className="location">
          <MapPin size={15} />
          {demo
            ? t("Indore, Madhya Pradesh", "इंदौर, मध्य प्रदेश")
            : t("Neighbourhood overview", "स्थानीय अवलोकन")}
        </div>
        <Heading title={t("City Pulse", "शहर की स्थिति")}>
          <a className="primary" href="/my-reports/new">
            ＋ {t("Report an issue", "समस्या दर्ज करें")}
          </a>
        </Heading>
        <div className="metrics">
          {[
            [
              ClipboardList,
              p.reportedThisWeek,
              t("Reported this week", "इस सप्ताह दर्ज"),
            ],
            [CheckCheck, p.fixedThisWeek, t("Fixed this week", "इस सप्ताह हल")],
            [
              Timer,
              p.averageDaysToFix == null
                ? "—"
                : Number(p.averageDaysToFix).toLocaleString(undefined, {
                    maximumFractionDigits: 1,
                  }),
              t("Average days to fix", "औसत समाधान दिवस"),
            ],
          ].map(([Icon, value, name]) => (
            <div key={name}>
              <Icon size={19} />
              <b>{value ?? "—"}</b>
              <span>{name}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="columns">
        <section>
          <div className="sectionTitle">
            <h2>{t("Neighbourhood map", "आसपास का नक्शा")}</h2>
            <button onClick={() => setView(view === "map" ? "list" : "map")}>
              {view === "map"
                ? t("List view", "सूची देखें")
                : t("Map view", "नक्शा देखें")}
            </button>
          </div>
          <Notice state={pulse} />
          {view === "map" ? (
            <CityMap rows={p.pins || []} />
          ) : (
            <Rows rows={p.pins} />
          )}
          <div className="legend">
            {["submitted", "in_progress", "resolved"].map((s) => (
              <span key={s}>
                <i className={s} />
                {s === "submitted" ? t("Open", "खुला") : label(s)}
              </span>
            ))}
          </div>
        </section>
        <section>
          <div className="sectionTitle">
            <h2>{t("Recent reports", "हाल की रिपोर्ट")}</h2>
            <a href="/reports" aria-label="All reports">
              <ArrowUpRight />
            </a>
          </div>
          <Notice state={recent} />
          {recent.data && <Rows rows={recent.data.items} />}
        </section>
      </div>
      {p.gallery?.length > 0 && (
        <section>
          <h2>{t("Fixed this week", "इस सप्ताह हल")}</h2>
          {p.gallery.map((r) => (
            <a key={r.publicId} href={"/reports/" + r.publicId}>
              <img
                className="evidence"
                alt={label(r.category)}
                src={r.photos?.after}
              />
            </a>
          ))}
        </section>
      )}
    </>
  );
}
export function Directory({ scope }) {
  const [q, search] = useState(""),
    [status, setStatus] = useState(""),
    [cat, setCat] = useState(""),
    [page, setPage] = useState(1);
  const path =
    scope === "officer"
      ? "/officer/reports"
      : scope === "mine"
        ? "/me/reports"
        : "/reports";
  const data = useData(
      path + "?" + new URLSearchParams({ q, status, category: cat, page }),
    ),
    base = scope === "mine" ? "/my-reports" : path;
  const stats = useData(scope === "officer" ? "/officer/insights" : null);
  return (
    <>
      <Heading
        title={
          scope === "officer"
            ? t("Officer desk", "अधिकारी कक्ष")
            : scope === "mine"
              ? t("My reports", "मेरी रिपोर्ट")
              : t("Public reports", "सार्वजनिक रिपोर्ट")
        }
      >
        {scope === "mine" && (
          <a className="primary" href="/my-reports/new">
            ＋ {t("New report", "नई रिपोर्ट")}
          </a>
        )}
      </Heading>
      {stats.data && (
        <p>
          {stats.data.open} {t("open", "खुले")} · {stats.data.resolved}{" "}
          {t("resolved", "हल हुए")}
        </p>
      )}
      <div className="filters">
        <label>
          {t("Search", "खोजें")}
          <input
            type="search"
            placeholder={t("Location or description", "स्थान या विवरण")}
            value={q}
            onChange={(e) => {
              search(e.target.value);
              setPage(1);
            }}
          />
        </label>
        {[
          [categories, cat, setCat, t("Category", "श्रेणी")],
          [statuses, status, setStatus, t("Status", "स्थिति")],
        ].map(([opts, v, fn, title]) => (
          <label key={title}>
            {title}
            <select
              value={v}
              onChange={(e) => {
                fn(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All", "सभी")}</option>
              {Object.keys(opts)
                .filter((k) => scope || k !== "withdrawn")
                .map((k) => (
                  <option value={k} key={k}>
                    {label(k)}
                  </option>
                ))}
            </select>
          </label>
        ))}
      </div>
      <Notice state={data} />
      {data.data && (
        <>
          <p className="quiet">
            {data.data.total} {t("reports", "रिपोर्ट")}
          </p>
          <Rows rows={data.data.items} base={base} />
          <div className="controls">
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>
              ←
            </button>
            {page}
            <button
              disabled={page * data.data.pageSize >= data.data.total}
              onClick={() => setPage(page + 1)}
            >
              →
            </button>
          </div>
        </>
      )}
    </>
  );
}
