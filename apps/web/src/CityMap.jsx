import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { label, t } from "./ui";
import { publicCaption, validPoint } from "./publicMap";
export default function CityMap({ rows = [], point, onPick }) {
  const container = useRef(),
    map = useRef(),
    layer = useRef(),
    pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    const m = L.map(container.current, { scrollWheelZoom: false }).setView(
      [22.4, 79],
      4,
    );
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    }).addTo(m);
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    m.on("click", (e) =>
      pick.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }),
    );
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    layer.current.clearLayers();
    const bounds = [];
    for (const r of rows) {
      const p = r.location?.point;
      if (!validPoint(p)) continue;
      const caption = publicCaption(r);
      function contents(withLink) {
        const panel = document.createElement("div");
        panel.className = "mapReportTip";
        for (const [tag, value] of [["strong", caption.name], ["p", caption.description], ["small", caption.location]]) {
          const part = document.createElement(tag);
          part.textContent = value;
          panel.append(part);
        }
        if (withLink) {
          const link = document.createElement("a");
          link.href = "/reports/" + encodeURIComponent(r.publicId);
          link.textContent = t("View report", "रिपोर्ट देखें") + " ↗";
          panel.append(link);
        }
        return panel;
      }
      const icon = L.divIcon({ className: "cityReportPin " + r.status, iconSize: [28, 28], iconAnchor: [14, 14] });
      L.marker(p, { icon, keyboard: true, title: label(r.category) + " · " + caption.location })
        .bindTooltip(contents(false), { direction: "auto", className: "mapTip", opacity: 1 })
        .bindPopup(contents(true), { maxWidth: 240 })
        .addTo(layer.current);
      bounds.push(p);
    }
    if (point) {
      L.circleMarker(point, { radius: 9, color: "#155b42" }).addTo(
        layer.current,
      );
      map.current.setView(point, 16);
    } else if (bounds.length)
      map.current.fitBounds(L.latLngBounds(bounds), {
        padding: [30, 30],
        maxZoom: 15,
      });
  }, [rows, point]);
  return <div className="map" aria-label="Neighbourhood map" ref={container} />;
}
