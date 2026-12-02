import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { categories } from "./data";
export default function CityMap({ rows = [], point, onPick }) {
  const container = useRef(),
    map = useRef(),
    layer = useRef(),
    pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    const m = L.map(container.current, { scrollWheelZoom: false }).setView(
      [22.722, 75.871],
      14,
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
      if (!p) continue;
      const link = document.createElement("a");
      link.href = "/reports/" + encodeURIComponent(r.publicId);
      link.textContent = categories[r.category] + " · " + r.publicId;
      L.circleMarker(p, {
        color: "#fff",
        fillColor:
          r.status === "resolved"
            ? "#256449"
            : r.status === "in_progress"
              ? "#bb7521"
              : "#bd543a",
        fillOpacity: 1,
        radius: 9,
        weight: 3,
      })
        .bindPopup(link)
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
