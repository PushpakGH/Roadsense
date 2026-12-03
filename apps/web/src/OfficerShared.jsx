import React from "react";
import { t } from "./ui.jsx";
import { Link } from "./navigation.jsx";
import "./officer.css";
export function OfficerNav({ active = "queue" }) {
  return (
    <nav
      className="officerTabs"
      aria-label={t("Officer workspace", "अधिकारी कार्यस्थल")}
    >
      <Link
        href="/officer"
        aria-current={active === "queue" ? "page" : undefined}
      >
        {t("Work queue", "कार्य सूची")}
      </Link>
      <Link
        href="/officer/insights"
        aria-current={active === "insights" ? "page" : undefined}
      >
        {t("Trends & hotspots", "रुझान और समूह")}
      </Link>
    </nav>
  );
}

export function OfficerTotals({ totals }) {
  return (
    <dl className="officerTotals">
      {[
        ["open", t("Open", "खुले")],
        ["submitted", t("Submitted", "दर्ज")],
        ["assigned", t("Assigned", "आवंटित")],
        ["inProgress", t("In progress", "कार्य जारी")],
        ["resolved", t("Resolved", "हल हुए")],
        ["overdue", t("Overdue", "समय सीमा पार")],
      ].map(([key, text]) => (
        <div
          key={key}
          className={key === "overdue" && totals[key] ? "needsAttention" : ""}
        >
          <dt>{text}</dt>
          <dd>{totals[key] ?? 0}</dd>
        </div>
      ))}
    </dl>
  );
}
