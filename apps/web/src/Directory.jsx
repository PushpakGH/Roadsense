import React, { useState, useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { categories, statuses } from "./data.js";
import { useData, Notice, Rows, Heading, label, t } from "./ui.jsx";
import { OfficerNav, OfficerTotals } from "./OfficerShared.jsx";
import { Link, navigate } from "./navigation.jsx";
import "./officer.css";
export default function Directory({ scope }) {
  const filters = useRouterState({ select: (s) => s.location.search });
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const q = filters.q || "",
    status = filters.status || "",
    cat = filters.category || "",
    page = filters.page || 1,
    sort = filters.sort || "priority";
  const [input, search] = useState(q);
  useEffect(() => search(q), [q]);
  useEffect(() => {
    if (input.trim() === q) return;
    const timer = setTimeout(
      () =>
        navigate(pathname, {
          search: { ...filters, q: input, page: undefined },
          replace: true,
        }),
      250,
    );
    return () => clearTimeout(timer);
  }, [input, q, pathname, filters]);
  const change = (key, value) =>
    navigate(pathname, {
      search: { ...filters, [key]: value, page: undefined },
    });
  const setStatus = (value) => change("status", value),
    setCat = (value) => change("category", value),
    setSort = (value) => change("sort", value);
  const setPage = (value) =>
    navigate(pathname, { search: { ...filters, page: value } });
  const path =
    scope === "officer"
      ? "/officer/reports"
      : scope === "mine"
        ? "/me/reports"
        : "/reports";
  const data = useData(
      // Officer default view is the open queue; a chosen status needs the full list.
      // Blank filters are omitted: the API rejects an empty category or status.
      path +
        "?" +
        new URLSearchParams(
          Object.entries({
            ...(scope === "officer" && { view: status ? "all" : "open", sort }),
            q,
            status,
            category: cat,
            page,
          }).filter(([, v]) => v !== ""),
        ),
    ),
    base = scope === "mine" ? "/my-reports" : path;
  const stats = useData(scope === "officer" ? "/officer/insights" : null);
  return (
    <>
      <Heading
        title={
          scope === "officer"
            ? t("Officer desk", "अधिकारी कक्ष")
            : scope === "mine"
              ? t("My reports", "मेरी रिपोर्ट")
              : t("Public reports", "सार्वजनिक रिपोर्ट")
        }
      >
        {scope === "mine" && (
          <Link className="primary" href="/my-reports/new">
            ＋ {t("New report", "नई रिपोर्ट")}
          </Link>
        )}
      </Heading>
      {scope === "officer" && (
        <>
          <OfficerNav />
          <Notice state={stats} />
          {stats.data && <OfficerTotals totals={stats.data.totals} />}
          <p className="quiet">
            {t(
              "Highest priority first by default. Due dates use the demo triage policy.",
              "डिफ़ॉल्ट रूप से उच्च प्राथमिकता पहले। समय सीमा डेमो नीति पर आधारित है।",
            )}
          </p>
        </>
      )}
      <div className="filters">
        {scope === "officer" && (
          <label>
            {t("Sort by", "क्रम")}
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
              }}
            >
              <option value="priority">
                {t("Highest priority", "उच्च प्राथमिकता")}
              </option>
              <option value="newest">{t("Newest first", "नई पहले")}</option>
              <option value="oldest">{t("Oldest first", "पुरानी पहले")}</option>
            </select>
          </label>
        )}
        <label>
          {t("Search", "खोजें")}
          <input
            type="search"
            placeholder={t("Location or description", "स्थान या विवरण")}
            value={input}
            maxLength={100}
            onChange={(e) => {
              search(e.target.value);
            }}
          />
        </label>
        {[
          [categories, cat, setCat, t("Category", "श्रेणी")],
          [statuses, status, setStatus, t("Status", "स्थिति")],
        ].map(([opts, v, fn, title]) => (
          <label key={title}>
            {title}
            <select
              value={v}
              onChange={(e) => {
                fn(e.target.value);
              }}
            >
              <option value="">{t("All", "सभी")}</option>
              {Object.keys(opts)
                .filter((k) => scope || k !== "withdrawn")
                .map((k) => (
                  <option value={k} key={k}>
                    {label(k)}
                  </option>
                ))}
            </select>
          </label>
        ))}
      </div>
      <Notice state={data} />
      {data.data && (
        <>
          <p className="quiet">
            {data.data.total} {t("reports", "रिपोर्ट")}
          </p>
          <Rows
            rows={data.data.items}
            base={base}
            triage={scope === "officer"}
          />
          <div className="controls">
            <button
              aria-label={t("Previous page", "पिछला पृष्ठ")}
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              ←
            </button>
            {page}
            <button
              aria-label={t("Next page", "अगला पृष्ठ")}
              disabled={page * data.data.pageSize >= data.data.total}
              onClick={() => setPage(page + 1)}
            >
              →
            </button>
          </div>
        </>
      )}
    </>
  );
}
