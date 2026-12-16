"use client";
import { useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import { Chips, EmptyResults, Select } from "@/components/Filters";
import { useApp } from "@/components/Providers";
import { dateRange, place } from "@/lib/engine";

// Every trip the traveler has made, including finished and deleted ones, and what happened on each.
// The activity list comes from the audit log, which records each change as it happens.
const LABEL = {
  ITINERARY_GENERATED: "Trip built", MANUAL_ITINERARY_CREATED: "Empty trip created", ITINERARY_UPDATED: "Trip details changed",
  ITINERARY_DELETED: "Trip deleted", DAY_REGENERATED: "Day rebuilt", BUDGET_ADJUSTED: "Budget adjustments accepted",
  LODGING_CHANGED: "Lodging changed", PDF_EXPORT: "PDF saved", BOOKING_CONFIRMED: "Trip booked", PAYMENT_SUCCESS: "Payment made",
  PREFERENCES_UPDATED: "Preferences saved", SETTINGS_UPDATED: "Settings changed", PROFILE_UPDATED: "Profile changed",
  LOGIN: "Signed in", LOGOUT: "Signed out", ACCOUNT_CREATED: "Account created",
};
const nice = (t) => LABEL[t] || String(t || "").toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const how = (it) => (it.PlanningMode === "Manual" ? "Planned myself" : it.PreferenceSource === "Trip" ? "From trip questions" : it.PlanningMode === "ExploreAndGenerate" ? "From saved places and preferences" : "From saved preferences");
const today = () => new Date().toISOString().slice(0, 10);
const stateOf = (it) => (it.Status === "Deleted" ? "Deleted" : it.Status === "Booked" ? "Booked" : it.EndDate < today() ? "Finished" : "Planned");
const STATE_CLS = { Deleted: "bg-bg2 text-tx2", Booked: "bg-violet-100 text-violet-700", Finished: "bg-ev text-ok", Planned: "bg-af text-br" };

export default function HistoryPage() {
  const { db, user } = useApp();
  const [view, setView] = useState("Trips"), [state, setState] = useState("All"), [trip, setTrip] = useState("All");
  const trips = db.itinerary.filter((i) => i.UserID === user.UserID).sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt)) || b.ItineraryID - a.ItineraryID);
  const shown = trips.filter((t) => state === "All" || stateOf(t) === state);
  const logs = (db.audit_log || []).filter((l) => l.UserID === user.UserID && (trip === "All" || String(l.ItineraryID) === trip)).sort((a, b) => String(b.ActionDateTime).localeCompare(String(a.ActionDateTime)));
  const nameOf = (id) => trips.find((t) => t.ItineraryID === id)?.ItineraryName;
  const count = (s) => trips.filter((t) => s === "All" || stateOf(t) === s).length;

  return (
    <Shell active="Trips" title="Trip history">
      <main className="flex-1 overflow-auto p-4 md:p-8"><div className="max-w-[900px] mx-auto flex flex-col gap-4">
        <div className="flex justify-between items-end gap-3 flex-wrap">
          <div><h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">History</h1><p className="text-tx2">Every trip you've made and what changed on it.</p></div>
          <Link href="/trips" className="btn-sm flex items-center">← My Trips</Link>
        </div>
        <div role="tablist" className="flex gap-1 border-b border-bd">
          {[["Trips", "Trips"], ["Activity", "Activity log"]].map(([k, l]) => <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)} className={`px-3.5 py-2.5 -mb-px border-b-2 font-semibold ${view === k ? "border-tx text-tx" : "border-transparent text-tx2"}`}>{l}</button>)}
        </div>

        {view === "Trips" && <>
          <Chips small options={["All", "Planned", "Booked", "Finished", "Deleted"].map((s) => [s, s === "All" ? "All trips" : s, count(s)])} value={state} onChange={setState} />
          {shown.map((t) => { const st = stateOf(t); return (
            <div key={t.ItineraryID} className="box flex flex-wrap items-center gap-3 justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap"><b>{t.ItineraryName}</b><span className={`badge ${STATE_CLS[st]}`}>{st}</span></div>
                <div className="lab text-tx2">{place(db, t.DestinationID)?.DestinationName} · {dateRange(t.StartDate, t.EndDate)} · {t.NumberOfTravelers} traveler{t.NumberOfTravelers > 1 ? "s" : ""}</div>
                <div className="lab text-tx2">{how(t)}{t.CreatedAt ? ` · created ${String(t.CreatedAt).slice(0, 10)}` : ""}</div>
              </div>
              <div className="flex gap-2">
                <button className="btn-sm" onClick={() => { setTrip(String(t.ItineraryID)); setView("Activity"); }}>Activity</button>
                {st !== "Deleted" && <Link href={`/trips/${t.ItineraryID}`} className="btn-sm flex items-center">Open</Link>}
              </div>
            </div>); })}
          {!shown.length && <EmptyResults title="No trips here yet" hint="Trips you plan show up here, even after they're finished or deleted." />}
        </>}

        {view === "Activity" && <>
          <Select label="Trip" value={trip} onChange={setTrip} options={[["All", "All activity"], ...trips.map((t) => [String(t.ItineraryID), t.ItineraryName])]} className="max-w-[360px]" />
          <ol className="box !p-0 divide-y divide-bd">
            {logs.map((l) => (
              <li key={l.AuditLogID} className="p-3 flex justify-between gap-3">
                <div className="min-w-0"><b className="block">{nice(l.ActionType)}</b><span className="text-tx2 text-sm break-words">{l.ActionDescription}{l.ItineraryID && trip === "All" && nameOf(l.ItineraryID) && !String(l.ActionDescription).includes(nameOf(l.ItineraryID)) ? ` · ${nameOf(l.ItineraryID)}` : ""}</span></div>
                <span className="lab text-tx2 shrink-0 text-right">{new Date(l.ActionDateTime).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}{l.ActivityStatus && l.ActivityStatus !== "Success" ? <><br />{l.ActivityStatus}</> : null}</span>
              </li>
            ))}
            {!logs.length && <li className="p-4 text-tx2">{trip === "All" ? "No activity recorded yet." : "No activity recorded for this trip yet. Changes made before this update aren't linked to a trip."}</li>}
          </ol>
        </>}
      </div></main>
    </Shell>
  );
}
