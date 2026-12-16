"use client";
import { useApp } from "@/components/Providers";
import { catalog, itemCost, place, regionOf } from "@/lib/engine";
import { compareTransportOptions } from "@/lib/budget";

const LABEL = { Jeepney: "Jeepney", Tricycle: "Tricycle", Taxi: "Taxi / Grab" };
const ids = (r) => String(r.RouteStops || "").split(",").filter(Boolean).map(Number);

// Getting-around guide: for every move between stops, which jeepney route to ride, plus tricycle and taxi / Grab fares for the group.
export default function TransportGuide({ itId, legs, stops, fmt }) {
  const { db } = useApp(), it = db.itinerary.find((x) => x.ItineraryID === itId), R = db.system_rule, trav = it.NumberOfTravelers;
  const all = catalog(db, regionOf(db, it)).transports, seen = new Map();
  all.filter((t) => t.TransportLevel !== "Inter-City").forEach((t) => { if (!seen.has(t.TransportType)) seen.set(t.TransportType, t); });
  const rankedLocal = compareTransportOptions([...seen.values()], { travelers: trav });
  const opts = rankedLocal.map((r, idx) => ({ row: r.option, cost: itemCost(db, "transport", r.option, trav), recommended: idx === 0 }));
  const destCity = place(db, it.DestinationID)?.City;
  const interCity = db.transport_option.filter((t) => t.TransportLevel === "Inter-City" && t.AvailabilityStatus !== "Archived" && (!destCity || t.DestinationCity === destCity || t.OriginCity === destCity));
  const routes = all.filter((t) => t.TransportType === "Jeepney" && t.RouteStops);
  const cap = (t) => (t === "Tricycle" ? R.tricycleCapacity : t === "Taxi" ? R.taxiCapacity : 0);
  const detail = (o) => {
    const t = o.row.TransportType, c = cap(t);
    if (!c) return `${fmt(o.row.Fare)} per person`;
    return `${fmt(o.row.Fare)} per ${t === "Taxi" ? "car" : "tricycle"} · seats ${c} · ${Math.ceil(trav / c)} needed`;
  };
  return (
    <div className="max-w-[660px] bg-white rounded-2xl p-3 flex flex-col gap-3">
      <div><div className="font-semibold">Getting around today</div><div className="lab text-tx2">Fares are estimates for {trav} traveler{trav > 1 ? "s" : ""}. Pick whatever suits you on the day.</div></div>
      {!legs.length && <div className="text-tx2">No transfers today. Your stops are in the same area.</div>}
      {legs.map((g) => {
        const a = stops[g.from], b = stops[g.to];
        const jeeps = routes.filter((r) => ids(r).includes(a.pl.DestinationID) && ids(r).includes(b.pl.DestinationID));
        return (
          <div key={`${g.from}-${g.to}`} className="rounded-2xl border border-bd p-3">
            <div className="font-medium">{a.name} → {b.name}</div>
            <div className="lab text-tx2">{g.boat ? "Boat access · no road route (ocean boundary)" : `${g.km.toFixed(1)} km · about ${g.mins} min`}</div>
            {!g.boat && <div className="flex flex-col gap-2 mt-2">
              {opts.map((o) => {
                const jeep = o.row.TransportType === "Jeepney";
                return (
                  <div key={o.row.TransportID} className="flex justify-between items-start gap-3 flex-wrap">
                    <div className="min-w-0">
                      <span className="font-medium">{LABEL[o.row.TransportType] || o.row.TransportType}</span> <span className="lab text-tx2">{detail(o)}</span>
                      {jeep && (jeeps.length
                        ? <div className="flex gap-1.5 flex-wrap mt-1"><span className="lab text-tx2">Ride:</span>{jeeps.map((r) => <span key={r.TransportID} className="badge bg-af text-br">{r.RouteDescription}</span>)}</div>
                        : <div className="lab text-tx2 mt-1">No direct jeepney route on file for this trip. Ask a driver or use a tricycle or taxi.</div>)}
                    </div>
                    <span className="flex gap-2 items-center whitespace-nowrap"><b>{fmt(o.cost)}</b>{o.recommended && <span className="badge bg-af text-br">Recommended</span>}{g.mode === o.row.TransportType && <span className="badge bg-ev text-ok">In your budget</span>}</span>
                  </div>
                );
              })}
              {!opts.length && <div className="text-tx2">No transport options in the catalog yet.</div>}
            </div>}
          </div>
        );
      })}
      {interCity.length > 0 && (
        <div className="rounded-2xl border border-bd p-3">
          <div className="font-medium">Inter-city &amp; terminal connections</div>
          <div className="flex flex-col gap-1.5 mt-2">
            {compareTransportOptions(interCity, { travelers: trav }).map(({ option: t }) => (
              <div key={t.TransportID} className="flex justify-between items-start gap-2 flex-wrap lab">
                <span><b>{t.TransportType}</b> · {t.RouteDescription || `${t.OriginCity} → ${t.DestinationCity}`}{t.TerminalName ? ` (${t.TerminalName})` : ""}</span>
                <span className="text-tx2">{t.Fare != null ? `${fmt(t.Fare)} ${t.FareBasis || ""}` : "Fare unverified"}{t.EstimatedDuration ? ` · ~${t.EstimatedDuration} min` : ""}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
