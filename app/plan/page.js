"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import { Field } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { daysBetween, fDate, mainDestinations, place } from "@/lib/engine";
import { PLAN_MODES, isoIn } from "@/components/useStartPlan";
import { normalizedPerPersonPerDay } from "@/lib/budget";
import { CURS, DIETARY_OPTIONS, MAX_BUDGET, MAX_TRAVELERS } from "@/lib/consts";

// One question per screen. Each step validates only its own fields, so people never face a wall of inputs.
const STEPS = [
  ["how", "How to plan"],
  ["where", "Where & when"],
  ["who", "Who's going"],
  ["budget", "Budget"],
  ["review", "Review"],
];

const budgetClass = (ppd) => (!ppd ? null : ppd < 2000 ? ["Budget-friendly", "bg-ev text-ok"] : ppd < 4500 ? ["Mid-range", "bg-af text-br"] : ["High-end", "bg-mo text-efg"]);

export default function PlanPage() {
  const r = useRouter(), { db, draft, setDraft, picks } = useApp();
  const [f, setF] = useState(draft), [err, setErr] = useState({}), [step, setStep] = useState(0);
  const [travelers, setTravelers] = useState(draft?.travelers || [{ name: "Organizer", dietary: "None", accessibility: "", mandatory: [] }]);
  useEffect(() => { if (!draft) r.replace("/"); }, [draft, r]);
  if (!f) return null;
  const maxDays = db.system_rule.maxDays, on = (k, n) => (e) => setF({ ...f, [k]: n ? +e.target.value : e.target.value });
  const bad = (k) => (err[k] ? "border-df" : "");
  const addTrav = () => setTravelers([...travelers, { name: `Traveler ${travelers.length + 1}`, dietary: "None", accessibility: "", mandatory: [] }]);
  const updTrav = (idx, k, val) => setTravelers(travelers.map((t, i) => (i === idx ? { ...t, [k]: val, mandatory: k === "dietary" && val !== "None" ? [val] : t.mandatory } : t)));
  const delTrav = (idx) => setTravelers(travelers.filter((_, i) => i !== idx));

  const dest = place(db, f.destId);
  const days = f.start && f.end && f.end >= f.start ? daysBetween(f.start, f.end).length : 0;
  const ppd = normalizedPerPersonPerDay(f.budget || 0, f.trav || 0, days), cls = budgetClass(ppd);
  const mode = PLAN_MODES.find(([k]) => k === (f.planningMode || "Automatic"));
  const key = STEPS[step][0], last = step === STEPS.length - 1;

  const check = (k) => {
    const x = {};
    if (k === "where") {
      if (!f.origin.trim()) x.origin = "Where are you coming from?";
      if (!f.start) x.start = "Pick a start date";
      if (!f.end || f.end < f.start) x.end = "End date must be on or after the start"; else if (daysBetween(f.start, f.end).length > maxDays) x.end = `Trips can be up to ${maxDays} days`;
    }
    if (k === "who" && !(Number.isInteger(f.trav) && f.trav >= 1 && f.trav <= MAX_TRAVELERS)) x.trav = `1 to ${MAX_TRAVELERS} travelers per trip`;
    if (k === "budget") { const b = Number(f.budget); if (!Number.isFinite(b) || b < 1000) x.budget = "Enter a number of at least 1,000 PHP"; else if (b > MAX_BUDGET) x.budget = "Enter at most 10,000,000 PHP"; }
    if (k === "review" && !f.title.trim()) x.title = "Give your trip a name";
    setErr(x); return !Object.keys(x).length;
  };
  const next = () => {
    if (!check(key)) return;
    if (key === "budget" && !f.title.trim()) setF({ ...f, title: `${dest?.DestinationName || "My"} trip` });
    setStep(step + 1);
  };
  const submit = (e) => {
    e.preventDefault();
    if (!last) return next();
    for (const [k] of STEPS) if (!check(k)) { setStep(STEPS.findIndex(([s]) => s === k)); return; }
    setDraft({ ...f, title: f.title.trim(), travelers: f.isGroupTrip ? travelers : [] }); r.push("/plan/building");
  };

  return (
    <Shell active="Trips" title="Plan a trip">
      <main className="flex-1 overflow-auto p-4 md:p-8">
        <div className="max-w-[560px] mx-auto">
          <h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Plan a trip</h1>
          <p className="text-tx2">Step {step + 1} of {STEPS.length} · {STEPS[step][1]}</p>

          {/* progress */}
          <ol className="flex gap-1.5 mt-3" aria-label="Progress">
            {STEPS.map(([k, l], i) => (
              <li key={k} className="flex-1">
                <button type="button" disabled={i > step} onClick={() => setStep(i)} aria-label={`${l}${i < step ? " (done)" : ""}`} className={`block w-full h-1.5 rounded-full transition-colors ${i <= step ? "bg-br" : "bg-bd"}`} />
              </li>
            ))}
          </ol>

          <form onSubmit={submit} noValidate className="box mt-5 fx-frame-enter" key={key}>
            {key === "how" && <>
              <h2 className="text-xl font-semibold">How would you like to plan?</h2>
              <p className="text-tx2 text-sm">You can change anything after your itinerary is ready.</p>
              <div role="radiogroup" className="flex flex-col gap-2 mt-4">
                {PLAN_MODES.map(([k, title, desc]) => { const sel = mode[0] === k; return (
                  <button key={k} type="button" role="radio" aria-checked={sel} onClick={() => setF({ ...f, planningMode: k })} className={`text-left rounded-2xl border p-4 flex gap-3 items-start transition-colors ${sel ? "border-tx bg-bg2" : "border-bd hover:border-tx/30"}`}>
                    <span className={`mt-0.5 w-5 h-5 rounded-full border-2 shrink-0 grid place-items-center ${sel ? "border-tx" : "border-bd"}`}>{sel && <i className="w-2.5 h-2.5 rounded-full bg-tx" />}</span>
                    <span><b className="block">{title}</b><span className="block text-tx2 text-sm mt-0.5">{desc}</span></span>
                  </button>); })}
              </div>
              {picks.length > 0 && <div className="note !mb-0">{picks.length} place{picks.length > 1 ? "s" : ""} you saved will be included.</div>}
            </>}

            {key === "where" && <>
              <h2 className="text-xl font-semibold">Where and when?</h2>
              <Field label="Destination"><select className="input" value={f.destId} onChange={on("destId", 1)}>{mainDestinations(db).map((d) => <option key={d.DestinationID} value={d.DestinationID} disabled={d.Status === "Limited"}>{d.DestinationName}{d.Status === "Limited" ? " (map browsing only)" : ""}</option>)}</select></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Start date" error={err.start}><input type="date" min={isoIn(0)} className={`input ${bad("start")}`} value={f.start} onChange={on("start")} /></Field>
                <Field label="End date" error={err.end}><input type="date" min={f.start} className={`input ${bad("end")}`} value={f.end} onChange={on("end")} /></Field>
              </div>
              {days > 0 && <p className="lab text-tx2 mt-2">{days} day{days > 1 ? "s" : ""}</p>}
              <Field label="Traveling from" error={err.origin}><input className={`input ${bad("origin")}`} value={f.origin} onChange={on("origin")} placeholder="e.g. Manila" /></Field>
            </>}

            {key === "who" && <>
              <h2 className="text-xl font-semibold">Who's going?</h2>
              <Field label="Number of travelers" error={err.trav}>
                <div className="flex items-center gap-3">
                  <button type="button" className="btn-sm !px-0 w-10" aria-label="Fewer travelers" onClick={() => setF({ ...f, trav: Math.max(1, (f.trav || 1) - 1) })}>−</button>
                  <span className="text-xl font-semibold w-8 text-center">{f.trav}</span>
                  <button type="button" className="btn-sm !px-0 w-10" aria-label="More travelers" onClick={() => setF({ ...f, trav: Math.min(MAX_TRAVELERS, (f.trav || 1) + 1) })}>+</button>
                </div>
              </Field>
              {f.trav > 1 && <>
                <label className="flex items-start gap-3 mt-5 cursor-pointer">
                  <input type="checkbox" className="mt-1 w-4 h-4" checked={!!f.isGroupTrip} onChange={() => setF({ ...f, isGroupTrip: !f.isGroupTrip })} />
                  <span><b className="block">Someone has special needs</b><span className="text-tx2 text-sm">Diet (e.g. vegan) or accessibility. We'll only pick places that work for everyone.</span></span>
                </label>
                {f.isGroupTrip && (
                  <div className="mt-3 flex flex-col gap-2">
                    {travelers.map((t, idx) => (
                      <div key={idx} className="rounded-2xl border border-bd p-3 flex flex-col gap-2">
                        <div className="flex gap-2"><input className="input !h-10" aria-label={`Traveler ${idx + 1} name`} value={t.name} onChange={(e) => updTrav(idx, "name", e.target.value)} placeholder="Name" />{travelers.length > 1 && <button type="button" className="text-tx2 px-2" aria-label={`Remove traveler ${idx + 1}`} onClick={() => delTrav(idx)}>✕</button>}</div>
                        <div className="grid grid-cols-2 gap-2">
                          <select className="input !h-10" aria-label={`Traveler ${idx + 1} diet`} value={t.dietary} onChange={(e) => updTrav(idx, "dietary", e.target.value)}>{DIETARY_OPTIONS.map((d) => <option key={d} value={d}>{d === "None" ? "No diet needs" : d}</option>)}</select>
                          <input className="input !h-10" aria-label={`Traveler ${idx + 1} accessibility needs`} value={t.accessibility} onChange={(e) => updTrav(idx, "accessibility", e.target.value)} placeholder="Accessibility (optional)" />
                        </div>
                      </div>
                    ))}
                    {travelers.length < f.trav && <button type="button" className="btn-sm self-start" onClick={addTrav}>+ Add another person</button>}
                  </div>
                )}
              </>}
            </>}

            {key === "budget" && <>
              <h2 className="text-xl font-semibold">What's your total budget?</h2>
              <p className="text-tx2 text-sm">For the whole group, including stays, food, activities and getting around.</p>
              <Field label="Total budget (PHP)" error={err.budget}><input type="number" inputMode="numeric" className={`input text-lg ${bad("budget")}`} value={f.budget} onChange={on("budget", 1)} /></Field>
              {cls && <div className="note flex items-center gap-2 flex-wrap"><span>≈ <b className="text-tx">₱{Math.round(ppd).toLocaleString("en-US")}</b> per person, per day</span><span className={`badge ${cls[1]}`}>{cls[0]}</span></div>}
              <Field label="Show prices in"><select className="input" value={f.cur} onChange={on("cur")}>{Object.keys(CURS).map((c) => <option key={c}>{c}</option>)}</select></Field>
            </>}

            {key === "review" && <>
              <h2 className="text-xl font-semibold">Ready to go?</h2>
              <Field label="Trip name" error={err.title}><input className={`input ${bad("title")}`} value={f.title} onChange={on("title")} placeholder="e.g. Weekend Heritage Escape" /></Field>
              <dl className="mt-4">
                {[
                  ["Planning", mode[1], 0],
                  ["Destination", dest?.DestinationName, 1],
                  ["Dates", f.start && f.end ? `${fDate(f.start)} – ${fDate(f.end)} · ${days} day${days > 1 ? "s" : ""}` : "", 1],
                  ["Travelers", `${f.trav}${f.isGroupTrip ? " · special needs noted" : ""}`, 2],
                  ["Budget", `₱${Number(f.budget).toLocaleString("en-US")}${cls ? ` · ${cls[0]}` : ""}`, 3],
                ].map(([k, v, s]) => (
                  <div key={k} className="row items-center">
                    <dt className="text-tx2">{k}</dt>
                    <dd className="text-right"><b>{v}</b> <button type="button" className="text-br text-xs font-medium ml-2 hover:underline" onClick={() => setStep(s)}>Edit</button></dd>
                  </div>
                ))}
              </dl>
            </>}

            <div className="flex justify-between gap-2 mt-6">
              <button type="button" className="btn" onClick={() => (step ? setStep(step - 1) : r.push("/"))}>{step ? "← Back" : "Cancel"}</button>
              <button className="btn-p">{last ? (mode[0] === "Manual" ? "Create my itinerary" : "Build my itinerary") : "Continue →"}</button>
            </div>
          </form>
        </div>
      </main>
    </Shell>
  );
}
