import React, { useState, useEffect, Suspense } from "react";
import {
  ArrowUpRight,
  Menu,
  X,
  Radar,
  ShieldCheck,
} from "lucide-react";
import { Outlet, useRouterState } from "@tanstack/react-router";
import { useSelector, useDispatch } from "react-redux";
import { demo, errorText } from "./data.js";
import { t, lang } from "./ui.jsx";
import { useSession, useApiMutation } from "./state/hooks.js";
import { setLanguage, setMenuOpen } from "./state/store.js";
import { Link, navigate } from "./navigation.jsx";
import { Notifications } from "./Extras.jsx";
import ThemeSelect from "./ThemeSelect.jsx";
import AccountMenu from "./AccountMenu.jsx";
export default function App() {
  const session = useSession(),
    user = session.data?.user;
  const dispatch = useDispatch();
  const { language, menuOpen: menu } = useSelector(
    (state) => state.preferences,
  );
  const setMenu = (value) => dispatch(setMenuOpen(value));
  const [error, setError] = useState("");
  const logoutMutation = useApiMutation();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const parts = path.split("/").filter(Boolean),
    isOfficer = parts[0] === "officer",
    isMine = parts[0] === "my-reports",
    protectedPage = isOfficer || isMine || parts[0] === "account";
  useEffect(() => {
    dispatch(setMenuOpen(false));
  }, [path, dispatch]);
  useEffect(()=>{
    if(!menu)return;
    const close=event=>{if(event.key==='Escape'){dispatch(setMenuOpen(false));document.querySelector('.menuToggle')?.focus();}};
    window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);
  },[menu,dispatch]);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  useEffect(() => {
    const title = isOfficer
      ? (path === "/officer/insights" ? t("Service overview", "सेवा की स्थिति") : t("Officer desk", "अधिकारी कक्ष"))
      : isMine ? t("My reports", "मेरी रिपोर्ट")
      : path === "/account" ? t("Account settings", "खाते की सेटिंग")
      : path === "/forgot-password" ? t("Recover account", "खाता पुनः प्राप्त करें")
      : path === "/reset-password" ? t("Reset password", "पासवर्ड रीसेट करें")
      : path === "/verify-email" ? t("Verify email", "ईमेल सत्यापित करें")
      : path === "/login" ? t("Sign in", "प्रवेश करें")
      : path === "/register" ? t("Create account", "खाता बनाएँ")
      : parts[0] === "reports" ? t("Public reports", "सार्वजनिक रिपोर्ट")
      : t("City Pulse", "शहर की नब्ज़");
    document.title = title + " · CivicFix";
  }, [path, language]);
  async function logout() {
    try {
      await logoutMutation.mutateAsync({ path: "/auth/logout", body: {} });
      await navigate("/");
    } catch (e) {
      setError(errorText(e));
    }
  }
  let page = <Outlet />;
  if (protectedPage && session.isPending)
    page = (
      <p role="status">
        {t("Loading your workspace…", "कार्यस्थल लोड हो रहा है…")}
      </p>
    );
  else if (protectedPage && session.error)
    page = (
      <p role="alert">
        {t("Your session could not be checked.", "सत्र की जाँच नहीं हो सकी।")}{" "}
        <button onClick={() => session.refetch()}>
          {t("Retry", "फिर प्रयास करें")}
        </button>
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
        <Link
          className="primary"
          href={path === "/my-reports/new" ? "/login?next=report" : "/login"}
        >
          {t("Sign in", "प्रवेश करें")} →
        </Link>
        <p>
          <Link
            href={
              path === "/my-reports/new" ? "/register?next=report" : "/register"
            }
          >
            {t("Create an account", "खाता बनाएँ")}
          </Link>
        </p>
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
        <Link href={user?.role === "officer" ? "/officer" : "/my-reports"}>
          {t("Go to my workspace", "मेरे कार्यस्थल पर जाएँ")}
        </Link>
      </div>
    );
  return (
    <>
      <Link className="skip" href="#main">
        Skip to content
      </Link>
      <header>
        <div className="headerInner pageFrame">
          <Link className="brand" href="/">
            <span>
              <Radar size={23} />
            </span>
            CivicFix<span className="brandPeriod">.</span>
          </Link>
          <button
            className="menuToggle"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <nav className={menu ? "expanded" : ""} aria-label="Main navigation">
            <Link className={path === "/" ? "active" : ""} href="/">
              {t("City Pulse", "शहर की स्थिति")}
            </Link>
            <Link
              className={parts[0] === "reports" ? "active" : ""}
              href="/reports"
            >
              {t("Explore reports", "रिपोर्ट देखें")}
            </Link>
            {!session.isPending && !user && (
              <Link
                href="/register"
                className={path === "/register" ? "active" : ""}
              >
                {t("Create account", "खाता बनाएँ")}
              </Link>
            )}
            {session.isPending && <span className="sessionPlaceholder" aria-label="Checking session" role="status"/>}
            {user && (
              <Link
                className={(isOfficer||isMine) ? "active" : ""}
                href={user.role === "officer" ? "/officer" : "/my-reports"}
              >
                {user.role === "officer"
                  ? t("Officer desk", "अधिकारी कक्ष")
                  : t("My reports", "मेरी रिपोर्ट")}
              </Link>
            )}
          </nav>
          <div className="headerActions">
            <ThemeSelect />
            {user && <Notifications officer={user.role === "officer"} />}
            <button
              className="language"
              onClick={() => {
                dispatch(setLanguage(language === "en" ? "hi" : "en"));
              }}
            >
              {lang === "en" ? "हिन्दी" : "English"}
            </button>
            {session.isPending ? <span className="sessionPlaceholder" aria-hidden="true"/> : user ? (
              <AccountMenu user={user} onLogout={logout} busy={logoutMutation.isPending}/>
            ) : (
              <Link className="signIn" href="/login">
                {t("Sign in", "प्रवेश करें")} <ArrowUpRight size={15} />
              </Link>
            )}
          </div>
        </div>
      </header>
      <main id="main" className="pageFrame">
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <Suspense
          fallback={
            <div className="routeLoading" role="status">{t("Loading page…", "पृष्ठ लोड हो रहा है…")}</div>
          }
        >
          {page}
        </Suspense>
      </main>
      <footer className="pageFrame">
        <Link className="brand small" href="/">
          CivicFix.
        </Link>
        <p>
          {t(
            demo
              ? "Local workspace · Includes sample reports"
              : "Public civic issue register",
            demo
              ? "स्थानीय कार्यस्थल · नमूना रिपोर्ट सहित"
              : "सार्वजनिक नागरिक समस्या रजिस्टर",
          )}
        </p>
        <Link href="/reports">
          {t("View public reports", "सार्वजनिक रिपोर्ट देखें")} ↗
        </Link>
      </footer>
    </>
  );
}
