import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Plus,
} from "lucide-react";
import CityMap from "./CityMap";
import { ReportRadar } from "./ReportRadar";
import { Button } from "./components/ui/button";
import { categories, statuses } from "./data";
import { useData, Notice, Rows, Heading, label, t } from "./ui";
import { OfficerNav, OfficerTotals } from './OfficerInsights';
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
  const pulse = useData("/city-pulse", rev, true),
    recent = useData("/reports?pageSize=6", rev, true),
    // The API returns metrics nested and bounded pins without a location label.
    p = pulse.data
      ? {
          ...pulse.data.metrics,
          gallery: pulse.data.gallery,
          pins: (pulse.data.pins || []).map((pin) => ({
            ...pin,
            location: { indicator: "approximate", label: t("Approximate location", "अनुमानित स्थान"), point: pin.point },
          })),
        }
      : {};
  return (
    <>
      <div className="pulseHero">
        <div className="pulseIntro">
          <h1>{t("City Pulse", "शहर की नब्ज़")}<span aria-hidden="true">.</span></h1>
          <p>{t("Report a problem on your street. Follow the work from the first complaint to the final repair.", "अपनी सड़क की समस्या दर्ज करें। पहली शिकायत से लेकर मरम्मत पूरी होने तक प्रगति देखें।")}</p>
          <div className="heroActions">
            <Button asChild><a href="/my-reports/new"><Plus size={17}/>{t("Report an issue", "समस्या दर्ज करें")}</a></Button>
            <a href="/reports">{t("Explore reports", "रिपोर्ट देखें")} <ArrowUpRight size={16}/></a>
          </div>
        </div>
        <ReportRadar rows={p.pins} />
      </div>
      <section className="weekBand" aria-label={t("Weekly report statistics", "साप्ताहिक रिपोर्ट के आँकड़े")}>
        <div className="weekLabel"><span>{t("This week", "इस सप्ताह")}</span><small>{t("Since Monday · UTC", "सोमवार से · UTC")}</small></div>
        <div className="metrics">
          {[
            [
              p.reportedThisWeek,
              t("Reports filed", "दर्ज रिपोर्ट"),
            ],
            [p.fixedThisWeek, t("Issues resolved", "हल हुई समस्याएँ")],
            [
              p.averageDaysToFix == null
                ? "—"
                : p.averageDaysToFix > 0 && p.averageDaysToFix < 0.1
                ? "<0.1"
                : Number(p.averageDaysToFix).toLocaleString(undefined, {
                    maximumFractionDigits: 1,
                  }),
              t("Average days to fix", "औसत समाधान दिवस"),
            ],
          ].map(([value, name]) => (
            <div key={name}>
              <b>{value ?? "—"}</b>
              <span>{name}</span>
            </div>
          ))}
        </div>
      </section>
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
    [page, setPage] = useState(1),
    [sort, setSort] = useState('priority');
  const path =
    scope === "officer"
      ? "/officer/reports"
      : scope === "mine"
        ? "/me/reports"
        : "/reports";
  const data = useData(
      // Officer default view is the open queue; a chosen status needs the full list.
      // Blank filters are omitted: the API rejects an empty category or status.
      path + "?" + new URLSearchParams(Object.entries({ ...(scope === "officer" && { view: status ? "all" : "open", sort }), q, status, category: cat, page }).filter(([, v]) => v !== "")),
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
      {scope === 'officer' && <><OfficerNav/><Notice state={stats}/>{stats.data && <OfficerTotals totals={stats.data.totals}/>}<p className="quiet">{t('Highest priority first by default. Due dates use the demo triage policy.', 'डिफ़ॉल्ट रूप से उच्च प्राथमिकता पहले। समय सीमा डेमो नीति पर आधारित है।')}</p></>}
      <div className="filters">
        {scope === 'officer' && <label>{t('Sort by', 'क्रम')}<select value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}}><option value="priority">{t('Highest priority', 'उच्च प्राथमिकता')}</option><option value="newest">{t('Newest first', 'नई पहले')}</option><option value="oldest">{t('Oldest first', 'पुरानी पहले')}</option></select></label>}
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
          <Rows rows={data.data.items} base={base} triage={scope === 'officer'} />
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
