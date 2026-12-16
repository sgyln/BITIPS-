"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import { Ends, Field } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { daysBetween, mainDestinations } from "@/lib/engine";
import { PLAN_MODES, isoIn } from "@/components/useStartPlan";
import { normalizedPerPersonPerDay } from "@/lib/budget";
import { CURS, DIETARY_OPTIONS } from "@/lib/consts";

export default function PlanPage() {
  const r = useRouter(), { db, draft, setDraft, picks } = useApp();
  const [f, setF] = useState(draft), [err, setErr] = useState({});
  const [travelers, setTravelers] = useState(draft?.travelers || [{ name: "Organizer", dietary: "None", accessibility: "", mandatory: [] }]);
  useEffect(() => { if (!draft) r.replace("/"); }, [draft, r]);
  if (!f) return null;
  const maxDays = db.system_rule.maxDays, on = (k, n) => (e) => setF({ ...f, [k]: n ? +e.target.value : e.target.value });
  const bad = (k) => (err[k] ? "border-df" : "");
  const addTrav = () => setTravelers([...travelers, { name: `Traveler ${travelers.length + 1}`, dietary: "None", accessibility: "", mandatory: [] }]);
  const updTrav = (idx, k, val) => setTravelers(travelers.map((t, i) => (i === idx ? { ...t, [k]: val, mandatory: k === "dietary" && val !== "None" ? [val] : t.mandatory } : t)));
  const submit = (e) => {
    e.preventDefault(); const x = {};
    if (!f.title.trim()) x.title = "Give your trip a title"; if (!f.origin.trim()) x.origin = "Enter your origin"; if (!f.start) x.start = "Pick a start date";
    if (!f.end || f.end < f.start) x.end = "End date must be on or after start"; else if (daysBetween(f.start, f.end).length > maxDays) x.end = `Trips are limited to ${maxDays} days`;
    if (!(f.trav >= 1 && f.trav <= 10)) x.trav = "1 to 10 travelers"; if (!(f.budget >= 1000)) x.budget = "Enter a budget of at least 1,000 PHP";
    setErr(x); if (Object.keys(x).length) return;
    setDraft({ ...f, title: f.title.trim(), travelers: f.isGroupTrip ? travelers : [] }); r.push("/plan/building");
  };
  return (
    <Shell active="Explore">
      <main className="flex-1 overflow-auto p-4 md:p-8">
        <h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Plan a trip</h1>
        <p className="text-tx2">Trip parameters feed the rule-based generator. Your saved preferences weight the options.{picks.length ? ` ${picks.length} queued activit${picks.length > 1 ? "ies" : "y"} will be included.` : ""}</p>
        <form onSubmit={submit} noValidate className="box max-w-[640px] mt-4">
          <div className="lab text-tx2 mb-1.5">How do you want to plan?</div>
          <div role="radiogroup" className="grid sm:grid-cols-3 gap-2 mb-1">
            {PLAN_MODES.map(([k, title, desc]) => { const on = (f.planningMode || "Automatic") === k; return (
              <button key={k} type="button" role="radio" aria-checked={on} onClick={() => setF({ ...f, planningMode: k })} className={`text-left rounded-2xl border p-3 transition-colors ${on ? "border-tx bg-bg2" : "border-bd hover:border-tx/30"}`}>
                <b className="block text-[13px]">{on ? "● " : "○ "}{title}</b><span className="block lab text-tx2 mt-1 font-normal">{desc}</span>
              </button>); })}
          </div>
          <Field label="Trip title" error={err.title}><input className={`input ${bad("title")}`} value={f.title} onChange={on("title")} placeholder="e.g. Weekend Heritage Escape" /></Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Origin" error={err.origin}><input className={`input ${bad("origin")}`} value={f.origin} onChange={on("origin")} /></Field>
            <Field label="Destination"><select className="input" value={f.destId} onChange={on("destId", 1)}>{mainDestinations(db).map((d) => <option key={d.DestinationID} value={d.DestinationID}>{d.DestinationName}{d.Status === "Limited" ? " (map only)" : ""}</option>)}</select></Field>
            <Field label="Start date" error={err.start}><input type="date" min={isoIn(0)} className={`input ${bad("start")}`} value={f.start} onChange={on("start")} /></Field>
            <Field label="End date" error={err.end}><input type="date" className={`input ${bad("end")}`} value={f.end} onChange={on("end")} /></Field>
            <Field label="Travelers" error={err.trav}><input type="number" min="1" max="10" className={`input ${bad("trav")}`} value={f.trav} onChange={on("trav", 1)} /></Field>
            <Field label="Total budget (PHP)" error={err.budget}><input type="number" className={`input ${bad("budget")}`} value={f.budget} onChange={on("budget", 1)} /></Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Display currency"><select className="input" value={f.cur} onChange={on("cur")}>{Object.keys(CURS).map((c) => <option key={c}>{c}</option>)}</select></Field>
          </div>
          {(() => {
            const days = f.start && f.end && f.end >= f.start ? daysBetween(f.start, f.end).length : 0, ppd = normalizedPerPersonPerDay(f.budget || 0, f.trav || 0, days);
            const cls = !ppd ? null : ppd < 2000 ? ["Budget-friendly", "bg-ev text-ok"] : ppd < 4500 ? ["Mid-range", "bg-af text-br"] : ["High-end", "bg-mo text-efg"];
            return cls && <div className="note flex items-center gap-2 flex-wrap !my-2"><span>About <b className="text-tx">₱{Math.round(ppd).toLocaleString("en-US")}</b> per person per day</span><span className={`badge ${cls[1]}`}>{cls[0]}</span><span className="lab">Used to pick lodging, meals and activities in your price range.</span></div>;
          })()}
          <div className="flex gap-2 flex-wrap mt-2">
            <button type="button" onClick={() => setF({ ...f, isGroupTrip: !f.isGroupTrip })} className={`chip ${f.isGroupTrip ? "chip-on" : ""}`}>{f.isGroupTrip ? "✓ " : ""}Group trip (individual requirements)</button>
          </div>
          {f.isGroupTrip && (
            <div className="mt-3 p-3 rounded-2xl bg-bg2 flex flex-col gap-2">
              <div className="flex justify-between items-center"><b className="lab">Group Travelers &amp; Mandatory Requirements</b><button type="button" className="btn-sm" onClick={addTrav}>+ Add traveler</button></div>
              {travelers.map((t, idx) => (
                <div key={idx} className="grid sm:grid-cols-3 gap-2">
                  <input className="input" value={t.name} onChange={(e) => updTrav(idx, "name", e.target.value)} placeholder="Traveler name" />
                  <select className="input" value={t.dietary} onChange={(e) => updTrav(idx, "dietary", e.target.value)}>{DIETARY_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}</select>
                  <input className="input" value={t.accessibility} onChange={(e) => updTrav(idx, "accessibility", e.target.value)} placeholder="Accessibility (optional)" />
                </div>
              ))}
            </div>
          )}
          <Ends><button type="button" className="btn" onClick={() => r.push("/")}>Cancel</button><button className="btn-p">{f.planningMode === "Manual" ? "Create manual itinerary" : "Generate itinerary"}</button></Ends>
        </form>
      </main>
    </Shell>
  );
}
