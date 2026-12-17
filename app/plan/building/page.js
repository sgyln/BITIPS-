"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import { Ends } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { computeBudget, daysBetween, generate, minFeasible, place } from "@/lib/engine";
import { queryProvider, refsForTrip, storeAvailability } from "@/lib/provider";
import { prefToRow, travelerLimit } from "@/lib/consts";
import { dayFields } from "@/lib/preferences";

// Turns the planner's answers into the stored shape. A day keeps only what differs from the trip answers.
const tripRow = (tp) => (tp ? prefToRow(tp) : {});
const dayRows = (draft) => {
  const base = dayFields(tripRow(draft.tp));
  return Object.fromEntries(Object.entries(draft.dayPrefs || {}).map(([d, v]) => [d, Object.fromEntries(Object.entries(dayFields(prefToRow(v))).filter(([k, x]) => base[k] !== x))]).filter(([, o]) => Object.keys(o).length));
};

const STEPS = ["Sourcing catalog records from curated pilot database…", "Querying the mock provider for availability…", "Checking opening hours and sequencing time blocks…", "Balancing cumulative line items against budget ceiling…"];
export default function BuildingPage() {
  const r = useRouter(), { db, draft, setDraft, commit, flush, user, prefRow, picks, setPicks, toast, failProvider } = useApp();
  const [k, setK] = useState(0), [stop, setStop] = useState(null), started = useRef(false);

  useEffect(() => {
    if (!draft) { r.replace("/plan"); return; }
    if (started.current) return; started.current = true;
    const ts = [1, 2, 3].map((i) => setTimeout(() => setK(i), i * 600));
    (async () => {
      if (!Number.isInteger(draft.trav) || draft.trav < 1 || draft.trav > travelerLimit(db.system_rule)) { toast("The traveler limit has changed. Please review the traveler count."); r.replace("/plan"); return; }
      const dest=place(db,draft.destId),dates=daysBetween(draft.start,draft.end);
      if(!dest||!dates.length||dates.length>db.system_rule.maxDays){toast("Review the dates and reference destination.");r.replace("/plan");return;}
      await new Promise((res) => setTimeout(res, 2000));
      const min = minFeasible(db,draft.destId,dates.length,draft.trav,draft.dayDestinations,dates);
      if(draft.planningMode!=="Manual"&&draft.budget<min&&!draft.allowOverBudget)return setStop({type:"infeasible",min});
      const plan={DestinationID:draft.destId,StartDate:draft.start,EndDate:draft.end,TripPreferences:{DayDestinations:draft.dayDestinations}};
      const refs = draft.planningMode==="Manual"?[]:refsForTrip(db,plan,dates), q = refs.length?await queryProvider(refs, { outage: failProvider.current }):{live:true,results:[]};
      const warnings = [], useTrip = draft.path === "Trip";
      let res; try { res = commit((d) => { const id = generate(d, { prefSource: useTrip ? "Trip" : "Profile", tripPrefs: useTrip ? tripRow(draft.tp) : null, dayPrefs: useTrip ? dayRows(draft) : {}, dayDestinations:draft.dayDestinations, warnings, userId: user.UserID, destId: draft.destId, title: draft.title, origin: draft.origin, start: draft.start, end: draft.end, trav: draft.trav, budget: draft.budget, cur: draft.cur, planningMode: draft.planningMode, isGroupTrip: draft.isGroupTrip, travelers: draft.travelers, picks, avail: storeAvailability(d, refs, q) }); return { id, deficit: computeBudget(d, id).deficit, missed: picks.filter((a) => !d.itinerary_item.some((i) => i.ItineraryID === id && i.ActivityID === a)).map((a) => d.activity.find((x) => x.ActivityID === a)?.ActivityName) }; }); }catch(e){setStop({type:"error",message:e.message||"Could not create your trip."});return;}
      const saveError=await flush(); if(saveError){setStop({type:"error",message:saveError});return;}
      setPicks([]); setDraft(null); r.replace(`/trips/${res.id}`);
      if (res.deficit > 0 && prefRow?.NotifyBudgetAlerts !== false) toast("Budget alert: this plan is over budget. Open the deficit chip to review adjustments.");
      if (warnings.length) toast(warnings.slice(0,3).join(" "));
      else if (res.missed.length) toast(`Couldn't fit: ${res.missed.join(", ")} (opening hours or travel time).`);
      else if (!q.live) toast("Provider unavailable. Used cached records and catalog data.");
    })();
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const raise = () => { setDraft({ ...draft, resumeAt:"budget", budget: Math.ceil(stop.min / 500) * 500 }); r.push("/plan"); };
  const shorten = () => { const e = new Date(draft.end + "T00:00:00Z"); e.setUTCDate(e.getUTCDate() - 1); setDraft({ ...draft, resumeAt:"where", end: e.toISOString().slice(0, 10) < draft.start ? draft.start : e.toISOString().slice(0, 10) }); r.push("/plan"); };
  return (
    <Shell active="Explore">
      <main className="flex-1 grid place-items-center p-4 md:p-8">
        {stop?.type==="error"?<div className="box max-w-[520px]"><h2 className="text-xl font-semibold">Could not create itinerary</h2><p className="text-tx2">{stop.message}</p><button className="btn-p mt-4" onClick={()=>r.push("/plan")}>Review trip</button></div>:stop?.type === "infeasible" ? (
          <div className="box max-w-[520px]"><h2 className="text-[22px] font-semibold">No feasible plan</h2>
            <p className="text-tx2 mt-2">Even the cheapest catalog options need about <b>PHP {Math.round(stop.min).toLocaleString("en-US")}</b> for this trip. Your budget is PHP {draft.budget.toLocaleString("en-US")}.</p>
            <Ends><button className="btn" onClick={shorten}>Shorten Trip</button><button className="btn" onClick={()=>{setDraft({...draft,resumeAt:"review",allowOverBudget:true});r.push("/plan");}}>Continue with budget warning</button><button className="btn-p" onClick={raise}>Increase Budget</button></Ends></div>
        ) : (
          <div className="box w-[400px]"><div className="spin" /><h2 className="text-center text-[22px] font-semibold mt-4">Building your itinerary</h2>
            {STEPS.map((s, j) => <div key={j} className={`flex gap-2.5 mt-3 ${j > k ? "text-tx2" : ""}`}><span className="w-3.5 text-ok">{j < k ? "✓" : j === k ? "◌" : ""}</span><span>{s}</span></div>)}</div>
        )}
      </main>
    </Shell>
  );
}
