import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { useData, Notice, Heading, label, date, t, lang } from "./ui";
import "./officer.css";

export function OfficerNav({ active = "queue" }) {
  return (
    <nav
      className="officerTabs"
      aria-label={t("Officer workspace", "अधिकारी कार्यस्थल")}
    >
      <a href="/officer" aria-current={active === "queue" ? "page" : undefined}>
        {t("Work queue", "कार्य सूची")}
      </a>
      <a
        href="/officer/insights"
        aria-current={active === "insights" ? "page" : undefined}
      >
        {t("Trends & hotspots", "रुझान और समूह")}
      </a>
    </nav>
  );
}

export function OfficerTotals({ totals }) {
  return (
    <dl className="officerTotals">
      {[
        ["open", t("Open", "खुले")],
        ["submitted", t("Submitted", "दर्ज")],
        ["assigned", t("Assigned", "आवंटित")],
        ["inProgress", t("In progress", "कार्य जारी")],
        ["resolved", t("Resolved", "हल हुए")],
        ["overdue", t("Overdue", "समय सीमा पार")],
      ].map(([key, text]) => (
        <div
          key={key}
          className={key === "overdue" && totals[key] ? "needsAttention" : ""}
        >
          <dt>{text}</dt>
          <dd>{totals[key] ?? 0}</dd>
        </div>
      ))}
    </dl>
  );
}

function Trend({ rows }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.created, r.resolved]));
  return (
    <section className="insightPanel">
      <div className="sectionTitle">
        <h2>
          {t("Reports in. Repairs recorded.", "नई रिपोर्ट और दर्ज समाधान")}
        </h2>
        <small>{t("8 weeks · Monday UTC", "8 सप्ताह · सोमवार UTC")}</small>
      </div>
      <div className="trendKey">
        <span>
          <i className="createdSwatch" />
          {t("Created", "दर्ज")}
        </span>
        <span>
          <i className="resolvedSwatch" />
          {t("Resolved", "हल")}
        </span>
      </div>
      <div
        className="trendPlot"
        role="img"
        aria-label={t(
          "Weekly created and resolved reports. Exact counts in the table below.",
          "साप्ताहिक दर्ज और हल रिपोर्ट। सटीक संख्या नीचे तालिका में है।",
        )}
      >
        {rows.map((r) => (
          <div className="trendWeek" key={r.weekStart}>
            <div className="trendBars">
              <span
                className="createdBar"
                style={{ height: `${(r.created / max) * 100}%` }}
                title={`${date(r.weekStart)}: ${r.created} ${t("created", "दर्ज")}`}
              />
              <span
                className="resolvedBar"
                style={{ height: `${(r.resolved / max) * 100}%` }}
                title={`${date(r.weekStart)}: ${r.resolved} ${t("resolved", "हल")}`}
              />
            </div>
            <small>{date(r.weekStart)}</small>
          </div>
        ))}
      </div>
      {!rows.some((r) => r.created || r.resolved) && (
        <p className="quiet">
          {t(
            "No activity in these eight weeks.",
            "इन आठ सप्ताह में कोई गतिविधि नहीं।",
          )}
        </p>
      )}
      <details className="chartData">
        <summary>
          {t("View exact weekly counts", "सटीक साप्ताहिक संख्या देखें")}
        </summary>
        <div className="tableScroll">
          <table>
            <caption className="srOnly">
              {t("Weekly report totals, UTC", "साप्ताहिक रिपोर्ट योग, UTC")}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t("Week of", "सप्ताह आरंभ")}</th>
                <th scope="col">{t("Created", "दर्ज")}</th>
                <th scope="col">{t("Resolved", "हल")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.weekStart}>
                  <th scope="row">{date(r.weekStart)}</th>
                  <td>{r.created}</td>
                  <td>{r.resolved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function HotspotMap({ cells, focusCell, onFocusCell }) {
  const container = useRef(),
    map = useRef(),
    layers = useRef();
  const [tilesFailed, setTilesFailed] = useState(false);
  useEffect(() => {
    const m = L.map(container.current, { scrollWheelZoom: false }).setView(
      [22.4, 79],
      4,
    );
    map.current = m;
    layers.current = L.layerGroup().addTo(m);
    const tiles = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      },
    ).addTo(m);
    tiles.on("tileerror", () => setTilesFailed(true));
    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    layers.current.clearLayers();
    const all = [];
    let focusedBounds;
    for (const cell of cells) {
      const { lat, lng } = cell.center;
      const dy = 125 / 111320,
        dx = 125 / (111320 * Math.cos((lat * Math.PI) / 180));
      const box = [
        [lat - dy, lng - dx],
        [lat + dy, lng + dx],
      ];
      if (cell.cellId === focusCell) focusedBounds = box;
      const tip = document.createElement("span");
      tip.textContent = `${cell.total} ${t("reports", "रिपोर्ट")} · ${Object.entries(
        cell.byCategory,
      )
        .map(([c, n]) => `${label(c)} ${n}`)
        .join(", ")}`;
      L.rectangle(box, { color: "#ba691d", weight: 2, fillOpacity: 0.25 })
        .bindTooltip(tip)
        .on("click", () => onFocusCell(cell.cellId))
        .addTo(layers.current);
      all.push(...box);
    }
    if (all.length)
      map.current.fitBounds(focusedBounds || all, {
        padding: [30, 30],
        maxZoom: focusedBounds ? 17 : 15,
        animate: false,
      });
  }, [cells, focusCell, onFocusCell]);
  return (
    <>
      <div
        className="map hotspotMap"
        ref={container}
        role="region"
        aria-label={t("Report hotspot map", "रिपोर्ट समूह नक्शा")}
      />
      {tilesFailed && (
        <p role="status" className="quiet">
          {t(
            "Map tiles unavailable. Report clusters are listed below.",
            "नक्शे की टाइल उपलब्ध नहीं। रिपोर्ट समूह नीचे दिए गए हैं।",
          )}
        </p>
      )}
    </>
  );
}

export default function OfficerInsights() {
  const [revision, refresh] = useState(0);
  const [focusCell, setFocusCell] = useState(null);
  const stats = useData("/officer/insights", revision),
    hotspots = useData("/officer/hotspots", revision);
  const d = stats.data,
    h = hotspots.data;
  return (
    <>
      <Heading title={t("Service overview", "सेवा का विवरण")}>
        <button onClick={() => refresh((v) => v + 1)}>
          {t("Refresh data", "डेटा ताज़ा करें")}
        </button>
      </Heading>
      <OfficerNav active="insights" />
      <Notice state={stats} />
      {d && (
        <>
          <p className="quiet">
            {t(
              "All CivicFix reports, excluding withdrawn. Updated",
              "वापस ली गई रिपोर्ट छोड़कर सभी CivicFix रिपोर्ट। अद्यतन",
            )}{" "}
            {new Date(d.generatedAt).toLocaleString(
              lang === "hi" ? "hi-IN" : "en-IN",
              { timeZone: d.timezone, dateStyle: "medium", timeStyle: "short" },
            )}{" "}
            · {d.timezone}
          </p>
          <OfficerTotals totals={d.totals} />
          <div className="insightGrid">
            <Trend rows={d.trend} />
            <section className="insightPanel">
              <h2>{t("By category", "श्रेणी के अनुसार")}</h2>
              <p className="quiet">
                {t(
                  "Resolution averages cover the last eight weeks.",
                  "औसत समाधान अवधि पिछले आठ सप्ताह के लिए है।",
                )}
              </p>
              <div className="tableScroll">
                <table className="categoryTable">
                  <thead>
                    <tr>
                      <th scope="col">{t("Category", "श्रेणी")}</th>
                      <th scope="col">{t("Open", "खुले")}</th>
                      <th scope="col">{t("Resolved", "हल")}</th>
                      <th scope="col">{t("Avg. days", "औसत दिन")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.byCategory.map((c) => {
                      const average = d.resolutionAverages.find(
                        (a) => a.category === c.category,
                      );
                      return (
                        <tr key={c.category}>
                          <th scope="row">{label(c.category)}</th>
                          <td>{c.open}</td>
                          <td>{c.resolved}</td>
                          <td
                            title={
                              average
                                ? `${average.resolvedCount} ${t("resolutions", "समाधान")}`
                                : undefined
                            }
                          >
                            {average?.averageDays == null
                              ? "—"
                              : average.averageDays.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="evidenceNote">
                {d.totals.resolvedWithoutPhoto ?? "—"}{" "}
                {t(
                  "resolved without an after-photo. A resolution note is required; photos are optional.",
                  "रिपोर्ट बिना समाधान फोटो के हल की गईं। समाधान नोट आवश्यक है; फोटो वैकल्पिक है।",
                )}
              </p>
            </section>
          </div>
        </>
      )}
      <section className="insightPanel hotspotPanel">
        <div className="sectionTitle">
          <h2>{t("Where reports cluster", "जहाँ रिपोर्ट के समूह हैं")}</h2>
          <span className="quiet">
            {t("Officer access only", "केवल अधिकारियों के लिए")}
          </span>
        </div>
        <Notice state={hotspots} />
        {h && (
          <>
            <p className="quiet">
              {t(
                "Approx. 250 m cells · At least two reports per cell · Last eight weeks",
                "लगभग 250 मीटर खंड · प्रति खंड कम से कम दो रिपोर्ट · पिछले आठ सप्ताह",
              )}
            </p>
            <p>
              {h.unmappedCount}{" "}
              {t(
                "reports without a map pin. These remain in the queue and totals.",
                "रिपोर्ट बिना नक्शा पिन के। ये कार्य सूची और कुल संख्या में शामिल हैं।",
              )}
            </p>
            {h.cells.length ? (
              <>
                <button className="mapReset" onClick={() => setFocusCell(null)}>
                  {t("Show all clusters", "सभी समूह देखें")}
                </button>
                <HotspotMap
                  cells={h.cells}
                  focusCell={focusCell}
                  onFocusCell={setFocusCell}
                />
                <details className="chartData">
                  <summary>
                    {t("View cluster counts", "समूह की संख्या देखें")}
                  </summary>
                  <ul className="hotspotList">
                    {h.cells.map((c) => (
                      <li key={c.cellId}>
                        <button
                          className="clusterFocus"
                          aria-pressed={focusCell === c.cellId}
                          onClick={() => setFocusCell(c.cellId)}
                        >
                          {c.center.lat.toFixed(3)}, {c.center.lng.toFixed(3)}
                        </button>
                        <strong>
                          {c.total} {t("reports", "रिपोर्ट")}
                        </strong>
                        <small>
                          {Object.entries(c.byCategory)
                            .map(([k, n]) => `${label(k)} ${n}`)
                            .join(" · ")}
                        </small>
                      </li>
                    ))}
                  </ul>
                </details>
              </>
            ) : (
              <p>
                {t(
                  "No cells with two or more reports in this period.",
                  "इस अवधि में दो या अधिक रिपोर्ट वाला कोई खंड नहीं।",
                )}
              </p>
            )}
          </>
        )}
      </section>
      <p className="quiet">
        {t(
          "Counts represent reports, not verified incidents. Triage uses a configurable demo policy, not an official service commitment.",
          "यह रिपोर्ट की संख्या है, सत्यापित घटनाओं की नहीं। प्राथमिकता डेमो नीति पर आधारित है, आधिकारिक सेवा वादा नहीं।",
        )}
      </p>
    </>
  );
}
