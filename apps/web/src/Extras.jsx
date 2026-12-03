import {Bell} from "lucide-react";
import {useApiMutation,useLocale} from "./state/hooks.js";
import {Link,navigate} from "./navigation.jsx";
import React, { useState, useEffect, useRef, useId } from "react";
import { api, errorText } from "./data.js";
import { useData, Notice, label, date, t } from "./ui.jsx";

export function Nearby({ category, point }) {
  const mutation=useApiMutation();
  const [error, setError] = useState("");
  const state = useData(
    point
      ? "/me/reports/nearby?" +
          new URLSearchParams({ category, lat: point.lat, lng: point.lng })
      : null,
  );
  if (!point) return null;
  async function confirm(publicId) {
    try {
      await mutation.mutateAsync({path:"/me/confirmations/"+publicId,method:"PUT"});
      // Shared invalidation refreshes nearby suggestions and confirmation counts.
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <aside className="nearby">
      <h3>{t("Already reported nearby?", "आसपास पहले दर्ज है?")}</h3>
      <Notice state={state} />
      {error && <p role="alert">{error}</p>}
      {state.data?.items?.length === 0 && (
        <p>
          {t(
            "No nearby reports in this category.",
            "इस श्रेणी की कोई रिपोर्ट आसपास नहीं है।",
          )}
        </p>
      )}
      {state.data?.items?.map((r) => (
        <div key={r.publicId}>
          <Link target="_blank" rel="noreferrer" href={"/reports/" + r.publicId}>
            {r.publicId} · {label(r.category)} ↗
          </Link>
          <button
            type="button"
            disabled={r.confirmedByMe}
            onClick={() => confirm(r.publicId)}
          >
            {r.confirmedByMe
              ? t("Confirmed", "पुष्टि हुई")
              : t("I see this too", "यह समस्या मैंने भी देखी")}
          </button>
        </div>
      ))}
    </aside>
  );
}

export function Notifications({ officer = false }) {
  const mutation=useApiMutation();
  const [open, setOpen] = useState(false);
  const anchor=useRef(null),panelId=useId();
  useEffect(()=>{const close=e=>{if(!anchor.current?.contains(e.target))setOpen(false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[]);
  const prefix = officer ? '/officer' : '/me';
  const state = useData(prefix + "/notifications",{refetchInterval:30000});
  async function read(item) {
    try {
      await mutation.mutateAsync({path:prefix+"/notifications/read",body:{eventIds:[item.eventId]}});
      setOpen(false); await navigate((officer ? "/officer/reports/" : "/my-reports/")+item.report.id);
    } catch {
      void state.refetch();
    }
  }
  return (
    <div ref={anchor} onKeyDown={event=>{if(event.key==='Escape'){setOpen(false);anchor.current.querySelector('button').focus();}}}>
      <button className="notificationToggle" aria-label={t("Updates","अपडेट")+" "+(state.data?.unreadCount||0)} title={t("Updates","अपडेट")} aria-controls={panelId} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Bell size={18} aria-hidden="true"/>{state.data?.unreadCount>0&&<span className="notificationCount" aria-hidden="true">{state.data.unreadCount>99?'99+':state.data.unreadCount}</span>}
      </button>
      {open && (
        <section className="notificationPanel" id={panelId}>
          <h2>{t("Your updates", "आपके अपडेट")}</h2>
          <Notice state={state} />
          {state.data?.items?.length === 0 && (
            <p>{t("No updates yet.", "अभी कोई अपडेट नहीं।")}</p>
          )}
          {state.data?.items?.map((item) => (
            <button key={item.eventId} onClick={() => read(item)}>
              {item.report.publicId} · {item.kind === 'reopened' ? t('Reopened', 'फिर खोली गई') : label(item.status)} · {date(item.at)}
            </button>
          ))}
        </section>
      )}
    </div>
  );
}

export function Comparison({ before, after }) {
  const [position, setPosition] = useState(50);
  if (!before || !after) return null;
  return (
    <figure>
      <div className="comparison">
        <img src={before} alt={t("Before repair", "समाधान से पहले")} />
        <img
          src={after}
          alt={t("After repair", "समाधान के बाद")}
          style={{ clipPath: "inset(0 0 0 " + position + "%)" }}
        />
      </div>
      <label>
        {t("Compare before and after", "पहले और बाद की तुलना")}
        <input
          type="range"
          min="0"
          max="100"
          value={position}
          onChange={(e) => setPosition(Number(e.target.value))}
        />
      </label>
    </figure>
  );
}
