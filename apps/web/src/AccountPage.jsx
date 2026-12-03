import {queryClient,sessionKey} from "./state/queries.js";
import {useRouterState} from "@tanstack/react-router";
import {useApiMutation,useLocale} from "./state/hooks.js";
import {Link,navigate} from "./navigation.jsx";
import React, { useState } from "react";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { api, demo, errorText, officers, choosePersona } from "./data.js";
import { t } from "./ui.jsx";

export default function AccountPage({ register }) {
  useLocale();
  const mutation=useApiMutation();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const reporting = useRouterState({select:s=>s.location.search.next === "report"});
  const next = reporting ? "?next=report" : "";
  const title = register ? t("Create an account", "खाता बनाएँ") : t("Sign in", "प्रवेश करें");
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const body = { email: form.get("email").trim(), password: form.get("password") };
    if (register) {
      const name = form.get("name").trim();
      if (name.length < 2) { setError(t("Enter your name.", "अपना नाम दर्ज करें।")); return; }
      // The local preview adapter keeps its own field names; the API takes displayName.
      if (demo) Object.assign(body, { name, publishName: form.has("publishName") });
      else body.displayName = name;
    }
    setError("");
    setBusy(true);
    try {
      const { user } = await mutation.mutateAsync({path:register ? "/auth/register" : "/auth/login",body});
      if (!["resident", "officer"].includes(user?.role)) throw new Error(t("Your session could not be opened.", "सत्र शुरू नहीं हो सका।"));
      navigate(user.role === "officer" ? "/officer" : reporting ? "/my-reports/new" : "/my-reports");
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }
  return <section className="accountPage">
    <Link href="/" className="back">← {t("City Pulse", "शहर की नब्ज़")}</Link>
    <h1>{title}</h1>
    <p className="quiet">{register ? t("Report local issues and follow their progress.", "स्थानीय समस्याएँ दर्ज करें और उनकी प्रगति देखें।")
      : t("Open your reporting workspace.", "अपना रिपोर्ट कार्यस्थल खोलें।")}</p>
    <form onSubmit={submit}>
      {register && <label>{t("Name", "नाम")}<input name="name" autoComplete="name" minLength={2} maxLength={80} required /></label>}
      <label>{t("Email address", "ईमेल पता")}<input type="email" name="email" autoComplete="email" maxLength={254} required /></label>
      <label htmlFor="account-password">{t("Password", "पासवर्ड")}</label>
      <div className="passwordBox">
        <input id="account-password" name="password" type={visible ? "text" : "password"} minLength={register ? 8 : undefined}
          maxLength={128} autoComplete={register ? "new-password" : "current-password"} required aria-describedby={register ? "password-help" : undefined}/>
        <button type="button" aria-label={visible ? t("Hide password", "पासवर्ड छिपाएँ") : t("Show password", "पासवर्ड दिखाएँ")}
          onClick={() => setVisible(v => !v)}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button>
      </div>
      {register && <small id="password-help">{t("Use at least 8 characters.", "कम से कम 8 वर्ण इस्तेमाल करें।")}</small>}
      {register && demo && <label className="check"><input type="checkbox" name="publishName" />
        {t("Show my name on my public reports", "मेरी सार्वजनिक रिपोर्ट पर मेरा नाम दिखाएँ")}</label>}
      {demo && <p className="accountScope">{t("This account works in this browser on this device.", "यह खाता इसी डिवाइस के इसी ब्राउज़र में काम करता है।")}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? t("Please wait…", "प्रतीक्षा करें…") : title} <ArrowRight size={16}/></button>
    </form>
    {!register && !demo && <p><Link href="/forgot-password">{t("Forgot password?","पासवर्ड भूल गए?")}</Link></p>}
    <p>{register ? t("Already have an account?", "पहले से खाता है?") : t("New to CivicFix?", "CivicFix पर नए हैं?")}{" "}
      <Link href={(register ? "/login" : "/register") + next}>{register ? t("Sign in", "प्रवेश करें") : t("Create an account", "खाता बनाएँ")}</Link></p>
    {!register && demo && <details><summary>{t("Officer workspace preview", "अधिकारी कार्यस्थल पूर्वावलोकन")}</summary>
      {officers.map(person => <button key={person.id} onClick={async () => {await choosePersona(person); const session=await mutation.mutateAsync({path:"/auth/session",method:"GET"}); queryClient.setQueryData(sessionKey,session); await navigate("/officer");}}>{person.name}<ArrowRight size={14}/></button>)}</details>}
  </section>;
}
