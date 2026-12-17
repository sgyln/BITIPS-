"use client";
// Leaflet + OpenStreetMap (Process 5.0): destination markers, route polylines with distance/time,
// worldwide browsing and destination search (Nominatim), ocean-boundary "route unavailable" state.
// onSelect(stop) fires when a marker is clicked; onPick({lat,lng}) turns the map into a coordinate picker.
import { useEffect, useRef, useState } from "react";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export default function MapView({ stops = [], legs = [], center, search = true, numbered = true, onSelect, onPick, picked, focus, className = "" }) {
  const el = useRef(null), map = useRef(null), layer = useRef(null), pickLayer = useRef(null), LRef = useRef(null), props = useRef({});
  const [q, setQ] = useState(""), [msg, setMsg] = useState("");
  props.current = { stops, legs, onSelect, onPick, picked, center, numbered };

  useEffect(() => {
    let dead = false, ro;
    (async () => {
      const L = (await import("leaflet")).default;
      if (dead || map.current) return;
      LRef.current = L;
      const p = props.current;
      map.current = L.map(el.current, { zoomControl: false }).setView(p.picked || p.center || [10.6713, 122.9511], 13);
      L.control.zoom({ position: "bottomright" }).addTo(map.current);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(map.current);
      layer.current = L.layerGroup().addTo(map.current);
      pickLayer.current = L.layerGroup().addTo(map.current);
      map.current.on("click", (e) => { const w = e.latlng.wrap(); props.current.onPick?.({ lat: +w.lat.toFixed(6), lng: +w.lng.toFixed(6) }); });
      ro = new ResizeObserver(() => map.current?.invalidateSize()); ro.observe(el.current);
      draw(); drawPick();
      map.current.on("zoomend",()=>draw(false));
    })();
    return () => { dead = true; ro?.disconnect(); map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const sig = JSON.stringify([stops.map((s) => [s.lat, s.lng, s.name, s.number]), legs.map((l) => [l.from, l.to, l.boat, l.missing, l.same, l.km, l.mins, l.mode])]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { draw(); }, [sig]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { drawPick(); }, [picked?.[0], picked?.[1]]);
  useEffect(() => { if (focus && map.current) map.current.setView(focus, 16); }, [focus]);

  function draw(refit=true) {
    const L = LRef.current; if (!L || !map.current) return;
    const { stops, legs, numbered } = props.current;
    const has = (s) => s && s.lat != null && s.lng != null && s.lat !== "" && s.lng !== "" && Number.isFinite(+s.lat) && Number.isFinite(+s.lng) && Math.abs(+s.lat) <= 90 && Math.abs(+s.lng) <= 180;
    const pts = stops.filter(has).map((s) => [+s.lat, +s.lng]);
    if(refit&&!props.current.onPick){if(pts.length>1)map.current.fitBounds(pts,{padding:[40,40],maxZoom:15});else if(pts.length===1)map.current.setView(pts[0],15);}
    layer.current.clearLayers();
    legs.forEach((g) => {
      const a = stops[g.from], b = stops[g.to]; if (!has(a) || !has(b) || g.same) return;
      const unknown = g.km == null || g.mins == null || g.partial;
      L.polyline([[+a.lat, +a.lng], [+b.lat, +b.lng]], { color: unknown ? "#e8592a" : "#3d6473", weight: 4, dashArray: unknown ? "4 8" : "9 5" })
        .bindTooltip(`${g.from + 1} → ${g.to + 1} · ${g.km==null?"Distance unverified":g.km.toFixed(1)+" km"} · ${g.mins==null?"Duration unverified":"~"+g.mins+" min"}${g.mode?" · "+esc(g.mode):""}${g.partial?" · terminal only":""} (estimated)`, { sticky: true, direction: "auto" }).addTo(layer.current);
    });
    // Combine nearby numbered markers at this zoom, retaining every visit.
    const groups=[];
    stops.forEach((s,i)=>{
      if(!has(s))return;
      const point=map.current.latLngToLayerPoint([+s.lat,+s.lng]);
      const group=groups.find(g=>numbered?point.distanceTo(g.point)<32: +g.visits[0].s.lat===+s.lat&&+g.visits[0].s.lng===+s.lng);
      if(group)group.visits.push({s,i});else groups.push({point,visits:[{s,i}]});
    });
    for (const {visits} of groups) {
      const { s } = visits[0], label = numbered ? visits.map(({ i, s }) => s.number ?? i + 1).join(", ") : "●";
      const width = Math.max(30, label.length * 7 + 16);
      const title = visits.map(({ s, i }) => numbered ? `${s.number ?? i + 1}. ${s.name}` : s.name).join(" / ");
      const m = L.marker([+s.lat, +s.lng], { title, alt: title, keyboard: true, icon: L.divIcon({ className: "", html: `<div class="pin" style="width:${width}px;border-radius:16px;white-space:nowrap">${esc(label)}</div>`, iconSize: [width, 30], iconAnchor: [width / 2, 15] }) }).addTo(layer.current);
      m.bindTooltip(esc(title), { direction: "top", offset: [0, -14] });
      if (props.current.onSelect && visits.length === 1) m.on("click", () => props.current.onSelect(s));
      else {
        const content=document.createElement("div");
        visits.forEach(({s,i})=>{const row=document.createElement(props.current.onSelect?"button":"div");row.textContent=(numbered?(s.number??i+1)+". ":"")+s.name;row.style.display="block";row.style.textAlign="left";if(props.current.onSelect){row.onclick=()=>props.current.onSelect(s);row.style.textDecoration="underline";}content.appendChild(row);});
        m.bindPopup(content,{autoPan:true,autoPanPadding:[24,24]});
      }
    }

  }
  function drawPick() {
    const L = LRef.current; if (!L || !map.current) return;
    pickLayer.current.clearLayers();
    const p = props.current.picked; if (!p) return;
    const m = L.marker(p, { draggable: true, zIndexOffset: 1000, icon: L.divIcon({ className: "", html: '<div class="pin pin-pick">✓</div>', iconSize: [30, 30], iconAnchor: [15, 15] }) }).addTo(pickLayer.current);
    m.on("dragend", () => { const w = m.getLatLng().wrap(); props.current.onPick?.({ lat: +w.lat.toFixed(6), lng: +w.lng.toFixed(6) }); });
    if (!map.current.getBounds().contains(p)) map.current.setView(p);
  }
  async function find(e) {
    e?.preventDefault(); if (!q.trim()) return; setMsg("Searching…");
    try {
      const r = await (await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`)).json();
      if (!r[0]) return setMsg("No places found. Try another name.");
      map.current.flyTo([+r[0].lat, +r[0].lon], 13); setMsg(r[0].display_name.slice(0, 60));
    } catch { setMsg("Search unavailable (offline?)."); }
  }
  return (
    <section className={`relative isolate ${className}`}>
      <div ref={el} className="absolute inset-0" />
      {search && (
        <div className="absolute top-3 left-3 right-3 z-[500] flex gap-2 max-w-[420px]">
          <input className="flex-1 min-w-0 h-10 rounded-full border border-bd px-4 bg-white shadow" placeholder="Search any place worldwide" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && find(e)} />
          <button type="button" className="btn shadow" onClick={find}>Go</button>
        </div>
      )}
      {legs.length > 0 && <div className="absolute bottom-6 left-3 z-[500] bg-white/95 rounded-xl px-3 py-2 lab shadow max-w-[75%]">Dashed lines: estimated connections, not road navigation. Shared pins list all visits.{stops.some(s=>s.lat==null||s.lng==null)?" Some stops lack mapped coordinates.":""}</div>}
      {msg && <div className="absolute bottom-6 left-3 z-[500] bg-white rounded-full px-3 py-1 lab shadow">{msg}</div>}
    </section>
  );
}
