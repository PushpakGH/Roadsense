import { t } from "./ui.jsx";
export function validPoint(point) {
  return Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90 &&
    Number.isFinite(point?.lng) && Math.abs(point.lng) <= 180;
}
export function publicCaption(report) {
  return {
    name: report.publicDisplayName || t("Anonymous resident", "अनाम निवासी"),
    description: report.description || t("No public description available.", "सार्वजनिक विवरण उपलब्ध नहीं है।"),
    location: report.location?.label || t("Approximate location", "अनुमानित स्थान"),
  };
}
