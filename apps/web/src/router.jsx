import React, { lazy } from "react";
import {
  createRouter,
  createRootRoute,
  createRoute,
  useParams,
} from "@tanstack/react-router";
import App from "./App.jsx";
import { attachRouter, Link } from "./navigation.jsx";
import { normalizeSearch } from "./search.js";
import { useLocale } from "./state/hooks.js";
import { t } from "./ui.jsx";

const Pulse = lazy(() =>
  import("./Pulse.jsx").then((m) => ({ default: m.Pulse })),
);
const Directory = lazy(() => import("./Directory.jsx"));
const Account = lazy(() => import("./AccountPage.jsx"));
const Detail = lazy(() => import("./Detail.jsx"));
const ReportForm = lazy(() =>
  import("./Forms.jsx").then((m) => ({ default: m.ReportForm })),
);
const Settings = lazy(() => import("./SecuritySettings.jsx"));
const Recovery = lazy(() => import("./RecoveryPages.jsx"));
const Insights = lazy(() => import("./OfficerInsights.jsx"));
function NotFound() {
  useLocale();
  return (
    <div className="empty">
      <h1>{t("Page not found", "पृष्ठ नहीं मिला")}</h1>
      <Link href="/">{t("Back to City Pulse", "शहर की स्थिति पर वापस")}</Link>
    </div>
  );
}
function RouteError({ error, reset }) {
  useLocale();
  return (
    <div role="alert">
      <h1>{t("This page could not load", "यह पृष्ठ लोड नहीं हो सका")}</h1>
      <button onClick={() => {
        if (/dynamically imported module|Loading chunk|Failed to fetch.*module|Importing a module script/i.test(error?.message || "")) window.location.reload();
        else reset();
      }}>{t("Try again", "फिर प्रयास करें")}</button>
    </div>
  );
}
const root = createRootRoute({
  component: App,
  validateSearch: normalizeSearch,
  notFoundComponent: NotFound,
  errorComponent: RouteError,
});
function detail(scope) {
  return function ReportPage() {
    const { id } = useParams({ strict: false });
    return <Detail key={scope + id} id={id} scope={scope} />;
  };
}
const route = (path, component) =>
  createRoute({ getParentRoute: () => root, path, component });
const routes = [
  route("/", () => <Pulse />),
  route("/reports", () => <Directory />),
  route("/reports/$id", detail("public")),
  route("/login", () => <Account register={false} />),
  route("/register", () => <Account register />),
  route("/account", () => <Settings />),
  route("/forgot-password", () => <Recovery mode="forgot" />),
  route("/reset-password", () => <Recovery mode="reset" />),
  route("/verify-email", () => <Recovery mode="verify" />),
  route("/my-reports", () => <Directory scope="mine" />),
  route("/my-reports/new", () => <ReportForm />),
  route("/my-reports/$id", detail("mine")),
  route("/officer", () => <Directory scope="officer" />),
  route("/officer/reports", () => <Directory scope="officer" />),
  route("/officer/reports/$id", detail("officer")),
  route("/officer/insights", () => <Insights />),
];
export const router = createRouter({
  routeTree: root.addChildren(routes),
  scrollRestoration: true,
  defaultPreload: false,
  defaultPendingMs: 150,
});
attachRouter(router);
