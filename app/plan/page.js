"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import DayDestinations from "@/components/DayDestinations";
import { destKey, normalizeDayPlan, targetLabel } from "@/lib/day-destinations";
import Shell from "@/components/Shell";
import { Field } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { daysBetween, fDate, mainDestinations, place } from "@/lib/engine";
import { planSteps, initialPlanStep, budgetInput, budgetNumber, budgetError } from "@/lib/plan-flow";
import { PLAN_PATHS, isoIn, pathOf } from "@/components/useStartPlan";
import { PrefAccordion, PrefSection, SECTIONS, TRIP_SECTIONS, DAY_SECTIONS } from "@/components/PrefSections";
import { describePreferences } from "@/lib/preferences";
import { normalizedPerPersonPerDay } from "@/lib/budget";
import { CURS, DIETARY_OPTIONS, MAX_BUDGET, travelerLimit, rowToPref } from "@/lib/consts";

// One question per screen. Each step validates only its own fields, so people never face a wall of inputs.
// The trip questions only appear on the "Answer a few questions" path, and the per-day screen only when
// the traveler chose to set some days differently.
const PREFERENCE_STEPS = TRIP_SECTIONS.map(k=>[`pref:${k}`,SECTIONS[k].title]);
const stepsFor = f => planSteps(f,PREFERENCE_STEPS);

const budgetClass = (ppd) => (!ppd ? null : ppd < 2000 ? ["Budget-friendly", "bg-ev text-ok"] : ppd < 4500 ? ["Mid-range", "bg-af text-br"] : ["High-end", "bg-mo text-efg"]);

export default function PlanPage() {
  const r = useRouter(), { db, draft, setDraft, picks, prefRow } = useApp();
  const [f, setF] = useState(()=>draft && { path: pathOf(draft.planningMode), tp: rowToPref(prefRow), scope: "trip", dayPrefs: {}, dayDestinations: {}, ...draft, budget:budgetInput(draft.budget) }), [err, setErr] = useState({}), [step, setStep] = useState(()=>draft?initialPlanStep(draft,PREFERENCE_STEPS):0);
  const [openDay, setOpenDay] = useState(null), [openSec, setOpenSec] = useState(null);
  const [travelers, setTravelers] = useState(draft?.travelers || [{ name: "Organizer", dietary: "None", accessibility: "", mandatory: [] }]);
  useEffect(() => { if (!draft) r.replace("/"); }, [draft, r]);
  if (!f) return null;
  const MAX_TRAVELERS = travelerLimit(db.system_rule), maxDays = db.system_rule.maxDays, on = (k, n) => (e) => setF({ ...f, [k]: n ? +e.target.value : e.target.value });
  const bad = (k) => (err[k] ? "border-df" : "");
  const addTrav = () => setTravelers([...travelers, { name: `Traveler ${travelers.length + 1}`, dietary: "None", accessibility: "", mandatory: [] }]);
  const updTrav = (idx, k, val) => setTravelers(travelers.map((t, i) => (i === idx ? { ...t, [k]: val, mandatory: k === "dietary" && val !== "None" ? [val] : t.mandatory } : t)));
  const delTrav = (idx) => setTravelers(travelers.filter((_, i) => i !== idx));
  const setCount=n=>{setF({...f,trav:n,isGroupTrip:n>1&&f.isGroupTrip});setTravelers(t=>t.slice(0,n));};

  const dest = place(db, f.destId);
  const days = f.start && f.end && f.end >= f.start ? daysBetween(f.start, f.end).length : 0;
  const ppd = normalizedPerPersonPerDay(budgetNumber(f.budget) || 0, f.trav || 0, days), cls = budgetClass(ppd);
  const STEPS = stepsFor(f), mode = PLAN_PATHS.find(([k]) => k === f.path) || PLAN_PATHS[0];
  const key = STEPS[Math.min(step, STEPS.length - 1)][0], last = step >= STEPS.length - 1;
  const goTo = (k) => {
    if(k==="how"){setF(old=>({...old,methodChosen:false}));setStep(0);return;}
    setStep(Math.max(0, STEPS.findIndex(([s]) => s === k)));
  };
  const tripDates = f.start && f.end && f.end >= f.start ? daysBetween(f.start, f.end) : [];
  const dayPlan = normalizeDayPlan(db,f.dayDestinations,tripDates,destKey(f.destId));
  const dayCount = Object.keys(f.dayPrefs || {}).filter((d) => tripDates.includes(d)).length;

  const check = (k) => {
    const x = {};
    if (k === "where") {
      if (!dest || dest.Status==="Archived") x.destId="Select a reference destination";
      if (!f.origin.trim()) x.origin = "Where are you coming from?";
      if (!f.start) x.start = "Pick a start date";
      if (!f.end || f.end < f.start) x.end = "End date must be on or after the start"; else if (daysBetween(f.start, f.end).length > maxDays) x.end = `Trips can be up to ${maxDays} days`;
    }
    if(k==="locations"&&tripDates.some(d=>!dayPlan[d]?.length||Array.isArray(f.dayDestinations?.[d])&&!f.dayDestinations[d].length))x.locations="Choose at least one city for each day.";
    if (k === "who" && !(Number.isInteger(f.trav) && f.trav >= 1 && f.trav <= MAX_TRAVELERS)) x.trav = `1 to ${MAX_TRAVELERS} travelers per trip`;
    if (k === "budget") { const error=budgetError(f.budget); if(error)x.budget=error; }
    if (k === "pref:interests" && !f.tp.interests.length) x.interests = "Pick at least one kind of place";
    if (k === "review" && !f.title.trim()) x.title = "Give your trip a name";
    setErr(x); return !Object.keys(x).length;
  };
  const next = () => {
    if (!check(key)) return;
    if(key==="how"){setF(old=>({...old,methodChosen:true}));setStep(0);return;}
    if (key === "budget" && !f.title.trim()) setF({ ...f, title: `${dest?.DestinationName || "My"} trip` });
    setStep(step + 1);
  };
  const submit = (e) => {
    e.preventDefault();
    if (!last) return next();
    for (const [k] of STEPS) if (!check(k)) { goTo(k); return; }
    const dayPrefs = f.path === "Trip" && f.scope === "days" ? Object.fromEntries(Object.entries(f.dayPrefs || {}).filter(([d]) => tripDates.includes(d))) : {};
    setDraft({ ...f, methodChosen:true, resumeAt:"review", budget:budgetNumber(f.budget), title: f.title.trim(), dayPrefs, planningMode: f.path === "Manual" ? "Manual" : picks.length ? "ExploreAndGenerate" : "Automatic", dayDestinations: dayPlan, travelers: f.isGroupTrip && f.trav>1 ? travelers.slice(0,f.trav) : [] }); r.push("/plan/building");
  };

  return (
    <Shell active="Trips" title="Plan a trip">
      <main className="flex-1 overflow-auto p-4 md:p-8">
        <div className="max-w-[560px] mx-auto">
          <h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Plan a trip</h1>
          <p className="text-tx2">{key==="how"?"Choose a planning method":`Step ${Math.min(step,STEPS.length-1)+1} of ${STEPS.length} · ${STEPS[Math.min(step,STEPS.length-1)][1]}`}</p>

          {/* progress */}
          {key!=="how"&&<ol className="flex gap-1.5 mt-3" aria-label="Progress">
            {STEPS.map(([k, l], i) => (
              <li key={k} className="flex-1">
                <button type="button" disabled={i > step} onClick={() => setStep(i)} aria-label={`${l}${i < step ? " (done)" : ""}`} className={`block w-full h-1.5 rounded-full transition-colors ${i <= step ? "bg-br" : "bg-bd"}`} />
              </li>
            ))}
          </ol>}

          <form onSubmit={submit} noValidate className="box mt-5 fx-frame-enter" key={key}>
            {key === "how" && <>
              <h2 className="text-xl font-semibold">How would you like to plan?</h2>
              <p className="text-tx2 text-sm">You can change anything after your itinerary is ready.</p>
              <div role="radiogroup" className="flex flex-col gap-2 mt-4">
                {PLAN_PATHS.map(([k, title, desc]) => { const sel = mode[0] === k; return (
                  <button key={k} type="button" role="radio" aria-checked={sel} onClick={() => setF({ ...f, path: k })} className={`text-left rounded-2xl border p-4 flex gap-3 items-start transition-colors ${sel ? "border-tx bg-bg2" : "border-bd hover:border-tx/30"}`}>
                    <span className={`mt-0.5 w-5 h-5 rounded-full border-2 shrink-0 grid place-items-center ${sel ? "border-tx" : "border-bd"}`}>{sel && <i className="w-2.5 h-2.5 rounded-full bg-tx" />}</span>
                    <span><b className="block">{title}</b><span className="block text-tx2 text-sm mt-0.5">{desc}</span></span>
                  </button>); })}
              </div>
              {picks.length > 0 && <div className="note !mb-0">{f.path === "Manual" ? `The ${picks.length} place${picks.length > 1 ? "s" : ""} you saved stay in your list. Add them to days from the trip page.` : `${picks.length} place${picks.length > 1 ? "s" : ""} you saved will be included.`}</div>}
            </>}

            {key === "where" && <>
              <h2 className="text-xl font-semibold">Where and when?</h2>
              <div className="flex items-center justify-between gap-2 mt-2 text-sm"><span className="text-tx2">Planning: <b className="text-tx">{mode[1]}</b></span><button type="button" className="text-br font-medium whitespace-nowrap" onClick={()=>goTo("how")}>Change method</button></div>
              {picks.length>0&&<div className="note"> {picks.length} saved place{picks.length===1?"":"s"} {f.path==="Manual"?"to add manually":"to prioritize when building your itinerary"}.</div>}
              <Field label="Reference destination" error={err.destId}><select className="input" value={f.destId} onChange={on("destId", 1)}>{mainDestinations(db).map(d=><option key={d.DestinationID} value={d.DestinationID}>{d.City&&d.City!==d.DestinationName?`${d.City} · ${d.DestinationName}`:d.DestinationName}{d.Status==="Limited"?" (limited catalog)":""}</option>)}</select></Field><p className="lab text-tx2">This sets the initial city only. Choose any destinations for each trip day on the next step.</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Start date" error={err.start}><input type="date" min={isoIn(0)} className={`input ${bad("start")}`} value={f.start} onChange={on("start")} /></Field>
                <Field label="End date" error={err.end}><input type="date" min={f.start} className={`input ${bad("end")}`} value={f.end} onChange={on("end")} /></Field>
              </div>
              {days > 0 && <p className="lab text-tx2 mt-2">{days} day{days > 1 ? "s" : ""}</p>}
              <Field label="Traveling from" error={err.origin}><input className={`input ${bad("origin")}`} value={f.origin} onChange={on("origin")} placeholder="e.g. Manila" /></Field>
            </>}

            {key === "locations" && <>
              <h2 className="text-xl font-semibold">Where will you go each day?</h2>
              <p className="text-tx2 text-sm">Choose one or more cities for every day, in travel order. You can change them any time, even after your trip starts. Cities with limited catalog data are still selectable.</p>
              {err.locations&&<div className="note note-w">{err.locations}</div>}
              <div className="flex flex-col gap-4 mt-3">
                {tripDates.map((date,i)=><div key={date} className="rounded-2xl border border-bd p-3">
                  <div className="font-semibold mb-2">Day {i+1} · {fDate(date,{weekday:"short",month:"short",day:"numeric"})}</div>
                  <DayDestinations db={db} value={f.dayDestinations?.[date]??dayPlan[date]} onChange={keys=>setF({...f,dayDestinations:{...(f.dayDestinations||{}),[date]:keys}})}/>
                  <button type="button" className="lab text-br mt-2" onClick={()=>setF({...f,dayDestinations:{...(f.dayDestinations||{}),[date]:[destKey(f.destId)]}})}>Reset to reference destination</button>
                </div>)}
              </div>
            </>}

            {key === "who" && <>
              <h2 className="text-xl font-semibold">Who's going?</h2>
              <Field label="Number of travelers" error={err.trav}>
                <div className="flex items-center gap-3">
                  <button type="button" className="btn-sm !px-0 w-10" aria-label="Fewer travelers" onClick={() => setCount(Math.max(1,(f.trav||1)-1))}>−</button>
                  <span className="text-xl font-semibold w-8 text-center">{f.trav}</span>
                  <button type="button" className="btn-sm !px-0 w-10" aria-label="More travelers" onClick={() => setCount(Math.min(MAX_TRAVELERS,(f.trav||1)+1))}>+</button>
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
              <Field label="Total budget (PHP)" error={err.budget}><input type="number" inputMode="decimal" min={1000} max={MAX_BUDGET} step="0.01" className={`input text-lg ${bad("budget")}`} value={f.budget} onChange={on("budget")} /></Field>
              {cls && <div className="note flex items-center gap-2 flex-wrap"><span>≈ <b className="text-tx">₱{Math.round(ppd).toLocaleString("en-US")}</b> per person, per day</span><span className={`badge ${cls[1]}`}>{cls[0]}</span></div>}
              <Field label="Show prices in"><select className="input" value={f.cur} onChange={on("cur")}>{Object.keys(CURS).map((c) => <option key={c}>{c}</option>)}</select></Field>
            </>}

            {key === "scope" && <>
              <h2 className="text-xl font-semibold">Same plan every day?</h2>
              <p className="text-tx2 text-sm">Next we'll ask a few questions about this trip. Your saved preferences are filled in, so you only change what's different.</p>
              <div role="radiogroup" className="flex flex-col gap-2 mt-4">
                {[["trip", "Use the same answers for the whole trip", "Simplest. Every day follows the same preferences."], ["days", "Set some days differently", `After the questions, you can change what you do, the pace and food for any of the ${tripDates.length} days.`]].map(([k, t, d]) => { const sel = (f.scope || "trip") === k; return (
                  <button key={k} type="button" role="radio" aria-checked={sel} onClick={() => setF({ ...f, scope: k })} className={`text-left rounded-2xl border p-4 ${sel ? "border-tx bg-bg2" : "border-bd hover:border-tx/30"}`}><b className="block">{t}</b><span className="text-tx2 text-sm">{d}</span></button>); })}
              </div>
            </>}

            {key.startsWith("pref:") && <>
              <h2 className="text-xl font-semibold">{SECTIONS[key.slice(5)].heading}</h2>
              <p className="text-tx2 text-sm">For this trip{f.scope === "days" ? ", unless you change a day later" : ""}.</p>
              <PrefSection k={key.slice(5)} value={f.tp} onChange={(tp) => setF({ ...f, tp })} />
              {err.interests && key === "pref:interests" && <p className="text-df text-sm mt-2" role="alert">{err.interests}</p>}
            </>}

            {key === "days" && <>
              <h2 className="text-xl font-semibold">Change any day?</h2>
              <p className="text-tx2 text-sm">Days you don't change follow your trip answers. Stays, budget and needs stay the same for the whole trip.</p>
              <div className="flex flex-col gap-2 mt-4">
                {tripDates.map((d, i) => {
                  const own = f.dayPrefs?.[d], isOpen = openDay === d;
                  const setDay = (v) => setF({ ...f, dayPrefs: { ...f.dayPrefs, [d]: v } });
                  const clear = () => { const x = { ...f.dayPrefs }; delete x[d]; setF({ ...f, dayPrefs: x }); setOpenDay(null); };
                  return (
                    <div key={d} className={`rounded-2xl border ${isOpen ? "border-tx" : "border-bd"}`}>
                      <div className="flex items-center justify-between gap-3 p-3">
                        <span className="min-w-0"><b className="block">Day {i + 1} · {fDate(d)}</b><span className="text-tx2 text-sm block truncate">{own ? DAY_SECTIONS.map((k) => SECTIONS[k].sum(own)).join(" · ") : "Same as the whole trip"}</span></span>
                        <span className="flex gap-3 shrink-0">
                          {own && <button type="button" className="text-tx2 text-sm" onClick={clear}>Reset</button>}
                          <button type="button" className="text-br text-sm font-medium" onClick={() => { if (!own) setDay({ ...f.tp }); setOpenDay(isOpen ? null : d); setOpenSec(null); }}>{isOpen ? "Done" : own ? "Edit" : "Change this day"}</button>
                        </span>
                      </div>
                      {isOpen && own && <div className="px-3 pb-3"><PrefAccordion value={own} onChange={setDay} keys={DAY_SECTIONS} open={openSec} setOpen={setOpenSec} /></div>}
                    </div>
                  );
                })}
              </div>
            </>}

            {key === "saved" && <>
              <h2 className="text-xl font-semibold">We'll use your saved preferences</h2>
              <p className="text-tx2 text-sm">These come from your profile. You can change them there anytime.</p>
              <dl className="mt-3">{describePreferences(prefRow || {}).map(([k, v]) => <div key={k} className="row"><dt className="text-tx2">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>
              <button type="button" className="btn-sm mt-4" onClick={() => {setF({...f,path:"Trip",methodChosen:true});setStep(STEPS.findIndex(([k])=>k==="saved"));}}>Answer questions for this trip instead</button>
            </>}

            {key === "review" && <>
              <h2 className="text-xl font-semibold">Ready to go?</h2>
              <Field label="Trip name" error={err.title}><input className={`input ${bad("title")}`} value={f.title} onChange={on("title")} placeholder="e.g. Weekend Heritage Escape" /></Field>
              <dl className="mt-4">
                {[
                  ["Planning", mode[1], "how"],
                  ["Reference destination", dest?.DestinationName, "where"],
                  ...tripDates.map((d,i)=>[`Day ${i+1} destinations`,dayPlan[d].map(k=>targetLabel(db,k)).join(" → "),"locations"]),
                  ["Dates", f.start && f.end ? `${fDate(f.start)} – ${fDate(f.end)} · ${days} day${days > 1 ? "s" : ""}` : "", "where"],
                  ["Travelers", `${f.trav}${f.isGroupTrip ? " · special needs noted" : ""}`, "who"],
                  ["Budget", `₱${Number(f.budget).toLocaleString("en-US")}${cls ? ` · ${cls[0]}` : ""}`, "budget"],
                  ...(f.path === "Trip" ? [...TRIP_SECTIONS.map((k) => [SECTIONS[k].title, SECTIONS[k].sum(f.tp), `pref:${k}`]), ["Days", f.scope === "days" && dayCount ? `${dayCount} day${dayCount > 1 ? "s" : ""} set differently` : "Same every day", "scope"]] : []),
                  ...(f.path === "Profile" ? [["Preferences", "Your saved preferences", "saved"]] : []),
                ].map(([k, v, s]) => (
                  <div key={k} className="row items-center">
                    <dt className="text-tx2">{k}</dt>
                    <dd className="text-right"><b>{v}</b> <button type="button" className="text-br text-xs font-medium ml-2 hover:underline" onClick={() => goTo(s)}>Edit</button></dd>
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
