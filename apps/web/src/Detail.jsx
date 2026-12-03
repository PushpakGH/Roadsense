import {useApiMutation,useLocale} from "./state/hooks.js";
import {Link,navigate} from "./navigation.jsx";
import React, { useState,lazy } from "react";
import { ArrowLeft, MapPin, Clock, CheckCircle2 } from "lucide-react";
import { PHOTO_MAX_BYTES, api, errorText, photoUrl } from "./data.js";
import { Heading, Badge, Notice, useData, label, date, t } from "./ui.jsx";
const ReportForm=lazy(()=>import('./Forms.jsx').then(m=>({default:m.ReportForm})));
import CityMap from "./CityMap.jsx";
import { Comparison } from "./Extras.jsx";
function ReopenReport({ report, busy, enabled, onSubmit }) {
  const [open, show] = useState(false), [reason, setReason] = useState('');
  return <div className="reopenForm">
    <h3>{t('Is the issue still there?', 'क्या समस्या अभी भी है?')}</h3>
    {enabled ? <>
      <p className="quiet">{t('You can reopen this report within seven days of resolution. It returns to the assigned officer.', 'समाधान के सात दिनों के भीतर रिपोर्ट फिर खोल सकते हैं। यह उसी अधिकारी को वापस जाएगी।')}</p>
      {!open ? <button onClick={()=>show(true)}>{t('Not fixed', 'समस्या बनी हुई है')}</button> : <form onSubmit={e=>{e.preventDefault();onSubmit(reason.trim());}}>
        <label>{t('What is still wrong?', 'कौन सी समस्या अभी भी है?')}<textarea value={reason} onChange={e=>setReason(e.target.value)} minLength={10} maxLength={2000} required rows={4}/></label>
        <p className="quiet">{t('Use at least 10 characters. Keep phone numbers and other personal details out of the public update.', 'कम से कम 10 अक्षर लिखें। सार्वजनिक अपडेट में फोन नंबर और निजी विवरण न लिखें।')}</p>
        <button className="primary" disabled={busy || reason.trim().length < 10}>{busy ? t('Reopening…', 'फिर खोल रहे हैं…') : t('Reopen report', 'रिपोर्ट फिर खोलें')}</button>
      </form>}
    </> : <p className="quiet">{t('The seven-day reopen window is closed or this resolution has no assigned officer.', 'सात दिन की अवधि समाप्त हो गई है या इस समाधान पर अधिकारी आवंटित नहीं है।')}</p>}
  </div>;
}
export default function Detail({ id, scope, user }) {
  const mutation=useApiMutation();
  const [edit, setEdit] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const path =
    scope === "mine"
      ? "/me/reports/"
      : scope === "officer"
        ? "/officer/reports/"
        : "/reports/";
  // Background refresh keeps the loaded report (and any unsaved note) mounted.
  const state = useData(path + id,{refetchInterval:30000}),
    officers = useData(scope === "officer" ? "/officer/officers" : null),
    r = state.data,
    can = (action) => r?.allowedActions?.includes(action),
    original = photoUrl(r?.photos?.original),
    after = photoUrl(r?.photos?.after);
  async function act(action, extra = {}) {
    setBusy(true);
    setError("");
    try {
      let body = extra;
      if (body instanceof FormData) body.set("version", r.version);
      else body = { ...body, version: r.version };
      await mutation.mutateAsync({path:path+id+"/"+action,body});
      // The shared mutation lifecycle invalidates report/list/insight queries.
    } catch (e) {
      setError(errorText(e));
      // Stale version or status: reload the report so the controls match the server.
      if (e.status === 409) await state.refetch({cancelRefetch:false});
    } finally {
      setBusy(false);
    }
  }
  if (!r) return <Notice state={state} />;
  if (edit) return <ReportForm existing={r} onSaved={()=>setEdit(false)} />;
  return (
    <>
      <Link
        className="back"
        href={
          scope === "mine"
            ? "/my-reports"
            : scope === "officer"
              ? "/officer/reports"
              : "/reports"
        }
      >
        <ArrowLeft size={16} />
        {t("Back to reports", "रिपोर्ट पर वापस")}
      </Link>
      <Heading title={label(r.category)}>
        <Badge value={r.status} />
      </Heading>
      <p className="quiet">
        {r.publicId} · {date(r.createdAt)}
      </p>
      {scope==='mine'&&r.publication?.withheldReason==='officer_review'&&<p className="publicationNotice" role="status">{t('This report is temporarily hidden from public view for officer review. Your report and progress remain available here.','यह रिपोर्ट अधिकारी की समीक्षा के लिए सार्वजनिक दृश्य से अस्थायी रूप से छिपी है। रिपोर्ट और प्रगति यहाँ उपलब्ध हैं।')}</p>}
      <div className="detailGrid">
        <section>
          <h2>{t("The report", "रिपोर्ट")}</h2>
          <p className="description">{r.description}</p>
          <p>
            <MapPin size={16} />{" "}
            {r.location?.label || t("Unknown location", "स्थान अज्ञात")}
          </p>
          {r.location?.point && (
            <div className="smallMap">
              <CityMap point={r.location.point} />
            </div>
          )}
          {original && (
            <figure>
              <img
                className="evidence"
                decoding="async"
                src={original}
                alt={t("Original issue", "समस्या की फोटो")}
              />
              <figcaption>{t("Before", "पहले")}</figcaption>
            </figure>
          )}
          {r.resolution && (
            <div className="resolution">
              <CheckCircle2 />
              <h2>{t("Resolution recorded", "समाधान दर्ज")}</h2>
              <p>{r.resolution.note}</p>
              {r.resolution.hasAfterPhoto === false && <p className="evidenceNote">{t('Resolved without photo proof. The officer supplied a resolution note.', 'फोटो प्रमाण के बिना हल किया गया। अधिकारी ने समाधान नोट दिया है।')}</p>}
              {r.resolution.hasAfterPhoto && !after && <p className="quiet">{t('An after-photo was recorded and is not published here.', 'समाधान फोटो दर्ज है और यहाँ प्रकाशित नहीं है।')}</p>}
              <Comparison before={original} after={after} />
              {after && (
                <figure>
                  <img
                    className="evidence"
                decoding="async"
                    src={after}
                    alt={t("After resolution", "समाधान के बाद")}
                  />
                  <figcaption>{t("After", "बाद में")}</figcaption>
                </figure>
              )}
            </div>
          )}
        </section>
        <section>
          <h2>{t("Progress", "प्रगति")}</h2>
          <ol className="timeline">
            {r.timeline?.map((event, i) => (
              <li key={event.eventId || i}>
                <span className="timelineMark" />
                {event.kind === 'reopened' && <span className="eventKind">{t('Reopened · Resident says not fixed', 'फिर खोली गई · निवासी के अनुसार समस्या बनी है')}</span>}
                <strong>
                  {event.status
                    ? label(event.status)
                    : event.kind === "edited"
                      ? t("Report edited", "रिपोर्ट बदली गई")
                      : t("Update", "अपडेट")}
                </strong>
                <small>{date(event.at)}</small>
                {event.note && <p>{event.note}</p>}
              </li>
            ))}
          </ol>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {scope === "mine" && (can("edit") || can("withdraw")) && (
            <div className="actionStack">
              {can("edit") && (
                <button onClick={() => setEdit(true)}>
                  {t("Edit report", "रिपोर्ट बदलें")}
                </button>
              )}
              {can("withdraw") && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          "Withdraw this report? It will be hidden from public view.",
                          "रिपोर्ट वापस लें? यह सार्वजनिक नहीं दिखेगी।",
                        ),
                      )
                    )
                      act("withdraw");
                  }}
                >
                  {t("Withdraw report", "रिपोर्ट वापस लें")}
                </button>
              )}
            </div>
          )}
          {scope === 'mine' && r.status === 'resolved' && <ReopenReport report={r} busy={busy} enabled={can('reopen')} onSubmit={reason=>act('reopen',{reason})}/>}
          {scope === "officer" && (
            <div className="actionStack">
              {can('publication')&&<form className="publicationReview" onSubmit={e=>{e.preventDefault();act('publication',{hidden:!r.moderation?.hidden,reason:new FormData(e.currentTarget).get('reason')});}}>
                <h3>{t('Public visibility','सार्वजनिक दृश्यता')}</h3><p className="quiet">{r.moderation?.hidden?t('Withheld for review. The repair workflow remains active.','समीक्षा के लिए छिपी है। कार्य प्रवाह सक्रिय है।'):t('Withhold sensitive or disputed content while you review it. This does not mark the issue resolved.','समीक्षा के दौरान संवेदनशील या विवादित सामग्री छिपाएँ। इससे समस्या हल चिह्नित नहीं होगी।')}</p>
                {r.moderation?.reason&&<p className="quiet">{t('Previous officer-only reason: ','पूर्व केवल-अधिकारी कारण: ')}{r.moderation.reason}</p>}
                <label>{t('Officer-only review reason','केवल अधिकारी के लिए समीक्षा कारण')}<textarea name="reason" minLength={10} maxLength={2000} required rows={3}/></label>
                <button disabled={busy}>{r.moderation?.hidden?t('Restore screened publication','जाँची गई सार्वजनिक दृश्यता बहाल करें'):t('Withhold from public view','सार्वजनिक दृश्य से छिपाएँ')}</button>
              </form>}
              {can("assign") && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act("assign", {
                      assigneeId: new FormData(e.currentTarget).get(
                        "assigneeId",
                      ),
                    });
                  }}
                >
                  <label>
                    {t("Assign officer", "अधिकारी चुनें")}
                    <select name="assigneeId">
                      {officers.data?.items?.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.displayName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="primary" disabled={busy || !officers.data}>
                    {" "}
                    {t("Assign report", "रिपोर्ट आवंटित करें")}
                  </button>
                </form>
              )}
              {can("start") && (
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => act("start")}
                >
                  {t("Start work", "कार्य शुरू करें")}
                </button>
              )}
              {can("resolve") && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    // An untouched file input still posts an empty part; drop it.
                    if (!form.get("photo")?.size) form.delete("photo");
                    const photo = form.get("photo");
                    if (photo && (photo.size > PHOTO_MAX_BYTES || !["image/jpeg","image/png"].includes(photo.type))) {
                      setError(t("Choose a JPEG or PNG under 4 MB.", "4 MB से छोटी JPEG या PNG चुनें।"));
                      return;
                    }
                    act("resolve", form);
                  }}
                >
                  <label>
                    {t("Resolution note", "समाधान विवरण")}
                    <textarea name="note" required maxLength={2000} />
                  </label>
                  <label>
                    {t("After photo (optional, up to 4 MB)", "बाद की फोटो (वैकल्पिक, अधिकतम 4 MB)")}
                    <input
                      name="photo"
                      type="file"
                      accept="image/jpeg,image/png"
                    />
                  </label>
                  <label className="check">
                    <input
                      name="photoPublishable"
                      type="checkbox"
                      value="true"
                    />
                    {t("Safe to publish", "सार्वजनिक साझा करने योग्य")}
                  </label>
                  <button disabled={busy} className="primary">
                    {t("Mark resolved", "समाधान दर्ज करें")}
                  </button>
                </form>
              )}
              {can("note") && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act("notes", {
                      note: new FormData(e.currentTarget).get("note"),
                    });
                  }}
                >
                  <label>
                    {t("Public update", "सार्वजनिक अपडेट")}
                    <textarea name="note" required maxLength={2000} />
                  </label>
                  <button disabled={busy}>{t("Add update", "अपडेट जोड़ें")}</button>
                </form>
              )}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
