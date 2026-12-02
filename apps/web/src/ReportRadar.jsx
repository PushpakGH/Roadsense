import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, ChevronRight, Globe2, Pause, Play, Radio } from "lucide-react";
import { announce } from "@ui-sdk/core";
import { Button } from "./components/ui/button";
import globeImage from "./assets/india-globe.webp";
import { demo } from "./data";
import { label, t } from "./ui";

const radians = degrees => degrees * Math.PI / 180;
function project({ lat, lng }) {
  const a = radians(lat), b = radians(lng - 70), c = radians(20);
  const z = Math.sin(a) * Math.sin(c) + Math.cos(a) * Math.cos(b) * Math.cos(c);
  if (z <= 0) return null;
  return {
    left: (50 + 45.625 * Math.cos(a) * Math.sin(b)) + "%",
    top: (50 - 45.625 * (Math.sin(a) * Math.cos(c) - Math.cos(a) * Math.cos(b) * Math.sin(c))) + "%",
  };
}

export function ReportRadar({ rows }) {
  const reports = useMemo(() => (rows || []).filter(({ location, publicId }) => {
    const p = location?.point;
    return publicId && Number.isFinite(p?.lat) && Math.abs(p.lat) <= 90 &&
      Number.isFinite(p.lng) && Math.abs(p.lng) <= 180;
  }), [rows]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [interactive, setInteractive] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [ready, setReady] = useState(false);
  const host = useRef(null), scene = useRef(null);
  const report = reports[index % reports.length];
  const marker = report && project(report.location.point);
  useEffect(() => {
    if (!playing || reports.length < 2) return;
    const timer = setInterval(() => {
      if (!document.hidden) setIndex(i => i + 1);
    }, 5500);
    return () => clearInterval(timer);
  }, [playing, reports.length]);
  useEffect(() => {
    if (!interactive) return;
    let active = true;
    function fallback() {
      if (active) {
        setUnavailable(true);
        setInteractive(false);
        announce(t("3D unavailable. Showing the India view.", "3D उपलब्ध नहीं है। भारत का दृश्य दिखाया जा रहा है।"));
      }
    }
    import("./globeScene").then(({ mountGlobe }) => {
      if (!active) return;
      scene.current = mountGlobe(host.current, fallback);
      setReady(true);
    }).catch(fallback);
    return () => {
      active = false;
      scene.current?.dispose();
      scene.current = null;
      setReady(false);
    };
  }, [interactive]);
  useEffect(() => {
    if (ready) scene.current?.update(reports.map(r => r.location.point), report?.location.point, playing);
  }, [ready, reports, report, playing]);
  return <section className="radar" aria-label={t("India report radar", "भारत रिपोर्ट रडार")}>
    <div className="radarHead">
      <span><Radio size={15} />{demo ? t("Demo radar", "डेमो रडार") : t("Report radar", "रिपोर्ट रडार")}</span>
      <Button variant="ghost" disabled={unavailable} aria-pressed={interactive} onClick={() => setInteractive(v => !v)}>
        <Globe2 size={14}/>{interactive ? t("Reset view", "दृश्य रीसेट करें") : unavailable ? t("India view", "भारत दृश्य") : t("Rotate in 3D", "3D में घुमाएँ")}
      </Button>
    </div>
    <div className="orbitField">
      <div className="orbitalTrack" aria-hidden="true" />
      <div className="sphere">
        <img src={globeImage} width="600" height="600" alt={t("Globe centred on India, highlighted in saffron", "भारत पर केंद्रित ग्लोब, भारत केसरिया रंग में")} />
        {!ready && reports.map(r => {
          const position = project(r.location.point);
          return position && <i key={r.publicId} aria-hidden="true" className="radarDot" style={position}/>;
        })}
        {!ready && marker && <i className={"radarPin" + (playing ? " sweeping" : "")} style={marker} aria-hidden="true"/>}
        <div ref={host} className={"globeCanvas" + (ready ? " ready" : "")} tabIndex={ready ? 0 : -1}
          role="img" aria-label={t("Interactive globe. Drag or use left and right arrow keys to rotate.", "ग्लोब घुमाने के लिए खींचें या तीर कुंजियाँ दबाएँ।")}
          onKeyDown={e => {
            if (ready && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
              e.preventDefault();
              scene.current?.turn(e.key === "ArrowLeft" ? -1 : 1);
            }
          }}/>
      </div>
      {interactive && !ready && <span className="globeLoading" role="status">{t("Loading 3D…", "3D लोड हो रहा है…")}</span>}
    </div>
    <div className="radarFeed">
      {report ? <a href={"/reports/" + encodeURIComponent(report.publicId)} className="signalLink" onFocus={() => setPlaying(false)}>
        <span className="signalNumber">{report.publicId}</span>
        <strong>{label(report.category)} <span>· {report.location.label || t("Approximate area", "अनुमानित क्षेत्र")}</span></strong>
        <ArrowUpRight size={15}/>
      </a> : <span>{t("No mapped reports", "मानचित्र पर कोई रिपोर्ट नहीं")}</span>}
      <div className="radarControls">
        <Button variant="ghost" disabled={!reports.length} aria-pressed={!playing}
          aria-label={playing ? t("Pause radar", "रडार रोकें") : t("Play radar", "रडार चलाएँ")}
          onClick={() => setPlaying(v => !v)}>{playing ? <Pause size={15}/> : <Play size={15}/>}</Button>
        <Button variant="ghost" disabled={reports.length < 2} aria-label={t("Next report", "अगली रिपोर्ट")}
          onClick={() => { setIndex(i => i + 1); setPlaying(false); }}><ChevronRight size={18}/></Button>
      </div>
    </div>
  </section>;
}
