"use client";
import { tripTargetCities } from "@/lib/day-destinations";
import { useApp } from "@/components/Providers";
import { place, setLegTransport } from "@/lib/engine";
import { compareTransportOptions } from "@/lib/budget";
import { costBreakdown, priceText } from "@/lib/pricing";

const LABEL = { Jeepney: "Jeepney", Tricycle: "Tricycle", Taxi: "Taxi / Grab" };

// Getting-around guide: for every move between stops, only the transport that runs there, with the fare for the group. Each ride can have its own choice.
export default function TransportGuide({ itId, legs, stops, fmt, title = "Getting around today", showInterCity = true }) {
  const { db, commit, toast } = useApp(), it = db.itinerary.find((x) => x.ItineraryID === itId), R = db.system_rule, trav = it.NumberOfTravelers;
  const cities=tripTargetCities(db,it).map(c=>c.toLowerCase());
  const interCity = db.transport_option.filter((t) => t.TransportLevel === "Inter-City" && !["Archived","Unavailable"].includes(t.AvailabilityStatus) && [t.DestinationCity,t.OriginCity].some(c=>cities.includes(String(c||"").toLowerCase())));
  const choose = (g, type) => {
    if (type === g.mode) return;
    const e = commit((d) => setLegTransport(d, itId, g.key, type));
    toast(e || `This ride is now by ${type.toLowerCase()}. Fare and budget updated.`);
  };
  return (
    <div className="max-w-[660px] bg-white rounded-2xl p-3 flex flex-col gap-3">
      <div><div className="font-semibold">{title}</div><div className="lab text-tx2">Fares are estimates for {trav} traveler{trav > 1 ? "s" : ""}. Each ride only lists what runs between its two stops. Tap one to use it for that ride.</div></div>
      {!legs.length && <div className="text-tx2">No transfers scheduled today.</div>}
      {legs.map((g) => {
        const a = stops[g.from], b = stops[g.to];
        return (
          <div key={`${g.from}-${g.to}`} className="rounded-2xl border border-bd p-3">
            <div className="font-medium">{g.from + 1}. {a.name} → {g.to + 1}. {b.name}</div>
            <div className="lab text-tx2">{g.same ? "Same location · no fare" : g.options.length ? `${g.km==null?"Distance unverified":g.km.toFixed(1)+" km"} · ${g.mins==null?"Duration unverified":"about "+g.mins+" min (estimated)"}` : g.boat ? "Boat access · no verified connection" : "Route not verified"}</div>
            {g.options.length > 0 && <div role="radiogroup" aria-label={`Ride from ${a.name} to ${b.name}`} className="flex flex-col gap-2 mt-2">
              {g.options.map((o) => {
                const on = g.mode === o.type;
                return (
                  <button key={o.type} type="button" role="radio" aria-checked={on} onClick={() => choose(g, o.type)}
                    className={`card-hover text-left p-2 flex justify-between items-start gap-3 flex-wrap ${on ? "!border-tx ring-2 ring-tx/15" : ""}`}>
                    <span className="min-w-0">
                      <span className="font-medium">{LABEL[o.type] || o.type}</span> <span className="lab text-tx2">{costBreakdown(o.row, "transport", trav, fmt, R)}</span>
                      {o.type === "Jeepney" && o.row.RouteStops && <span className="block lab text-tx2">Ride: <span className="badge bg-af text-br">{o.row.RouteDescription}</span></span>}
                    </span>
                    <span className="flex gap-2 items-center whitespace-nowrap"><b>{o.known ? fmt(o.cost) : "Fare unknown"}</b><span className="lab text-tx2">{o.mins==null?"Duration unknown":"~"+o.mins+" min"}</span>{on && <span className="badge bg-ev text-ok">Selected</span>}</span>
                  </button>
                );
              })}
            </div>}
            {g.partial && <div className="note note-w">Terminal fare only; last-mile connections are not included.</div>}
            {g.substitutedFor && g.options.length > 0 && <div className="note note-w mt-2">{LABEL[g.substitutedFor] || g.substitutedFor} doesn't run between these stops, so this ride uses {(LABEL[g.mode] || g.mode || "").toLowerCase()}.</div>}
            {!g.same && !g.options.length && <div className="note note-w mt-2">No local transport is listed between these stops, so this ride isn't in your budget. Ask your host or driver about a ride, or check Getting there and back for buses and vans between towns.</div>}
          </div>
        );
      })}
      {showInterCity && interCity.length > 0 && (
        <div className="rounded-2xl border border-bd p-3">
          <div className="font-medium">Inter-city &amp; terminal connections</div>
          <div className="flex flex-col gap-1.5 mt-2">
            {compareTransportOptions(interCity, { travelers: trav }).map(({ option: t }) => (
              <div key={t.TransportID} className="flex justify-between items-start gap-2 flex-wrap lab">
                <span><b>{t.TransportType}</b> · {t.RouteDescription || `${t.OriginCity} → ${t.DestinationCity}`}{t.TerminalName ? ` (${t.TerminalName})` : ""}</span>
                <span className="text-tx2">{t.Fare != null ? priceText(t, "transport", fmt, R) : "Fare unverified"}{t.EstimatedDuration ? ` · ~${t.EstimatedDuration} min` : ""}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
