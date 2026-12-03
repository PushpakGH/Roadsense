import {Link,navigate} from "./navigation.jsx";
import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Plus,
} from "lucide-react";
import CityMap from "./CityMap.jsx";
import { ReportRadar } from "./ReportRadar.jsx";
import { Button } from "./components/ui/button.jsx";
import { categories, statuses } from "./data.js";
import { useData, Notice, Rows, Heading, label, t, lang } from "./ui.jsx";
export function Pulse() {
  const [view,setView]=useState('map');
  const pulse = useData("/city-pulse",{refetchInterval:30000}),
    recent = useData("/reports?pageSize=6",{refetchInterval:30000}),
    // Bounded pins carry screened text and approximate points only.
    p = useMemo(()=>pulse.data
      ? {
          ...pulse.data.metrics,
          gallery: pulse.data.gallery,
          pins: (pulse.data.pins || []).map((pin) => ({
            ...pin,
            location: { indicator: "approximate", label: pin.locationLabel || t("Approximate location", "अनुमानित स्थान"), point: pin.point },
          })),
        }
      : {},[pulse.data,lang]);
  return (
    <>
      <div className="pulseHero">
        <div className="pulseIntro">
          <h1>{t("City Pulse", "शहर की नब्ज़")}<span aria-hidden="true">.</span></h1>
          <p>{t("Report a problem on your street. Follow the work from the first complaint to the final repair.", "अपनी सड़क की समस्या दर्ज करें। पहली शिकायत से लेकर मरम्मत पूरी होने तक प्रगति देखें।")}</p>
          <div className="heroActions">
            <Button asChild><Link href="/my-reports/new"><Plus size={17}/>{t("Report an issue", "समस्या दर्ज करें")}</Link></Button>
            <Link href="/reports">{t("Explore reports", "रिपोर्ट देखें")} <ArrowUpRight size={16}/></Link>
          </div>
        </div>
        <ReportRadar rows={p.pins} loading={pulse.isPending} error={!pulse.data && pulse.error} onRetry={()=>pulse.refetch()} />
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
            <Link href="/reports" aria-label="All reports">
              <ArrowUpRight />
            </Link>
          </div>
          <Notice state={recent} />
          {recent.data && <Rows rows={recent.data.items} />}
        </section>
      </div>
      {p.gallery?.length > 0 && (
        <section>
          <h2>{t("Fixed this week", "इस सप्ताह हल")}</h2>
          {p.gallery.map((r) => (
            <Link key={r.publicId} href={"/reports/" + r.publicId}>
              <img
                className="evidence"
                loading="lazy" decoding="async"
                alt={label(r.category)}
                src={r.photos?.after}
              />
            </Link>
          ))}
        </section>
      )}
    </>
  );
}
