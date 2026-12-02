import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, ChevronRight, Pause, Play, LocateFixed, MapPin } from "lucide-react";
import { Button } from "./components/ui/button";
import globeImage from "./assets/india-globe.webp";
import { publicCaption, validPoint } from "./publicMap";
import { label, t } from "./ui";

const radians = degrees => degrees * Math.PI / 180;
// The fallback image was rendered with this orthographic centre and radius.
function project({ lat, lng }) {
  const a = radians(lat), b = radians(lng - 70), c = radians(20);
  return {
    visible: Math.sin(a) * Math.sin(c) + Math.cos(a) * Math.cos(b) * Math.cos(c) > 0,
    left: 50 + 45.625 * Math.cos(a) * Math.sin(b),
    top: 50 - 45.625 * (Math.sin(a) * Math.cos(c) - Math.cos(a) * Math.cos(b) * Math.sin(c)),
  };
}

export function ReportRadar({ rows }) {
  const reports = useMemo(() => (rows || []).filter(r => r.publicId && validPoint(r.location?.point)), [rows]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [zoomed, setZoomed] = useState(false);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [inspected, inspect] = useState(null);
  const section = useRef(null), host = useRef(null), scene = useRef(null);
  const markers = useRef(new Map());
  const report = reports[index % reports.length];
  const detail = reports.find(r => r.publicId === inspected);
  const caption = detail && publicCaption(detail);

  function focusIndia() {
    setZoomed(true);
  }
  useEffect(() => {
    const element = section.current;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setNear(true);
    }, { rootMargin: "100px" });
    observer.observe(element);
    function scroll() {
      const rect = element.getBoundingClientRect();
      if (scrollY > 0 && rect.top < innerHeight * .85 && rect.bottom > innerHeight * .18) setZoomed(true);
    }
    window.addEventListener("scroll", scroll, { passive: true });
    return () => { observer.disconnect(); window.removeEventListener("scroll", scroll); };
  }, []);
  useEffect(() => {
    if (!near) return;
    let active = true;
    const restore = () => {
      if (!active) return;
      setReady(false);
      for (const { node, point } of markers.current.values()) place(node, project(point));
    };
    function place(node, position) {
      node.style.left = position.left + "%";
      node.style.top = position.top + "%";
      node.hidden = !position.visible;
    }
    import("./globeScene").then(({ mountGlobe }) => {
      if (!active) return;
      scene.current = mountGlobe(host.current, restore, transform => {
        for (const { node, point } of markers.current.values()) place(node, transform(point));
      });
      setReady(true);
    }).catch(restore);
    return () => { active = false; scene.current?.dispose(); scene.current = null; };
  }, [near]);
  useEffect(() => { if (ready) scene.current?.redraw(); }, [ready, reports]);
  useEffect(() => { if (zoomed && ready) scene.current?.recenter(); }, [zoomed, ready]);
  useEffect(() => {
    if (!playing || inspected || reports.length < 2) return;
    const timer = setInterval(() => { if (!document.hidden) setIndex(i => i + 1); }, 5500);
    return () => clearInterval(timer);
  }, [playing, inspected, reports.length]);
  function select(r, i) {
    inspect(r.publicId);
    setIndex(i);
  }
  return <section ref={section} className={"radar" + (zoomed ? " zoomed" : "")}
    aria-label={t("Report locations", "रिपोर्ट के स्थान")}
    onPointerEnter={e => { if (e.pointerType !== "touch") focusIndia(); }}
    onFocus={focusIndia} onKeyDown={e => { if (e.key === "Escape") inspect(null); }}>
    <div className="radarHead">
      <span><MapPin size={14}/>{t("Report locations", "रिपोर्ट के स्थान")}</span>
      <Button variant="ghost" aria-label={t("Recenter map", "मानचित्र फिर से केंद्रित करें")} onClick={() => {
        scene.current?.recenter(); setZoomed(v => !v); inspect(null);
      }}><LocateFixed size={17}/></Button>
    </div>
    <div className="orbitField" onPointerDown={e => {
      focusIndia(); if (!e.target.closest("button")) inspect(null);
    }}>
      <div className="orbitalTrack" aria-hidden="true"/>
      <div className="sphere">
        <img src={globeImage} width="600" height="600" alt={t("Globe centred on India", "भारत पर केंद्रित ग्लोब")}/>
        <div ref={host} className={"globeCanvas" + (ready ? " ready" : "")} tabIndex={ready ? 0 : -1}
          role="img" aria-label={t("Globe. Use arrow keys to rotate.", "ग्लोब। घुमाने के लिए तीर कुंजियाँ दबाएँ।")}
          onKeyDown={e => {
            if (ready && ["ArrowLeft","ArrowRight"].includes(e.key)) {
              e.preventDefault(); scene.current?.turn(e.key === "ArrowLeft" ? -1 : 1);
            }
          }}/>
        {reports.map((r, i) => {
          const position = project(r.location.point);
          return <button key={r.publicId} type="button" className={"reportPin" + (report === r ? " selected" : "")}
            ref={node => { if (node) markers.current.set(r.publicId, { node, point: r.location.point }); else markers.current.delete(r.publicId); }}
            style={{left: position.left + "%", top: position.top + "%"}} hidden={!position.visible}
            aria-label={label(r.category) + " · " + publicCaption(r).location}
            aria-describedby={inspected === r.publicId ? "globe-report-tip" : undefined}
            onPointerEnter={e => { if (e.pointerType !== "touch") select(r, i); }}
            onPointerLeave={e => { if (e.pointerType !== "touch" && document.activeElement !== e.currentTarget) inspect(null); }}
            onFocus={() => select(r, i)} onBlur={() => inspect(null)} onClick={() => select(r, i)}/>;
        })}
      </div>
    </div>
    <div className="radarFeed">
      {caption && <div className="globeTip" id="globe-report-tip" role="tooltip">
        <strong>{caption.name}</strong><p>{caption.description}</p><small><MapPin size={13}/> {caption.location}</small>
      </div>}
      {report ? <a className="signalLink" href={"/reports/" + encodeURIComponent(report.publicId)} onFocus={() => setPlaying(false)}>
        <span className="signalNumber">{report.publicId}</span><strong>{label(report.category)} <span>· {publicCaption(report).location}</span></strong><ArrowUpRight size={15}/>
      </a> : <span>{t("No mapped reports", "मानचित्र पर कोई रिपोर्ट नहीं")}</span>}
      <div className="radarControls">
        <Button variant="ghost" disabled={!reports.length} aria-pressed={!playing}
          aria-label={playing ? t("Pause reports", "रिपोर्ट रोकें") : t("Play reports", "रिपोर्ट चलाएँ")}
          onClick={() => { inspect(null); setPlaying(v => !v); }}>{playing ? <Pause size={15}/> : <Play size={15}/>}</Button>
        <Button variant="ghost" disabled={reports.length < 2} aria-label={t("Next report", "अगली रिपोर्ट")}
          onClick={() => { const next = (index + 1) % reports.length; select(reports[next], next); setPlaying(false); }}><ChevronRight size={18}/></Button>
      </div>
    </div>
  </section>;
}
