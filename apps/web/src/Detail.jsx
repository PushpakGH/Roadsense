import React, { useState } from "react";
import { ArrowLeft, MapPin, Clock, CheckCircle2 } from "lucide-react";
import { api, demo } from "./data";
import { Heading, Badge, Notice, useData, label, date, t } from "./ui";
import { ReportForm } from "./Forms";
import CityMap from "./CityMap";
import { Comparison } from "./Extras";
export default function Detail({ id, scope, user }) {
  const [rev, refresh] = useState(0),
    [edit, setEdit] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const path =
    scope === "mine"
      ? "/me/reports/"
      : scope === "officer"
        ? "/officer/reports/"
        : "/reports/";
  const state = useData(path + id, rev),
    officers = useData(scope === "officer" ? "/officer/officers" : null),
    r = state.data;
  async function act(action, extra = {}) {
    setBusy(true);
    setError("");
    try {
      let body = extra;
      if (body instanceof FormData) body.set("version", r.version);
      else body = { ...body, version: r.version };
      await api(path + id + "/" + action, "POST", body);
      refresh(rev + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!r) return <Notice state={state} />;
  if (edit) return <ReportForm existing={r} />;
  return (
    <>
      <a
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
      </a>
      <Heading title={label(r.category)}>
        <Badge value={r.status} />
      </Heading>
      <p className="quiet">
        {r.publicId} · {date(r.createdAt)}
      </p>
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
          {r.photos?.original && (
            <figure>
              <img
                className="evidence"
                src={r.photos.original}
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
              <Comparison before={r.photos?.original} after={r.photos?.after} />
              {r.photos?.after && (
                <figure>
                  <img
                    className="evidence"
                    src={r.photos.after}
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
                <strong>
                  {event.status ? label(event.status) : t("Update", "अपडेट")}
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
          {scope === "mine" && r.status === "submitted" && (
            <div className="actionStack">
              <button onClick={() => setEdit(true)}>
                {t("Edit report", "रिपोर्ट बदलें")}
              </button>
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
            </div>
          )}
          {scope === "officer" && (
            <div className="actionStack">
              {r.status === "submitted" && (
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
                          {o.name || o.displayName}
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
              {r.assignee === user?.id && r.status === "assigned" && (
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => act("start")}
                >
                  {t("Start work", "कार्य शुरू करें")}
                </button>
              )}
              {r.assignee === user?.id && r.status === "in_progress" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act("resolve", new FormData(e.currentTarget));
                  }}
                >
                  <label>
                    {t("Resolution note", "समाधान विवरण")}
                    <textarea name="note" required maxLength={2000} />
                  </label>
                  <label>
                    {t("After photo (optional)", "बाद की फोटो (वैकल्पिक)")}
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
              {((!r.assignee && r.status === "submitted") ||
                r.assignee === user?.id) && (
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
