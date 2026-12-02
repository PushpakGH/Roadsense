import React, { useState, useEffect } from "react";
import { ArrowUpRight, Menu, X, Radar, LogOut, ShieldCheck } from "lucide-react";
import { api, demo, errorText } from "./data";
import { Pulse, Directory } from "./Pulse";
import Detail from "./Detail";
import { ReportForm } from "./Forms";
import AccountPage from "./AccountPage";
import { t, lang } from "./ui";
import { Notifications } from "./Extras";
import ThemeSelect from "./ThemeSelect";
import OfficerInsights from './OfficerInsights';
export default function App() {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [menu, setMenu] = useState(false);
  const path = decodeURI(location.pathname),
    parts = path.split("/").filter(Boolean),
    isOfficer = parts[0] === "officer",
    isMine = parts[0] === "my-reports",
    protectedPage = isOfficer || isMine;
  useEffect(() => {
    document.documentElement.lang = lang;
    api("/auth/session")
      .then((d) => setUser(d.user))
      .catch((e) => setError(errorText(e)))
      .finally(() => setLoading(false));
  }, []);
  async function logout() {
    try {
      await api("/auth/logout", "POST", {});
      location.href = "/";
    } catch (e) {
      setError(errorText(e));
    }
  }
  let page;
  if (["login", "register"].includes(parts[0]))
    page = <AccountPage register={parts[0] === "register"} />;
  else if (protectedPage && loading)
    page = (
      <p role="status">
        {t("Loading your workspace…", "कार्यस्थल लोड हो रहा है…")}
      </p>
    );
  else if (protectedPage && !user)
    page = (
      <div className="empty">
        <ShieldCheck size={40} />
        <h1>{t("Sign in to continue", "आगे बढ़ने के लिए प्रवेश करें")}</h1>
        <p>
          {t(
            "Your reports and updates stay together in your account.",
            "आपकी रिपोर्ट और अपडेट आपके खाते में मिलेंगे।",
          )}
        </p>
        <a className="primary" href={path === "/my-reports/new" ? "/login?next=report" : "/login"}>
          {t("Sign in", "प्रवेश करें")} →
        </a>
        <p><a href={path === "/my-reports/new" ? "/register?next=report" : "/register"}>{t("Create an account", "खाता बनाएँ")}</a></p>
      </div>
    );
  else if (
    (isOfficer && user?.role !== "officer") ||
    (isMine && user?.role !== "resident")
  )
    page = (
      <div className="empty">
        <h1>
          {t(
            "This area needs a different role",
            "इस क्षेत्र के लिए अलग भूमिका चाहिए",
          )}
        </h1>
        <a href={user?.role === "officer" ? "/officer" : "/my-reports"}>
          {t("Go to my workspace", "मेरे कार्यस्थल पर जाएँ")}
        </a>
      </div>
    );
  else if (path === "/") page = <Pulse />;
  else if (parts[0] === "reports" && parts[1])
    page = <Detail id={parts[1]} scope="public" />;
  else if (parts[0] === "reports") page = <Directory />;
  else if (isMine && parts[1] === "new") page = <ReportForm />;
  else if (isMine && parts[1])
    page = <Detail id={parts[1]} scope="mine" user={user} />;
  else if (isMine) page = <Directory scope="mine" />;
  else if (isOfficer && parts[1] === 'insights') page = <OfficerInsights />;
  else if (isOfficer && parts[1] === "reports" && parts[2])
    page = <Detail id={parts[2]} scope="officer" user={user} />;
  else if (isOfficer) page = <Directory scope="officer" />;
  else
    page = (
      <div className="empty">
        <h1>{t("Page not found", "पृष्ठ नहीं मिला")}</h1>
        <a href="/">{t("Back to City Pulse", "शहर की स्थिति पर वापस")}</a>
      </div>
    );
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header>
        <div className="headerInner">
          <a className="brand" href="/">
            <span>
              <Radar size={23} />
            </span>
            CivicFix<span className="brandPeriod">.</span>
          </a>
          <button
            className="menuToggle"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <nav className={menu ? "expanded" : ""} aria-label="Main navigation">
            <a className={path === "/" ? "active" : ""} href="/">
              {t("City Pulse", "शहर की स्थिति")}
            </a>
            <a
              className={parts[0] === "reports" ? "active" : ""}
              href="/reports"
            >
              {t("Explore reports", "रिपोर्ट देखें")}
            </a>
            {!user && <a href="/register" className={path === "/register" ? "active" : ""}>{t("Create account", "खाता बनाएँ")}</a>}
            {user && (
              <a
                className={protectedPage ? "active" : ""}
                href={user.role === "officer" ? "/officer" : "/my-reports"}
              >
                {user.role === "officer"
                  ? t("Officer desk", "अधिकारी कक्ष")
                  : t("My reports", "मेरी रिपोर्ट")}
              </a>
            )}
          </nav>
          <div className="headerActions">
            <ThemeSelect />
            {user && <Notifications officer={user.role === 'officer'} />}
            <button
              className="language"
              onClick={() => {
                localStorage.setItem(
                  "civicfix.language",
                  lang === "en" ? "hi" : "en",
                );
                location.reload();
              }}
            >
              {lang === "en" ? "हिन्दी" : "English"}
            </button>
            {user ? (
              <button aria-label="Sign out" title="Sign out" onClick={logout}>
                <LogOut size={17} />
                <span className="accountName">{user.displayName?.split(" ")[0]}</span>
              </button>
            ) : (
              <a className="signIn" href="/login">
                {t("Sign in", "प्रवेश करें")} <ArrowUpRight size={15} />
              </a>
            )}
          </div>
        </div>
      </header>
      <main id="main">
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {page}
      </main>
      <footer>
        <a className="brand small" href="/">
          CivicFix.
        </a>
        <p>
          {t(
            demo ? "Local workspace · Includes sample reports" : "Public civic issue register",
            demo ? "स्थानीय कार्यस्थल · नमूना रिपोर्ट सहित" : "सार्वजनिक नागरिक समस्या रजिस्टर",
          )}
        </p>
        <a href="/reports">
          {t("View public reports", "सार्वजनिक रिपोर्ट देखें")} ↗
        </a>
      </footer>
    </>
  );
}
