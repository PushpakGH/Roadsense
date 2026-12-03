import {queryClient,acceptReportResponse} from "./state/queries.js";
import {useApiMutation,useLocale,useSession} from "./state/hooks.js";
import {Link,navigate} from "./navigation.jsx";
import React, { useState,useEffect } from "react";
import { Camera, LocateFixed, ArrowLeft } from "lucide-react";
import { announce } from "@ui-sdk/core";
import { api, categories, errorText, PHOTO_MAX_BYTES } from "./data.js";
import { Heading, label, t } from "./ui.jsx";
import CityMap from "./CityMap.jsx";
import { Nearby } from "./Extras.jsx";
export function ReportForm({ existing, onSaved }) {
  useLocale();
  const mutation=useApiMutation(),session=useSession();
  const [category, setCategory] = useState(existing?.category || "pothole"),
    [point, setPoint] = useState(existing?.location?.point || null),
    [photo, setPhoto] = useState(null),
    [preview, setPreview] = useState(""),
    [error, setError] = useState(""),
    [errorCode, setErrorCode] = useState(""),
    [busy, setBusy] = useState(false),
    [gps, setGps] = useState("");
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
  async function locate() {
    setGps(t("Finding your location…", "स्थान खोज रहे हैं…"));
    if (!navigator.geolocation) {
      setGps(
        t(
          "Location unavailable. Enter a landmark below.",
          "स्थान उपलब्ध नहीं। नीचे पता लिखें।",
        ),
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPoint({ lat: p.coords.latitude, lng: p.coords.longitude });
        setGps(
          t(
            "Approximate location selected. Tap the map to correct it.",
            "अनुमानित स्थान चुना। बदलने के लिए नक्शे पर टैप करें।",
          ),
        );
      },
      () =>
        setGps(
          t(
            "Location was unavailable. Use the map or enter a landmark.",
            "स्थान नहीं मिला। नक्शा या पता इस्तेमाल करें।",
          ),
        ),
      { timeout: 10000 },
    );
  }
  function selectPhoto(e) {
    const file = e.target.files[0];
    setError("");
    if (!file) return;
    if (
      !["image/jpeg", "image/png"].includes(file.type) ||
      file.size > PHOTO_MAX_BYTES
    ) {
      setError(
        t("Choose a JPEG or PNG under 4 MB.", "4 MB से छोटी JPEG या PNG चुनें।"),
      );
      e.target.value = "";
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
  }
  async function submit(e) {
    e.preventDefault();
    if(busy)return;
    const submittedUserId=session.data?.user?.id;
    const withoutPhoto = e.nativeEvent.submitter?.name === "withoutPhoto";
    setError("");
    setErrorCode("");
    setBusy(true);
    const form = new FormData(e.currentTarget);
    form.set("category", category);
    // The category radios are UI-only; the strict API rejects unknown keys.
    form.delete("categoryChoice");
    // The API takes flat location fields: landmark plus lat/lng as a pair.
    const landmark = (form.get("landmark") || "").trim();
    form.delete("landmark");
    // On edit an explicit blank clears the landmark; an absent field would keep it.
    if (existing || landmark) form.set("landmark", landmark);
    if (point) {
      form.set("lat", point.lat);
      form.set("lng", point.lng);
    }
    // Removing a pin on edit: the server only clears the whole location.
    if (existing && !point && existing.location?.point) form.set("clearLocation", "true");
    if (photo && !withoutPhoto) form.set("photo", photo);
    if (existing) form.set("version", existing.version);
    else
      form.set(
        "requestKey",
        sessionStorage.getItem("civicfix.draftKey") || crypto.randomUUID(),
      );
    sessionStorage.setItem("civicfix.draftKey", form.get("requestKey") || "");
    try {
      const data = await mutation.mutateAsync({path:"/me/reports"+(existing?"/"+existing.id:""),method:existing?"PATCH":"POST",body:form});
      if(!acceptReportResponse(queryClient,submittedUserId,data))return;
      announce(t("Report saved", "रिपोर्ट सहेजी गई"));
      sessionStorage.removeItem("civicfix.draftKey");
      if(existing&&onSaved)onSaved();
      else await navigate("/my-reports/" + data.id);
    } catch (e) {
      setError(errorText(e));
      setErrorCode(e.code || "");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Link className="back" href="/my-reports">
        <ArrowLeft size={16} />
        {t("My reports", "मेरी रिपोर्ट")}
      </Link>
      <Heading
        title={
          existing
            ? t("Edit report", "रिपोर्ट बदलें")
            : t("What needs attention?", "किस समस्या पर ध्यान देना है?")
        }
      />
      <p className="quiet">
        {t(
          "A little detail helps the right team take action. Photo and location are optional.",
          "थोड़ा विवरण सही टीम तक मदद पहुँचाता है। फोटो और स्थान वैकल्पिक हैं।",
        )}
      </p>
      <form className="reportForm" onSubmit={submit}>
        <section>
          <fieldset>
            <legend>{t("Choose a category", "श्रेणी चुनें")}</legend>
            <div className="categoryGrid">
              {Object.keys(categories).map((c) => (
                <label
                  className={"category " + (c === category ? "selected" : "")}
                  key={c}
                >
                  <input
                    type="radio"
                    name="categoryChoice"
                    checked={category === c}
                    onChange={() => setCategory(c)}
                  />
                  {label(c)}
                </label>
              ))}
            </div>
          </fieldset>
          <label htmlFor="report-description">{t("Describe the issue", "समस्या का विवरण")}</label>
            <textarea id="report-description"
              name="description"
              rows={4}
              defaultValue={existing?.description}
              required
              minLength={10}
              maxLength={2000}
              placeholder={t(
                "What happened? What should the team look for?",
                "क्या हुआ? टीम को क्या देखना चाहिए?",
              )}
            />
          <p className="quiet">
            {t(
              "Descriptions may be public. Keep phone numbers and personal details out of your report.",
              "विवरण सार्वजनिक हो सकता है। फोन और निजी जानकारी न लिखें।",
            )}
          </p>
          <label className="upload">
            <Camera />
            {t("Add a photo (optional)", "फोटो जोड़ें (वैकल्पिक)")}
            <input
              type="file"
              accept="image/jpeg,image/png"
              onChange={selectPhoto}
            />
          </label>
          <p className="quiet">{t("JPEG or PNG · Up to 4 MB", "JPEG या PNG · अधिकतम 4 MB")}</p>
          {preview && (
            <div>
              <img
                className="evidence"
                src={preview}
                alt={t("Selected report photo", "चुनी गई फोटो")}
              />
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(preview);
                  setPreview("");
                  setPhoto(null);
                }}
              >
                {t("Remove photo", "फोटो हटाएँ")}
              </button>
            </div>
          )}
          <label className="check">
            <input type="checkbox" name="photoPublishable" value="true" />
            {t(
              "This photo is suitable to share publicly. It contains no identifying details.",
              "यह फोटो सार्वजनिक साझा करने योग्य है और इसमें निजी पहचान नहीं है।",
            )}
          </label>
        </section>
        <section>
          <h2>{t("Where is it?", "समस्या कहाँ है?")}</h2>
          <button type="button" onClick={locate}>
            <LocateFixed size={16} />
            {t("Use my location", "मेरा स्थान इस्तेमाल करें")}
          </button>
          {gps && <p role="status">{gps}</p>}
          <div className="smallMap">
            <CityMap point={point} onPick={setPoint} />
          </div>
          <Nearby category={category} point={point} />
          <p className="quiet">
            {point
              ? t("Approximate pin selected", "अनुमानित स्थान चुना गया")
              : t(
                  "Tap the map to place a pin, or use a landmark below.",
                  "नक्शे पर स्थान चुनें या नीचे पता लिखें।",
                )}
          </p>
          {point && (
            <button type="button" onClick={() => setPoint(null)}>
              {t("Remove pin", "स्थान हटाएँ")}
            </button>
          )}
          <label>
            {t("Street or landmark (optional)", "सड़क या परिचित स्थान (वैकल्पिक)")}
            <input
              name="landmark"
              maxLength={200}
              defaultValue={existing?.location?.landmark}
            />
          </label>
        </section>
        <div className="formEnd">
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {errorCode === "MEDIA_UNAVAILABLE" && photo && (
            <button type="submit" name="withoutPhoto" disabled={busy}>
              {t("Submit without photo", "फोटो के बिना रिपोर्ट भेजें")}
            </button>
          )}
          <button className="primary" disabled={busy}>
            {busy ? t("Saving…", "सहेज रहे हैं…") : t("Submit report", "रिपोर्ट भेजें")}{" "}
            →
          </button>
          <Link href="/my-reports">{t("Cancel", "रद्द करें")}</Link>
        </div>
      </form>
    </>
  );
}
