import React, { useState } from "react";
import { Camera, LocateFixed, ArrowLeft, ShieldCheck } from "lucide-react";
import { announce } from "@ui-sdk/core";
import { api, demo, categories, personas, choosePersona } from "./data";
import { Heading, label, t } from "./ui";
import CityMap from "./CityMap";
import { Nearby } from "./Extras";
export function Auth({ register }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = Object.fromEntries(new FormData(e.currentTarget));
      const data = await api(
        register ? "/auth/register" : "/auth/login",
        "POST",
        body,
      );
      location.href =
        data.user?.role === "officer" ? "/officer" : "/my-reports";
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth">
      <div className="authIntro">
        <ShieldCheck size={38} />
        <h1>
          {register
            ? t(
                "A better neighbourhood starts with you.",
                "बेहतर मोहल्ला आपसे शुरू होता है।",
              )
            : t("Welcome back.", "फिर से स्वागत है।")}
        </h1>
        <p>
          {t(
            "Report a problem. Follow its progress. See the fix.",
            "समस्या दर्ज करें। प्रगति जानें। समाधान देखें।",
          )}
        </p>
        <a href="/reports">
          {t("Browse public reports", "सार्वजनिक रिपोर्ट देखें")} ↗
        </a>
      </div>
      <section>
        <h2>
          {register
            ? t("Create your account", "अपना खाता बनाएँ")
            : t("Sign in to CivicFix", "CivicFix में प्रवेश करें")}
        </h2>
        {demo ? (
          <>
            <p className="quiet">
              {t(
                "Local demo • Choose a synthetic persona",
                "स्थानीय डेमो • नमूना भूमिका चुनें",
              )}
            </p>
            {personas.map((p) => (
              <button
                className="persona"
                key={p.id}
                onClick={() => {
                  choosePersona(p);
                  location.href =
                    p.role === "officer" ? "/officer" : "/my-reports";
                }}
              >
                <strong>{p.name}</strong>
                <span>
                  {p.role === "officer"
                    ? t("Officer", "अधिकारी")
                    : t("Resident", "निवासी")}{" "}
                  →
                </span>
              </button>
            ))}
          </>
        ) : (
          <form onSubmit={submit}>
            {register && (
              <label>
                {t("Full name", "पूरा नाम")}
                <input
                  name="name"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={80}
                />
              </label>
            )}
            <label>
              {t("Email", "ईमेल")}
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <label>
              {t("Password", "पासवर्ड")}
              <input
                name="password"
                type="password"
                minLength={8}
                maxLength={128}
                autoComplete={register ? "new-password" : "current-password"}
                required
              />
            </label>
            {register && (
              <label>
                {t("Phone (optional)", "फोन (वैकल्पिक)")}
                <input name="phone" type="tel" autoComplete="tel" />
              </label>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button className="primary" disabled={busy}>
              {busy
                ? t("Please wait…", "प्रतीक्षा करें…")
                : register
                  ? t("Create account", "खाता बनाएँ")
                  : t("Sign in", "प्रवेश करें")}
            </button>
          </form>
        )}
        <p>
          {register
            ? t("Already registered?", "पहले से खाता है?")
            : t("New here?", "नए हैं?")}{" "}
          <a href={register ? "/login" : "/register"}>
            {register
              ? t("Sign in", "प्रवेश करें")
              : t("Create an account", "खाता बनाएँ")}
          </a>
        </p>
      </section>
    </div>
  );
}
export function ReportForm({ existing }) {
  const [category, setCategory] = useState(existing?.category || "pothole"),
    [point, setPoint] = useState(existing?.location?.point || null),
    [photo, setPhoto] = useState(null),
    [preview, setPreview] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [gps, setGps] = useState("");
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
      file.size > 5 * 1024 * 1024
    ) {
      setError(
        t("Choose a JPEG or PNG under 5 MB.", "5 MB से छोटी JPEG या PNG चुनें।"),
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
    setError("");
    setBusy(true);
    const form = new FormData(e.currentTarget);
    form.set("category", category);
    form.set(
      "location",
      JSON.stringify({
        label: form.get("landmark") || "",
        indicator: point ? "approximate" : "unknown",
        point,
      }),
    );
    form.delete("landmark");
    if (photo) form.set("photo", photo);
    if (existing) form.set("version", existing.version);
    else
      form.set(
        "requestKey",
        sessionStorage.getItem("civicfix.draftKey") || crypto.randomUUID(),
      );
    sessionStorage.setItem("civicfix.draftKey", form.get("requestKey") || "");
    try {
      const data = await api(
        "/me/reports" + (existing ? "/" + existing.id : ""),
        existing ? "PATCH" : "POST",
        form,
      );
      announce(t("Report saved", "रिपोर्ट सहेजी गई"));
      sessionStorage.removeItem("civicfix.draftKey");
      location.href = "/my-reports/" + data.id;
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <a className="back" href="/my-reports">
        <ArrowLeft size={16} />
        {t("My reports", "मेरी रिपोर्ट")}
      </a>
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
          <label>
            {t("Describe the issue", "समस्या का विवरण")}
            <textarea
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
          </label>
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
              defaultValue={existing?.location?.label}
            />
          </label>
        </section>
        <div className="formEnd">
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? t("Saving…", "सहेज रहे हैं…") : t("Submit report", "रिपोर्ट भेजें")}{" "}
            →
          </button>
          <a href="/my-reports">{t("Cancel", "रद्द करें")}</a>
        </div>
      </form>
    </>
  );
}
