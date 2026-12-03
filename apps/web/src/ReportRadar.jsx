import {useLocale} from "./state/hooks.js";
import {Link,navigate} from "./navigation.jsx";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowUpRight, Pause, Play, LocateFixed, MapPin, UserRound } from "lucide-react";
import { Button } from "./components/ui/button.jsx";
import globeImage from "./assets/india-globe.webp";
import lightGlobeImage from "./assets/india-light.webp";
import { publicCaption, validPoint } from "./publicMap.js";
import { Badge, label, t } from "./ui.jsx";

const systemDark = matchMedia("(prefers-color-scheme: dark)");
function darkTheme() {
  const preference = document.documentElement.dataset.theme;
  return preference ? preference === "dark" : systemDark.matches;
}
function subscribeTheme(update) {
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  systemDark.addEventListener("change", update);
  return () => {
    observer.disconnect();
    systemDark.removeEventListener("change", update);
  };
}

const radians = degrees => degrees * Math.PI / 180;
// The fallback image was rendered with this orthographic centre and radius.
function project({ lat, lng }) {
  const a = radians(lat), b = radians(lng - 70), c = radians(20);
  return {
    visible: Math.sin(a) * Math.sin(c) + Math.cos(a) * Math.cos(b) * Math.cos(c) > 0,
    left: 50 + 31.9375 * Math.cos(a) * Math.sin(b),
    top: 50 - 31.9375 * (Math.sin(a) * Math.cos(c) - Math.cos(a) * Math.cos(b) * Math.sin(c)),
  };
}

export function ReportRadar({ rows, loading = false, error = null, onRetry }) {
  useLocale();
  const dark = useSyncExternalStore(subscribeTheme, darkTheme);
  const reports = useMemo(() => (rows || []).filter(r => r.publicId && validPoint(r.location?.point)), [rows]);
  const [selected, setSelected] = useState(null);
  const [paused, setPaused] = useState(false);
  const [posterReady, setPosterReady] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [unavailable,setUnavailable]=useState(false);
  const [attempt,retryScene]=useState(0);
  const [inspected, inspect] = useState(null);
  const section = useRef(null), host = useRef(null), scene = useRef(null);
  const markers = useRef(new Map());
  const tip = useRef(null);
  const report = reports.find(r => r.publicId === selected) || reports[0];
  const detail = reports.find(r => r.publicId === inspected);
  const caption = detail && publicCaption(detail);

  function resetView() {
    setZoomed(false);
    inspect(null);
  }
  useEffect(() => {
    const element = section.current;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setNear(true);
      else resetView();
    });
    observer.observe(element);
    // Touch users enter the close view by scrolling into the globe.
    function scroll() {
      if (matchMedia("(hover: hover)").matches) return;
      const rect = element.getBoundingClientRect();
      if (rect.top < innerHeight * .7 && rect.bottom > innerHeight * .3) setZoomed(true);
    }
    window.addEventListener("scroll", scroll, { passive: true });
    return () => { observer.disconnect(); window.removeEventListener("scroll", scroll); };
  }, []);
  useEffect(() => {
    if (!near) return;
    let active = true, failed = false;
    setUnavailable(false);
    setPosterReady(false);
    const restore = () => {
      if (!active || failed) return;
      failed = true;
      clearTimeout(timeout);
      setReady(false);
      setUnavailable(true);
      for (const { node, point } of markers.current.values()) place(node, project(point));
    };
    function place(node, position) {
      node.style.left = position.left + "%";
      node.style.top = position.top + "%";
      node.hidden = !position.visible;
    }
    const timeout = setTimeout(restore, 10000);
    import("./globeScene.js").then(({ mountGlobe }) => {
      if (!active || failed) return;
      scene.current = mountGlobe(host.current, restore, transform => {
        for (const { node, point } of markers.current.values()) place(node, transform(point));
      }, () => { clearTimeout(timeout); if (active && !failed) setReady(true); }, darkTheme());
    }).catch(restore);
    return () => { active = false; clearTimeout(timeout); scene.current?.dispose(); scene.current = null; };
  }, [near,attempt]);
  useEffect(() => { if (ready) scene.current?.applyPalette(dark); }, [ready, dark]);
  useEffect(() => { if (ready) scene.current?.redraw(); }, [ready, reports]);
  useEffect(() => { if (ready) scene.current?.setFocused(zoomed); }, [ready, zoomed]);

  useLayoutEffect(() => {
    const anchor = markers.current.get(inspected)?.node;
    const popup = tip.current;
    if (!anchor || !popup) return;
    let frame;
    function place() {
      const pin = anchor.getBoundingClientRect();
      const area = section.current.getBoundingClientRect();
      const x = pin.left + pin.width / 2 - area.left;
      const y = pin.top + pin.height / 2 - area.top;
      const width = popup.offsetWidth, height = popup.offsetHeight;
      const fitsRight = x + 14 + width <= area.width;
      const fitsLeft = x - 14 >= width;
      const left = fitsRight ? x + 14 : fitsLeft ? x - width - 14 : x - width / 2;
      const top = fitsRight || fitsLeft ? y - 16 : y > height + 14 ? y - height - 14 : y + 14;
      popup.style.left = Math.max(0, Math.min(left, area.width - width)) + "px";
      popup.style.top = Math.max(0, Math.min(top, area.height - height)) + "px";
      frame = requestAnimationFrame(place);
    }
    place();
    return () => cancelAnimationFrame(frame);
  }, [inspected]);

  function select(r) {
    inspect(r.publicId);
    setSelected(r.publicId);
  }
  return <section ref={section} className={"radar" + (zoomed ? " zoomed" : "") + (ready ? " hasScene" : "")}
    aria-label={t("Report locations", "रिपोर्ट के स्थान")}
    onPointerEnter={e => { if (e.pointerType !== "touch") setZoomed(true); }}
    onPointerLeave={e => { if (e.pointerType !== "touch") resetView(); }}
    onFocus={() => setZoomed(true)}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) resetView(); }}
    onKeyDown={e => { if (e.key === "Escape") resetView(); }}>
    <div className="radarHead">
      <span><MapPin size={14}/>{t("Report locations", "रिपोर्ट के स्थान")}</span>
      <div className="radarActions">
        {reports.length > 0 && <button type="button" onClick={() => setPaused(!paused)}
          aria-label={paused ? t("Resume report feed", "रिपोर्ट फ़ीड चलाएँ") : t("Pause report feed", "रिपोर्ट फ़ीड रोकें")}>
          {paused ? <Play size={15}/> : <Pause size={15}/>}
        </button>}
      <Button variant="ghost" aria-label={unavailable ? t("Retry interactive map","इंटरैक्टिव नक्शा फिर लोड करें") : t("Recenter map", "मानचित्र फिर से केंद्रित करें")} onClick={() => {
        resetView(); scene.current?.setFocused(false);
        if(unavailable)retryScene(value=>value+1);
      }}><LocateFixed size={17}/></Button>
      </div>
    </div>
    <div className="orbitField" onPointerDown={e => {
      setZoomed(true); if (!e.target.closest("button")) inspect(null);
    }}>
      {reports.length > 0 && <div className={"reportStreams" + (paused ? " paused" : "")} aria-hidden="true">
        {[0, 1, 2].map(lane => {
          const group = reports.filter((_, index) => index % 3 === lane);
          const entries = group.length ? group : reports;
          const cards = Array.from({length: Math.max(4, entries.length)}, (_, i) => entries[i % entries.length]);
          return <div className="streamLane" key={lane}>
            {[0, 1].map(copy => <div className="streamGroup" key={copy}>
              {cards.map((r, i) => {
                const caption = publicCaption(r);
                return <div className="streamCard" key={i}>
                  <small>{r.publicId} · {label(r.category)}</small>
                  <strong>{caption.description}</strong>
                  <span><MapPin size={11}/>{caption.location}</span>
                </div>;
              })}
            </div>)}
          </div>;
        })}
      </div>}
      {!reports.length && <div className="reportStreams streamPlaceholders" aria-hidden="true">{loading&&[0,1,2].map(lane=><div className="streamPlaceholder" key={lane}><i/><i/><i/></div>)}</div>}
      <div className="sphere" aria-busy={!ready&&!unavailable}>
        {!ready&&!unavailable && <div className="globeSkeleton"><span>{t("Preparing map…","नक्शा तैयार हो रहा है…")}</span></div>}
        {unavailable && <img className="staticGlobe" onLoad={() => setPosterReady(true)} src={dark ? globeImage : lightGlobeImage} width="600" height="600" alt={t("Static globe centred on India", "भारत पर केंद्रित स्थिर ग्लोब")}/>}
        <div ref={host} className={"globeCanvas" + (ready ? " ready" : "")} tabIndex={ready ? 0 : -1}
          role="img" aria-label={t("Globe. Use arrow keys to rotate.", "ग्लोब। घुमाने के लिए तीर कुंजियाँ दबाएँ।")}
          onKeyDown={e => {
            if (ready && ["ArrowLeft","ArrowRight"].includes(e.key)) {
              e.preventDefault(); scene.current?.turn(e.key === "ArrowLeft" ? -1 : 1);
            }
          }}/>
        {(ready || (unavailable && posterReady)) && reports.map(r => {
          const position = project(r.location.point);
          return <button key={r.publicId} type="button" className={"reportPin" + (report === r ? " selected" : "")}
            ref={node => { if (node) markers.current.set(r.publicId, { node, point: r.location.point }); else markers.current.delete(r.publicId); }}
            style={{left: position.left + "%", top: position.top + "%"}} hidden={!position.visible}
            aria-label={label(r.category) + " · " + publicCaption(r).location}
            aria-describedby={inspected === r.publicId ? "globe-report-tip" : undefined}
            onPointerEnter={e => { if (e.pointerType !== "touch") select(r); }}
            onPointerLeave={e => { if (e.pointerType !== "touch" && document.activeElement !== e.currentTarget) inspect(null); }}
            onFocus={() => select(r)} onBlur={() => inspect(null)} onClick={() => select(r)}/>;
        })}
      </div>
    </div>
    {caption && <div ref={tip} className="globeTip" id="globe-report-tip" role="tooltip">
        <div className="tipHeading"><strong>{label(detail.category)}</strong><Badge value={detail.status}/></div>
        <p>{caption.description}</p>
        <small><MapPin size={13}/> {caption.location}</small>
        <small><UserRound size={13}/> {caption.name}</small>
      </div>}
    <div className="radarFeed">
      {report ? <Link className="signalLink" href={"/reports/" + encodeURIComponent(report.publicId)}>
        <span className="signalNumber">{report.publicId}</span><strong>{label(report.category)} <span>· {publicCaption(report).location}</span></strong><ArrowUpRight size={15}/>
      </Link> : loading ? <span role="status">{t("Loading reports…","रिपोर्ट लोड हो रही हैं…")}</span> : error ? <span role="status">{t("Reports unavailable.","रिपोर्ट उपलब्ध नहीं हैं।")} <button onClick={onRetry}>{t("Retry","फिर प्रयास करें")}</button></span> : <span>{t("No mapped reports", "मानचित्र पर कोई रिपोर्ट नहीं")}</span>}

    </div>
  </section>;
}
