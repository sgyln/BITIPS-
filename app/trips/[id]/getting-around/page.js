"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import Shell from "@/components/Shell";
import TransportGuide from "@/components/TransportGuide";
import { tripTargetCities } from "@/lib/day-destinations";
import { useApp } from "@/components/Providers";
import { dateRange, fDate, place, setTripTransport, tripModeCost, viewTrip } from "@/lib/engine";
import { tripPreferences } from "@/lib/preferences";
import { compareTransportOptions } from "@/lib/budget";
import { costBreakdown, priceText } from "@/lib/pricing";

const LABEL = { Jeepney: "Jeepney", Tricycle: "Tricycle", Taxi: "Taxi / Grab" };
const NOTE = {
  Jeepney: "Cheapest. Fixed routes, so some stops need a short walk or a tricycle.",
  Tricycle: "Door to door for short hops. Priced per ride, shared by up to 3.",
  Taxi: "Most comfortable and air-conditioned. Priced per ride.",
};

// Getting around: chosen once the trip is planned, not while planning (the stops decide what makes sense).
// Changing the choice here updates the trip's preferences, its fares and its budget.
export default function GettingAroundPage() {
  return <Suspense fallback={null}><GettingAround /></Suspense>;
}

function GettingAround() {
  const { id } = useParams(), itId = Number(id), sp = useSearchParams(), { db, commit, toast, user } = useApp();
  const v = viewTrip(db, itId);
  const [day, setDay] = useState(() => Math.max(0, Math.floor(Number(sp.get("day"))||0)));
  if (!v || v.it.UserID !== user.UserID || v.it.Status === "Deleted") return <Shell active="Trips" title="Getting around"><main className="p-8"><div className="box max-w-[520px]"><h1 className="text-[22px] font-semibold">Trip not found</h1><Link className="btn-p inline-flex items-center mt-4" href="/trips">Back to My Trips</Link></div></main></Shell>;
  const { it, fmt } = v, trav = it.NumberOfTravelers, R = db.system_rule;
  const roadLegs = v.days.reduce((n, d) => n + d.legs.filter((g) => !g.same).length, 0);
  const boatLegs = v.days.reduce((n, d) => n + d.legs.filter((g) => g.boat).length, 0);
  const uncovered = v.days.reduce((n, d) => n + d.legs.filter((g) => !g.same && (!g.known||g.partial)).length, 0);
  const modes = v.days.flatMap((d) => d.legs).map((g) => g.mode).filter(Boolean);
  const current = tripPreferences(db, it).PreferredTransportType || [...new Set(modes)].sort((x, y) => modes.filter((m) => m === y).length - modes.filter((m) => m === x).length)[0] || "Jeepney";
  // Only modes that run between at least one pair of stops on this trip are offered.
  const kinds = [...new Set(v.days.flatMap((d) => d.legs).flatMap((g) => g.options.map((o) => o.type)))];
  const sample = (type) => v.days.flatMap((d) => d.legs).flatMap((g) => g.options).find((o) => o.type === type);
  const options = kinds.map((type) => ({ type, t: sample(type).row, ...tripModeCost(db, itId, type) }));
  const cheapest = Math.min(...options.map((o) => o.total));
  const choose = (type) => {

    const e = commit((d) => setTripTransport(d, itId, type));
    toast(e || `Getting around by ${type.toLowerCase()} now. Fares and budget updated.`);
  };
  const cities=tripTargetCities(db,it).map(c=>c.toLowerCase());
  const interCity = compareTransportOptions(db.transport_option.filter((t) => t.TransportLevel === "Inter-City" && !["Archived","Unavailable"].includes(t.AvailabilityStatus) && [t.DestinationCity,t.OriginCity].some(c=>cities.includes(String(c||"").toLowerCase()))), { travelers: trav }).map((r) => r.option);
  const D = v.days[Math.min(day, v.days.length - 1)];

  return (
    <Shell active="Trips" title="Getting around">
      <main className="flex-1 overflow-auto bg-bg2 p-4 md:p-8">
        <div className="max-w-[760px] mx-auto flex flex-col gap-4 fx-frame-enter">
          <div>
            <Link href={`/trips/${itId}`} className="text-br text-sm font-medium hover:underline">← Back to {it.ItineraryName}</Link>
            <h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px] mt-1">Getting around</h1>
            <div className="text-tx2">{v.destinations.join(" → ")} · {dateRange(it.StartDate, it.EndDate)} · {trav} traveler{trav > 1 ? "s" : ""} · {roadLegs} ride{roadLegs === 1 ? "" : "s"} between stops</div>
          </div>

          <section className="box">
            <h2 className="font-semibold text-lg">Your usual way around</h2>
            <p className="text-tx2 text-sm">Used for every ride where it runs. Not every stop has a jeepney, tricycle or taxi, so a ride it can't serve switches to what is available there. You can change any single ride in Day by day.</p>
            <div role="radiogroup" aria-label="Your usual way around" className="grid sm:grid-cols-3 gap-3 mt-3">
              {options.map(({ type, t, total, rides, all, unknown }) => {
                const on = type === current;
                return (
                  <button key={type} type="button" role="radio" aria-checked={on} onClick={() => choose(type)}
                    className={`card-hover text-left p-3 flex flex-col gap-1 ${on ? "!border-tx ring-2 ring-tx/15" : ""}`}>
                    <span className="flex items-center justify-between gap-2"><b>{LABEL[type] || type}</b>{on ? <span className="badge bg-tx text-white">Your choice</span> : total === cheapest && !unknown && <span className="badge bg-ev text-ok">Lowest</span>}</span>
                    <span className="lab text-tx2">{costBreakdown(t, "transport", trav, fmt, R)}</span>
                    <span className="text-sm">Runs on {rides} of {all} ride{all === 1 ? "" : "s"} · <b>{fmt(total)}</b> known fares{unknown ? ` · ${unknown} unpriced` : ""}</span>
                    <span className="lab text-tx2">{NOTE[type] || t.ProviderName}</span>
                  </button>
                );
              })}
            </div>
            {!options.length && <div className="note">No local transport is listed between your stops yet.</div>}
            {uncovered > 0 && <div className="note note-w">{uncovered} ride{uncovered === 1 ? " has" : "s have"} no local transport listed, so {uncovered === 1 ? "it isn't" : "they aren't"} in your budget.</div>}
            {boatLegs > 0 && <div className="note note-w">{boatLegs} move{boatLegs === 1 ? "" : "s"} on this trip need a boat. Listed directed services may include terminal fares; other boat and local transfer costs remain unverified.</div>}
          </section>

          {interCity.length > 0 && <section className="box">
            <h2 className="font-semibold text-lg">Getting there and back</h2>
            <p className="text-tx2 text-sm">Other catalog services between trip cities. Only fares selected on actual route legs are included in the budget.</p>
            <div className="flex flex-col mt-2">
              {interCity.map((t) => (
                <div key={t.TransportID} className="row items-start flex-wrap">
                  <div className="min-w-0">
                    <b>{t.TransportType}</b> · {t.RouteDescription || `${t.OriginCity} → ${t.DestinationCity}`}
                    <div className="lab text-tx2">{[t.ProviderName, t.BoardingLocation && `From ${t.BoardingLocation}`, t.ScheduleInfo, t.BookingInfo].filter(Boolean).join(" · ")}</div>
                  </div>
                  <span className="text-right whitespace-nowrap"><b>{t.Fare != null ? priceText(t, "transport", fmt, R) : "Fare not confirmed"}</b><span className="block lab text-tx2">{t.EstimatedDuration ? `about ${Math.round(t.EstimatedDuration / 6) / 10} h` : ""}</span></span>
                </div>
              ))}
            </div>
          </section>}

          <section className="flex flex-col gap-3">
            <h2 className="font-semibold text-lg">Day by day</h2>
            <div className="fx-seg" role="tablist" aria-label="Day">{v.days.map((x, i) => <button key={x.date} role="tab" aria-selected={i === day} onClick={() => setDay(i)}>Day {i + 1} · {fDate(x.date, { month: "short", day: "numeric" })}</button>)}</div>
            <TransportGuide itId={itId} legs={D.legs} stops={D.routeStops} fmt={fmt} title={`Day ${day + 1}: ride by ride`} showInterCity={false} />
          </section>
        </div>
      </main>
    </Shell>
  );
}
