"use client";
import { useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import { Ends, Modal, Thumb } from "@/components/ui";
import { ActiveFilters, Chips, EmptyResults, SearchBox, Select } from "@/components/Filters";
import { useApp } from "@/components/Providers";
import useStartPlan from "@/components/useStartPlan";
import { dateRange, mainDestinations, viewTrip } from "@/lib/engine";
import { audit } from "@/lib/db";

const today = () => new Date().toISOString().slice(0, 10);
// When a trip is, relative to today. Booked is a separate, orthogonal state.
const phaseOf = (it) => (it.EndDate < today() ? "Past" : it.StartDate <= today() ? "Ongoing" : "Upcoming");

const SORTS = [["new", "Recently created"], ["soon", "Start date: soonest"], ["late", "Start date: latest"], ["cost-low", "Cost: low to high"], ["cost-high", "Cost: high to low"]];

export default function TripsPage() {
  const { db, user, commit, toast } = useApp(), start = useStartPlan();
  const [del, setDel] = useState(null);
  const [q, setQ] = useState(""), [when, setWhen] = useState("All"), [state, setState] = useState("All"), [dest, setDest] = useState("All"), [sort, setSort] = useState("new");

  const trips = db.itinerary.filter((i) => i.UserID === user.UserID && i.Status !== "Deleted").sort((a, b) => b.ItineraryID - a.ItineraryID).map((i) => viewTrip(db, i.ItineraryID));
  const over = (v) => v.totals.deficit > 0;
  const isBooked = (v) => v.it.Status === "Booked";
  const first = mainDestinations(db).find((d) => d.Status === "Active")?.DestinationID;
  const dests = [...new Set(trips.map((v) => v.dest.DestinationName))].sort();

  const s = q.trim().toLowerCase();
  const byText = (v) => !s || `${v.it.ItineraryName} ${v.dest.DestinationName}`.toLowerCase().includes(s);
  const byWhen = (v) => when === "All" || phaseOf(v.it) === when;
  const byState = (v) => state === "All" || (state === "Booked" ? isBooked(v) : state === "Not booked" ? !isBooked(v) : state === "Over budget" ? over(v) : !over(v));
  const byDest = (v) => dest === "All" || v.dest.DestinationName === dest;
  const L = trips.filter((v) => byText(v) && byWhen(v) && byState(v) && byDest(v)).sort((a, b) =>
    sort === "soon" ? a.it.StartDate.localeCompare(b.it.StartDate)
    : sort === "late" ? b.it.StartDate.localeCompare(a.it.StartDate)
    : sort === "cost-low" ? a.totals.sum - b.totals.sum
    : sort === "cost-high" ? b.totals.sum - a.totals.sum
    : 0);

  // counts shown on the "When" chips respect the other filters, so they never promise results that aren't there
  const whenCount = (w) => trips.filter((v) => byText(v) && byState(v) && byDest(v) && (w === "All" || phaseOf(v.it) === w)).length;

  const pills = [
    q && { key: "q", label: `“${q.trim()}”`, clear: () => setQ("") },
    when !== "All" && { key: "w", label: when, clear: () => setWhen("All") },
    state !== "All" && { key: "s", label: state, clear: () => setState("All") },
    dest !== "All" && { key: "d", label: dest, clear: () => setDest("All") },
  ].filter(Boolean);
  const reset = () => { setQ(""); setWhen("All"); setState("All"); setDest("All"); };

  const doDel = () => {
    const prev = del.it.Status; commit((d) => { d.itinerary.find((x) => x.ItineraryID === del.it.ItineraryID).Status = "Deleted"; audit(d, user.UserID, "ITINERARY_DELETED", del.it.ItineraryName); }); setDel(null);
    toast("Itinerary deleted", "Undo", () => commit((d) => { d.itinerary.find((x) => x.ItineraryID === del.it.ItineraryID).Status = prev; }));
  };

  return (
    <Shell active="Trips">
      <main className="flex-1 overflow-auto p-4 md:p-8"><div className="max-w-[1120px] mx-auto flex flex-col gap-4">
        <div className="flex justify-between items-end gap-3 flex-wrap">
          <div>
            <h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">My Trips</h1>
            <p className="text-tx2">{trips.length} trip{trips.length === 1 ? "" : "s"} · {trips.filter(over).length} over budget · {trips.filter(isBooked).length} booked</p>
          </div>
          <button className="btn-p" onClick={() => start(first)}>+ New Trip</button>
        </div>

        {trips.length > 0 && (
          <div className="box !p-4 flex flex-col gap-3">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
              <SearchBox value={q} onChange={setQ} placeholder="Search trips or destinations..." />
              <Select label="Destination" value={dest} onChange={setDest} options={[["All", "All destinations"], ...dests.map((d) => [d, d])]} />
              <Select label="Budget and booking" value={state} onChange={setState} options={[["All", "Any status"], ["Within budget", "Within budget"], ["Over budget", "Over budget"], ["Booked", "Booked"], ["Not booked", "Not booked yet"]]} />
              <Select label="Sort" value={sort} onChange={setSort} options={SORTS} />
            </div>
            <Chips options={["All", "Upcoming", "Ongoing", "Past"].map((w) => [w, w === "All" ? "All trips" : w, whenCount(w)])} value={when} onChange={setWhen} small />
            <ActiveFilters pills={pills} onClearAll={reset} count={L.length} noun="trip" />
          </div>
        )}

        {L.length ? <div className="grid gap-5 grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))]">{L.map((v) => {
          const ph = phaseOf(v.it), pct = v.budget?.TotalBudget ? Math.min(100, Math.round((v.totals.sum / v.budget.TotalBudget) * 100)) : 0;
          return (
            <div key={v.it.ItineraryID} className="card-hover overflow-hidden flex flex-col">
              <Link href={`/trips/${v.it.ItineraryID}`} className="flex gap-3 p-4 pb-3 items-center">
                <Thumb src={v.dest.ImageURL} alt={v.dest.DestinationName} size={56} />
                <div className="min-w-0">
                  <div className="text-base font-semibold truncate">{v.it.ItineraryName}</div>
                  <div className="lab text-tx2 truncate">{dateRange(v.it.StartDate, v.it.EndDate)} · {v.days.length} day{v.days.length === 1 ? "" : "s"}</div>
                  <div className="lab text-tx2 truncate">{v.dest.DestinationName} · {v.it.NumberOfTravelers} traveler{v.it.NumberOfTravelers > 1 ? "s" : ""}</div>
                </div>
              </Link>
              <div className="px-4">
                <div className="flex justify-between items-baseline"><span className="text-xl font-semibold">{v.fmt(v.totals.sum)}</span><span className="lab text-tx2">of {v.fmt(v.budget?.TotalBudget || 0)}</span></div>
                <div className="h-1.5 rounded bg-bg2 overflow-hidden mt-1.5"><i className="block h-full" style={{ width: `${pct}%`, background: over(v) ? "#e8592a" : "#15803d" }} /></div>
              </div>
              <div className="flex justify-between items-center gap-2 p-4 pt-3 mt-auto">
                <span className="flex gap-1.5 flex-wrap">
                  <span className={`badge ${ph === "Ongoing" ? "bg-mo text-efg" : ph === "Past" ? "bg-bg2 text-tx2" : "bg-af text-br"}`}>{ph}</span>
                  {isBooked(v) && <span className="badge bg-violet-100 text-violet-700">Booked</span>}
                  {over(v) ? <span className="badge bg-ebg text-efg">Over by {v.fmt(v.totals.deficit)}</span> : <span className="badge bg-ev text-ok">Within budget</span>}
                </span>
                <span className="whitespace-nowrap">{!isBooked(v) && <button className="text-tx2 hover:text-df mr-3 text-xs" onClick={() => setDel(v)}>Delete</button>}<Link href={`/trips/${v.it.ItineraryID}`} className="text-br font-medium">Open →</Link></span>
              </div>
            </div>
          ); })}</div>
        : trips.length ? <EmptyResults title="No trips match these filters" onReset={reset} />
        : <div className="box text-center"><h2 className="text-[22px] font-semibold">No trips yet</h2><p className="text-tx2 my-2">Plan your first budget-based itinerary.</p><button className="btn-p" onClick={() => start(first)}>Create New Trip</button></div>}
      </div></main>
      {del && <Modal onClose={() => setDel(null)}><h2 className="text-[22px] font-semibold">Delete this itinerary?</h2><p className="text-tx2">{del.it.ItineraryName} will be removed. You can undo right after.</p><Ends><button className="btn" onClick={() => setDel(null)}>Cancel</button><button className="btn-p" onClick={doDel}>Delete</button></Ends></Modal>}
    </Shell>
  );
}
