"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import MapView from "@/components/MapView";
import { AdjustModal, EditModal, ExportModal } from "@/components/TripModals";
import DayDestinations from "@/components/DayDestinations";
import { targetCatalog, targetOptions, targetMatches, tripTargetKeys } from "@/lib/day-destinations";
import { travelerCatalog } from "@/lib/catalog";
import LodgingModal from "@/components/LodgingModal";
import RatePrompt, { markPrompted, saveReview, wasPrompted } from "@/components/RatePrompt";
import PlaceExtras, { ratingLine } from "@/components/PlaceExtras";
import { describePreferences, tripPreferences } from "@/lib/preferences";
import { Ends, Field, Icon, Modal, Thumb } from "@/components/ui";
import { Chips, EmptyResults, PRICE_OPTS, SearchBox, Select, matchPrice } from "@/components/Filters";
import { Tip } from "@/components/Guide";
import { useApp } from "@/components/Providers";
import { BD, DIETARY_OPTIONS, FEEDBACK_SCOPES } from "@/lib/consts";
import { canReview, myReview } from "@/lib/attributes";
import { insert, now } from "@/lib/db";
import { addStop, kindOf, setDayDestinations, recalc, regenerateDay, dateRange, fD, fDate, fT, place, removeItem, retimeItem, swapItem, swapOptions, toMin, viewTrip, regionOf, setLegTransport } from "@/lib/engine";
import { advanceItemStatus, canReviewItem, isDayResolved } from "@/lib/monitoring";
import { processFeedback } from "@/lib/feedback";
import { filterGroupMeals, summarizeGroupRequirements } from "@/lib/group";
import { queryProvider, refsForTrip, sourceBadge, storeAvailability } from "@/lib/provider";
import { daysBetween } from "@/lib/engine";
import { costFor, priceText } from "@/lib/pricing";

const SLOTS = [["M", "Morning", "bg-mo"], ["A", "Afternoon", "bg-af"], ["E", "Evening", "bg-ev"]];
const STATUS_CLS = { "In progress": "bg-mo text-efg", Completed: "bg-ev text-ok", Skipped: "bg-bg2 text-tx2", Cancelled: "bg-bg2 text-tx2" };
const slotOf = (t) => (toMin(t) < 720 ? "M" : toMin(t) < 1020 ? "A" : "E");

export default function StudioPage() {
  const { id } = useParams(), itId = Number(id), r = useRouter(), A = useApp(), { db, commit, toast, failProvider } = A;
  const [day, setDay] = useState(0), [m, setM] = useState(null), [busy, setBusy] = useState(false);
  const v = viewTrip(db, itId);
  // Plan = shape the itinerary (swap, add, lodging). Track = use it on the trip (start, done, skip, review).
  const tdy = new Date().toISOString().slice(0, 10);
  const [mode, setMode] = useState(() => (v && v.it.StartDate <= tdy ? "Track" : "Plan"));
  const [show, setShow] = useState("All");
  const [prompt, setPrompt] = useState(null);
  // Which day (if any) just finished: every stop done, skipped or cancelled. Worked out before the
  // early return below so the pop-up hook always runs in the same order.
  const curDay = v?.days?.[Math.min(day, (v?.days?.length || 1) - 1)];
  const doneDate = curDay && curDay.stops.length && isDayResolved(curDay.stops.map((s) => s.item)) ? curDay.date : null;
  const dayRated = !!doneDate && (db.itinerary_feedback || []).some((f) => f.ItineraryID === itId && f.TripDate === doneDate && f.FeedbackScope === "EndOfDay");
  useEffect(() => {
    if (mode !== "Track" || !doneDate || dayRated || prompt || wasPrompted(`${itId}:day:${doneDate}`)) return;
    const t = setTimeout(() => setPrompt((p) => p || { k: "day" }), 600);
    return () => clearTimeout(t);
  }, [mode, doneDate, dayRated, prompt, itId]);
  useEffect(() => {
    const h = (e) => {
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || m || e.metaKey || e.ctrlKey) return;
      if (e.key === "a") setM({ k: "add" });
      if (e.key === "f") { failProvider.current = !failProvider.current; toast(failProvider.current ? "Failure simulation ON: provider outage" : "Failure simulation off"); }
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [m, failProvider, toast]);
  if (!v || v.it.UserID !== A.user.UserID || v.it.Status === "Deleted") return <Shell active="Trips" title="Trip not found"><main className="p-8"><div className="box max-w-[520px]"><h1 className="text-[22px] font-semibold">Trip not found</h1><p className="text-tx2 mt-1">It may have been deleted, or the link is wrong.</p><Link className="btn-p inline-flex items-center mt-4" href="/trips">Back to My Trips</Link></div></main></Shell>;
  const { it, totals: T, fmt } = v, D = v.days[Math.min(day, v.days.length - 1)], close = () => setM(null), df = T.deficit;
  const isLast = D.date === v.days[v.days.length - 1].date;
  const doneCount = D.stops.filter((s) => s.item.ItemStatus === "Completed").length;
  const skippedCount = D.stops.filter((s) => ["Skipped", "Cancelled"].includes(s.item.ItemStatus)).length;
  const matchShow = (st) => show === "All" || (show === "Done" ? st === "Completed" : show === "Skipped" ? st === "Skipped" || st === "Cancelled" : !["Completed", "Skipped", "Cancelled"].includes(st));

  const refresh = async () => {
    setBusy(true);
    const refs = refsForTrip(db, it, daysBetween(it.StartDate, it.EndDate)), q = await queryProvider(refs, { outage: failProvider.current });
    commit((d) => {
      const map = storeAvailability(d, refs, q);
      d.itinerary_item.filter((i) => i.ItineraryID === itId && !i.TransportID).forEach((i) => { const k = i.ActivityID ? "activity" : i.MealID ? "meal" : "lodging", idv = i.ActivityID || i.MealID || i.AccommodationID, s = map[`${k}:${idv}:${i.ItemDate}`]; if (s && ["Planned","Adjusted","Limited","Unavailable"].includes(i.ItemStatus)) i.ItemStatus = s === "Available" ? "Planned" : s; });
      recalc(d,itId);
    });
    setBusy(false); toast(q.live ? "Availability refreshed from provider" : "Provider unavailable. Showing cached records and catalog data.");
  };
  const doSwap = (itemId, toId) => { const e = commit((d) => swapItem(d, itId, itemId, toId)); if(!e) close(); toast(e || "Swapped"); };
  const doAdd = (kind,row,start) => { const e=commit(d=>addStop(d,itId,D.date,kind,row.ActivityID||row.MealID,start||null)); if(!e)close(); toast(e||"Stop added"); };
  const doRem = (item) => { const copy = { ...item }; const e=commit((d) => removeItem(d, itId, item.ItineraryItemID)); if(e)return toast(e); close(); toast("Stop removed", "Undo", () => commit((d) => { d.itinerary_item.push(copy); recalc(d, itId); })); };
  const doRegenDay = () => { const res = commit((d) => regenerateDay(d, itId, D.date)); close(); toast(res?.ok ? (res.warnings?.[0] || `Regenerated Day ${day + 1}`) : res?.error || "Could not regenerate day"); };
  const dayItems = D.stops.map((s) => s.item);
  const dayResolved = isDayResolved(dayItems);
  const doStatus = (itemId, nextStatus, reason = null) => {
    const res = commit((d) => advanceItemStatus(d.itinerary_item.filter((i) => i.ItineraryID === itId && i.ItemDate === D.date && (i.ActivityID || i.MealID)), itemId, nextStatus, reason));
    toast(res?.ok ? `Marked ${nextStatus}` : res?.error || "Cannot update status");
    return !!res?.ok;
  };
  // Done on a stop asks right away how it was (once per stop), if the traveler can review it.
  const doDone = (s) => {
    if (!doStatus(s.item.ItineraryItemID, "Completed")) return;
    const id = s.kind === "meal" ? s.row.MealID : s.row.ActivityID, key = `${itId}:stop:${s.item.ItineraryItemID}`;
    if (id && !myReview(db, A.user.UserID, s.kind, id) && canReview(db, A.user.UserID, s.kind, id) && !wasPrompted(key)) setPrompt({ k: "stop", kind: s.kind, id, name: s.name, key });
  };
  const closePrompt = (key) => { if (key) markPrompted(key); setPrompt(null); };
  const allDone = v.days.every((x) => !x.stops.length || isDayResolved(x.stops.map((s) => s.item)));
  const stayId = D.stay?.row?.AccommodationID;
  const rateStay = stayId && !myReview(db, A.user.UserID, "lodging", stayId) && canReview(db, A.user.UserID, "lodging", stayId);
  const sendDayRatings = (vals, note) => {
    if (vals.day) submitFeedbackDb({ FeedbackScope: "EndOfDay", FeedbackCategory: "TripExperience", Rating: vals.day, Message: note, TargetType: null, TargetID: null, IsSafetyIssue: false });
    if (vals.trip) submitFeedbackDb({ FeedbackScope: "GeneralTrip", FeedbackCategory: "TripExperience", Rating: vals.trip, Message: vals.day ? "" : note, TargetType: null, TargetID: null, IsSafetyIssue: false });
    if (vals.stay) commit((d) => saveReview(d, A.user, "lodging", stayId, vals.stay, null, itId));
    closePrompt(`${itId}:day:${D.date}`);
    toast("Thanks, your rating is saved.");
  };
  const submitFeedbackDb = (fb) => {
    const res = commit((d) => {
      const fbRow = insert(d, "itinerary_feedback", {
        UserID: A.user.UserID,
        ItineraryID: itId,
        TripDate: D.date,
        FeedbackScope: fb.FeedbackScope,
        FeedbackCategory: fb.FeedbackCategory,
        Rating: fb.Rating,
        Message: fb.Message,
        TargetType: fb.TargetType,
        TargetID: fb.TargetID,
        IsSafetyIssue: !!fb.IsSafetyIssue,
        PriorityLevel: fb.IsSafetyIssue ? "Critical" : "Normal",
        IsSynthetic: false,
        CreatedAt: now(),
      });
      const out = processFeedback({ ...fb, FeedbackID: fbRow.FeedbackID });
      out.actions.forEach((a) => insert(d, "feedback_action", { FeedbackID: fbRow.FeedbackID, ...a, CreatedAt: now() }));
      if (out.verificationRequest) insert(d, "listing_verification_request", { ...out.verificationRequest, CreatedAt: now() });
      return out;
    });
    close();
    toast(res.priority === "Critical" ? "Safety issue saved & escalated to Critical priority." : res.verificationRequest ? "Verification request saved (catalog unchanged until verified)." : "Feedback saved and processed.");
  };
  const stops = D.routeStops.map((s, i) => ({ lat: s.pl.Latitude, lng: s.pl.Longitude, name: s.role === "start" ? `Start: ${s.name}` : s.role === "previous" ? `Previous stop: ${s.name}` : s.role === "return" ? `Lodging: ${s.name}` : s.name, number: i + 1 }));
  const changeMode = (leg, type) => { const e = commit((d) => setLegTransport(d, itId, leg.key, type)); toast(e || "Transport, travel time and budget updated."); };
  const legFor = (s) => D.legs.find((g) => D.routeStops[g.to]?.key === s.key);
  const ride = (g) => g && <div className="lab text-tx2 flex flex-wrap items-center gap-x-2 gap-y-1 px-2 pb-1">
    <span className="font-medium">Route {g.from + 1} → {g.to + 1}</span>
    {g.same ? <span>Same location · no fare</span> : g.boat && !g.options.length ? <span>Boat access · no verified fare or duration</span> : g.missing && !g.options.length ? <span>Missing catalog coordinates</span> : <>
      <span>{g.km==null?"Distance unverified":g.km.toFixed(1)+" km"} · {g.mins==null?"Duration unverified":"~"+g.mins+" min"}</span>
      {g.options.length ? <select className="rounded-lg border border-bd bg-white px-2 py-1 text-xs" aria-label={`Transport from ${D.routeStops[g.from].name} to ${D.routeStops[g.to].name}`} value={g.mode || ""} onChange={(e) => changeMode(g, e.target.value)}>
        {!g.mode && <option value="" disabled>Choose mode</option>}
        {g.options.map((o) => <option key={o.type} value={o.type}>{o.type} · {o.known ? fmt(o.cost) : "cost unknown"} · {o.mins==null?"duration unknown":"~"+o.mins+" min"}</option>)}
      </select> : <span>{g.mode || "Choose transport"}</span>}
      <span className={g.known ? "font-medium" : "text-df"}>{g.known ? fmt(g.cost) : "Fare not included"}</span>
      {g.partial && <span className="text-df">Terminal fare only; local transfers not included.</span>}
      {g.conflict && <span className="text-df font-medium">Not enough travel time — adjust stop times</span>}
    </>}
  </div>;

  return (
    <Shell active="Trips" title={it.ItineraryName}>
      <div className="flex-1 flex flex-col overflow-auto lg:overflow-hidden lg:grid lg:grid-cols-[minmax(460px,700fr)_minmax(280px,660fr)] min-h-0">
        <main className="bg-bg2 p-4 md:p-8 lg:overflow-auto flex flex-col gap-4 min-w-0 shrink-0 lg:shrink lg:min-h-0 [&>*]:shrink-0">
          <div className="flex justify-between items-center gap-3 flex-wrap">
            <div><h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">{it.ItineraryName}</h1><div className="text-tx2">{v.destinations.join(" → ")} · {dateRange(it.StartDate, it.EndDate)} · {it.NumberOfTravelers} traveler{it.NumberOfTravelers > 1 ? "s" : ""}</div></div>
            <div className="flex gap-2 flex-wrap items-center">
              <button className="btn" onClick={() => setM({ k: "edit" })}>Edit details</button>
              <MoreMenu items={[
                [busy ? "Checking availability…" : "Check availability", refresh, busy],
                ["Getting around", () => r.push(`/trips/${itId}/getting-around?day=${day}`)],
                ["Trip preferences", () => setM({ k: "prefs" })],
                ["Group travelers", () => setM({ k: "grp" })],
                ["Export PDF", () => setM({ k: "exp" })],
                ["Send feedback", () => setM({ k: "fb", scope: "GeneralTrip" })],
              ]} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div role="tablist" aria-label="View" className="inline-flex p-1 rounded-full bg-card border border-bd">
              {[["Plan", "Plan itinerary"], ["Track", "On the trip"]].map(([k, l]) => <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={`px-4 h-9 rounded-full font-semibold transition-colors ${mode === k ? "bg-tx text-white" : "text-tx2 hover:text-tx"}`}>{l}</button>)}
            </div>
            {mode === "Track" && D.stops.length > 0 && <span className="flex items-center gap-2 flex-wrap"><span className="lab text-tx2">{doneCount} of {D.stops.length} done</span>{dayResolved && !dayRated && <button className="btn-sm" onClick={() => setPrompt({ k: "day" })}>★ Rate Day {day + 1}</button>}{dayResolved && dayRated && <span className="badge bg-ev text-ok">Day rated</span>}</span>}
          </div>
          {mode === "Plan" && <Tip id="trip-plan">This is your draft. Tap a <b>time</b> to change it, <b>Swap</b> to replace a stop, or <b>✕</b> to remove it. The budget updates automatically.</Tip>}
          {mode === "Track" && <Tip id="trip-track">On the day, tap <b>Start</b> when you arrive and <b>Done</b> when you leave. We'll ask how the day went at the end.</Tip>}
          <div role="tablist" aria-label="Itinerary days" className="flex shrink-0 gap-2 overflow-x-auto py-1 -mx-1 px-1 min-h-[62px]">
            {v.days.map((x,i)=><button key={x.date} type="button" role="tab" aria-selected={D.date===x.date} aria-label={`Day ${i+1}, ${fDate(x.date,{weekday:"long",month:"long",day:"numeric"})}`} className={`chip shrink-0 min-w-[100px] min-h-[52px] !rounded-2xl !py-2 text-left whitespace-nowrap ${D.date===x.date?"chip-on":""}`} onClick={()=>{setDay(i);setShow("All");}}>
              <span className="block leading-5">Day {i+1}</span>
              <span className={`block lab font-normal ${D.date===x.date?"text-white/80":"text-tx2"}`}>{fDate(x.date,{weekday:"short",month:"short",day:"numeric"})}</span>
            </button>)}
          </div>
          <div className="max-w-[660px] bg-white rounded-2xl p-3 flex flex-col gap-2"><div className="flex justify-between gap-2 items-center"><div><div className="lab text-tx2">Day {v.days.indexOf(D)+1} destinations</div><b>{D.targetLabels.join(" → ")}</b></div><button className="btn-sm" onClick={()=>setM({k:"locations"})}>Edit destinations</button></div>{D.unvisitedTargets.length>0 && <div className="lab text-df">No scheduled visit yet: {D.unvisitedTargets.map(k=>D.targetLabels[D.targets.indexOf(k)]||k).join(", ")}. Add a stop or rebuild this day.</div>}</div>
          {mode === "Track" && D.stops.length > 0 && doneCount + skippedCount > 0 && <Chips small options={[["All", "All", D.stops.length], ["Todo", "To do", D.stops.length - doneCount - skippedCount], ["Done", "Done", doneCount], ["Skipped", "Skipped", skippedCount]]} value={show} onChange={setShow} />}
          {D.start && <div className="max-w-[660px] bg-white rounded-2xl p-3 flex gap-3 items-center"><span className="badge bg-tx text-white">1</span><div><div className="lab text-tx2">{D.start.role==="previous"?"Start from previous day’s last stop":day===0?"Start from lodging (assumed arrival base)":"Start from lodging (previous night)"}</div><b>{D.start.name}</b></div></div>}
          {!D.start && D.stops.length > 0 && <div className="note">No lodging base for this day. The route starts at the first scheduled stop.</div>}
          {SLOTS.map(([k, label, c]) => {
            const L = D.stops.map((s, idx) => ({ ...s, idx })).filter((s) => slotOf(s.item.StartTime) === k && (mode === "Plan" || matchShow(s.item.ItemStatus))); if (!L.length) return null;
            return (
              <div key={k} className="max-w-[660px]">
                <div className={`inline-block px-4 py-1 rounded-t-[10px] lab ${c}`}>{label}</div>
                <div className={`${c} rounded-b-2xl rounded-tr-2xl p-3 flex flex-col gap-2`}>
                  {L.map((s) => { const leg = legFor(s), st = s.item.ItemStatus, finished = ["Completed", "Skipped", "Cancelled"].includes(st); return (
                    <div key={s.item.ItineraryItemID}>
                      {ride(leg)}
                      <div className={`bg-white rounded-2xl p-3 flex items-center gap-3 ${finished ? "opacity-60" : ""}`}>
                        <span className="badge bg-tx text-white">{D.routeStops.findIndex((x) => x.key === s.key) + 1}</span><div className="w-10 h-10 rounded-xl grid place-items-center shrink-0 bg-bg2">{st === "Completed" ? <span className="text-ok font-semibold">✓</span> : <Icon t={s.kind === "meal" ? "Culinary" : s.row.ActivityType} size={20} />}</div>
                        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                          {mode === "Plan" && !finished && st!=="In progress"
                            ? <button type="button" className="lab text-br self-start hover:underline" aria-label={`Change time for ${s.name}, now ${fT(s.item.StartTime)}`} onClick={() => setM({ k: "time", item: s.item, name: s.name, row: s.row })}>{fT(s.item.StartTime)} · {fD(toMin(s.item.EndTime) - toMin(s.item.StartTime))} ✎</button>
                            : <span className="lab text-br">{fT(s.item.StartTime)} · {fD(toMin(s.item.EndTime) - toMin(s.item.StartTime))}</span>}
                          <button type="button" className="font-semibold truncate text-left hover:underline" onClick={() => setM({ k: "info", kind: s.kind, row: s.row, name: s.name, pl: s.pl })}>{s.name}</button><span className="lab text-tx2">{s.pl.City || s.pl.DestinationName}</span>
                          <span className="lab text-tx2 flex gap-2 items-center flex-wrap">{costFor(s.row, s.kind, it.NumberOfTravelers, db.system_rule).known ? (costFor(s.row, s.kind, it.NumberOfTravelers, db.system_rule).cost ? fmt(costFor(s.row, s.kind, it.NumberOfTravelers, db.system_rule).cost) : "Free") : "Price not listed"}{(st === "Limited" || st === "Unavailable") ? <span className="badge bg-ebg text-df">{st}</span> : mode === "Track" && st !== "Planned" && <span className={`badge ${STATUS_CLS[st] || "bg-bg2 text-tx2"}`}>{st}</span>}</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {mode === "Track" && !finished && (
                            <>
                              <button className="text-tx2 text-xs hover:text-tx px-1" onClick={() => setM({ k: "skip", item: s.item, name: s.name })}>Skip</button>
                              {st === "In progress" ? <button className="btn-sm !bg-tx !text-white !border-tx" onClick={() => doDone(s)}>Done</button> : <button className="btn-sm" onClick={() => doStatus(s.item.ItineraryItemID, "In progress")}>Start</button>}
                            </>
                          )}
                          {mode === "Plan" && !finished && st!=="In progress" && <><button className="btn-sm" onClick={() => setM({ k: "swap", item: s.item })}>Swap</button><button className="px-1.5 text-base text-tx2" title="Remove" aria-label={`Remove ${s.name}`} onClick={() => setM({ k: "rem", item: s.item, name: s.name })}>✕</button></>}
                        </div>
                      </div>
                    </div>); })}
                </div>
              </div>);
          })}
          {D.stay && ride(D.legs.find((g) => D.routeStops[g.to]?.role === "return"))}
          {(D.stay || !isLast) && <div className="max-w-[660px] bg-white rounded-2xl p-3 flex items-center gap-3 flex-wrap">
            {D.stay && <Thumb src={D.stay.row.ImageURL || D.stay.pl.ImageURL} alt={D.stay.row.AccommodationName} icon="Map" size={56} />}
            <div className="flex-1 min-w-0">
              <div className="lab text-tx2">{D.routeStops.some((s) => s.role === "return") ? `${D.routeStops.length}. ` : ""}Lodging tonight</div>
              {D.stay ? <><button type="button" className="font-semibold truncate text-left hover:underline block max-w-full" onClick={() => setM({ k: "info", kind: "lodging", row: D.stay.row, name: D.stay.row.AccommodationName, pl: D.stay.pl })}>{D.stay.row.AccommodationName}</button><div className="lab text-tx2">{D.stay.row.AccommodationType} · {D.stay.pl.DestinationName} · {fmt(D.stay.item.EstimatedCost)} · check-in {fT(D.stay.item.StartTime)}{D.stay.row.Address ? ` · ${D.stay.row.Address}` : ""}</div></> : <div className="text-tx2">No lodging chosen for this night.</div>}
            </div>
            {!isLast && <button className="btn-sm" onClick={() => setM({ k: "stay" })}>{D.stay ? "Change lodging" : "Choose lodging"}</button>}
          </div>}
          <div className="flex gap-2 flex-wrap max-w-[660px]"><button className="btn-sm" onClick={() => setM({ k: "add" })}>+ Add stop</button><button className="text-tx2 text-xs font-medium hover:text-tx px-2" onClick={()=>setM({k:"rebuild"})}>↻ Rebuild this day</button></div>
          {D.stops.length > 0 && <Link href={`/trips/${itId}/getting-around?day=${day}`} className="max-w-[660px] card-hover flex items-center gap-3 px-4 py-3">
            <span className="w-10 h-10 rounded-xl grid place-items-center bg-bg2 shrink-0"><Icon t="Map" size={20} /></span>
            <span className="flex-1 min-w-0"><b className="block">Getting around</b><span className="lab text-tx2 block truncate">{D.legs.some((g) => !g.same) ? `${D.legs.filter((g) => !g.same).length} transfers today · ${[...new Set(D.legs.map((g) => g.mode).filter(Boolean))].join(", ") || "no transport selected"} · ${fmt(D.legs.reduce((n, g) => n + (g.cost || 0), 0))} known fares` : "No rides needed today"} · bus, boat and fare options</span></span>
            <span className="text-tx2" aria-hidden="true">→</span>
          </Link>}
          {!D.stops.length && <div className="note">This day is empty. <button className="text-br font-medium hover:underline" onClick={() => { setMode("Plan"); setM({ k: "add" }); }}>Add a stop</button></div>}
          {mode === "Track" && D.stops.length > 0 && show !== "All" && !D.stops.some((s) => matchShow(s.item.ItemStatus)) && <div className="note">Nothing in “{show === "Todo" ? "To do" : show}” for Day {day + 1}. <button className="text-br font-medium hover:underline" onClick={() => setShow("All")}>Show all</button></div>}
        </main>
        <MapView stops={stops} legs={D.legs} className="h-[340px] shrink-0 lg:h-auto" />
      </div>
      <footer className="shrink-0 bg-card border-t border-bd flex items-center gap-3 px-4 md:px-8 py-3 relative">
        <div className="min-w-0">
          <div className="lab text-tx2">Planned spend{T.unknownLegs || T.unknownItems ? " (known costs only)" : ""}</div>
          <div className="font-semibold">{fmt(T.sum)} <span className="text-tx2 font-normal">of {fmt(v.budget.TotalBudget)}</span></div>
        </div>
        <button className="text-br text-xs font-medium hover:underline" aria-expanded={m?.k === "brk"} onClick={() => setM(m?.k === "brk" ? null : { k: "brk" })}>Breakdown</button>
        <span className="flex-1" />
        {df > 0 ? <button className="bg-ebg text-df font-semibold px-4 py-2 rounded-full whitespace-nowrap" onClick={() => setM({ k: "opt" })}>Over by {fmt(df)} · Fix it</button> : <span className="bg-ev text-ok font-semibold px-4 py-2 rounded-full whitespace-nowrap">{fmt(-df)} left</span>}
        {m?.k === "brk" && <div className="absolute bottom-full left-4 md:left-8 mb-2 w-[260px] bg-card border border-bd rounded-2xl shadow-xl p-3 z-[600] fx-modal-pop">
          {[["Lodging", T.lodging, "#e8592a"], ["Food", T.meals, "#f59e0b"], ["Activities", T.activities, "#15803d"], ["Getting around", T.transport, "#3d6473"]].map(([l, x, c]) => <div key={l} className="flex justify-between py-1.5"><span className="flex items-center gap-2"><i className="w-2 h-2 rounded-full" style={{ background: c }} />{l}</span><b>{fmt(x)}</b></div>)}
          {(T.unknownLegs > 0 || T.unknownItems > 0) && <div className="lab text-df">{T.unknownLegs} route(s) with unknown or partial fares, and {T.unknownItems} unpriced listing(s).</div>}
          {T.contingency > 0 && <div className="flex justify-between py-1.5 border-t border-bd mt-1 text-tx2"><span>Set aside for extras (not planned)</span><span>{fmt(T.contingency)}</span></div>}
        </div>}
      </footer>

      {m?.k === "time" && <TimeModal item={m.item} name={m.name} row={m.row} onClose={close} onSave={(start, dur) => { const e = commit((d) => retimeItem(d, itId, m.item.ItineraryItemID, start, dur)); if (e) return e; close(); toast(`Moved ${m.name} to ${fT(start)}`); return null; }} />}
      {m?.k === "swap" && <SwapModal itId={itId} item={m.item} onPick={doSwap} onClose={close} fmt={fmt} />}
      {m?.k === "add" && <AddStopModal day={D} travelers={it.NumberOfTravelers} dayNo={day + 1} fmt={fmt} onPick={doAdd} onClose={close} />}
      {m?.k==="locations" && <DayLocationModal db={db} day={D} onClose={close} onSave={(keys,rebuild)=>{const res=commit(d=>setDayDestinations(d,itId,D.date,keys,{rebuild}));if(!res?.ok)return toast(res?.error||"Could not save destinations");close();toast(res.warnings?.[0]||"Day destinations updated");}}/>}
      {m?.k==="rebuild" && <Modal onClose={close}><h2 className="text-[22px] font-semibold">Rebuild this day?</h2><p className="text-tx2">Replaces unfinished visits with new suggestions in the selected destinations. Started and resolved visits, other days and the current lodging stay unchanged.</p><Ends><button className="btn" onClick={close}>Cancel</button><button className="btn-p" onClick={doRegenDay}>Rebuild day</button></Ends></Modal>}
      {m?.k === "rem" && <Modal onClose={close}><h2 className="text-[22px] font-semibold">Remove this activity?</h2><p className="text-tx2">{m.name} will be removed from Day {day + 1}.</p><Ends><button className="btn" onClick={close}>Keep</button><button className="btn-p" onClick={() => doRem(m.item)}>Remove</button></Ends></Modal>}
      {m?.k === "stay" && <LodgingModal itId={itId} date={D.date} dayNo={v.days.indexOf(D) + 1} onClose={close} />}
      {m?.k === "edit" && <EditModal itId={itId} onClose={close} />}
      {m?.k === "exp" && <ExportModal itId={itId} onClose={close} />}
      {m?.k === "opt" && <AdjustModal itId={itId} onClose={close} onEdit={() => setM({ k: "edit" })} />}
      {m?.k === "fb" && <FeedbackModal initial={m} targets={[...D.stops.map((s) => [s.kind, s.row.ActivityID || s.row.MealID, s.name]), ...(D.stay ? [["lodging", D.stay.row.AccommodationID, D.stay.row.AccommodationName]] : [])]} onClose={close} onSubmit={submitFeedbackDb} />}
      {m?.k === "skip" && <SkipModal item={m.item} name={m.name} onClose={close} onConfirm={(reason) => { doStatus(m.item.ItineraryItemID, "Skipped", reason); close(); }} />}
      {m?.k === "grp" && <GroupModal itId={itId} onClose={close} />}
      {m?.k === "info" && <Modal onClose={close} wide>
        <h2 className="text-[22px] font-semibold pr-8">{m.name}</h2>
        <div className="lab text-tx2">{[m.pl?.DestinationName, m.pl?.Region].filter(Boolean).join(" · ")} · {ratingLine(db, m.kind, m.row[{ activity: "ActivityID", meal: "MealID", lodging: "AccommodationID" }[m.kind]])}</div>
        {m.row.Description && <p className="text-tx2 mt-2 leading-relaxed">{m.row.Description}</p>}
        <PlaceExtras kind={m.kind} item={m.row} place={m.pl} />
        <Ends><button className="btn" onClick={close}>Close</button></Ends>
      </Modal>}
      {prompt?.k === "stop" && <RatePrompt title={`How was ${prompt.name}?`} subtitle="Your rating helps other travelers and shows on the listing." items={[{ key: "r", label: prompt.name }]} noteLabel="Short review (optional)"
        onLater={() => closePrompt(prompt.key)}
        onSubmit={(vals, note) => { commit((d) => saveReview(d, A.user, prompt.kind, prompt.id, vals.r, note, itId)); closePrompt(prompt.key); toast("Thanks, your review is posted."); }} />}
      {prompt?.k === "day" && <RatePrompt
        title={allDone && isLast ? "That's the end of your trip" : `That's Day ${day + 1} done`}
        subtitle={allDone && isLast ? "How did it go? Rate the last day and the trip as a whole." : `${doneCount} of ${D.stops.length} stops done. How was it?`}
        items={[{ key: "day", label: `Day ${day + 1}` }, ...(allDone && isLast ? [{ key: "trip", label: "The whole trip" }] : []), ...(rateStay ? [{ key: "stay", label: `Your stay: ${D.stay.row.AccommodationName}` }] : [])]}
        onLater={() => closePrompt(`${itId}:day:${D.date}`)}
        onMore={() => { closePrompt(`${itId}:day:${D.date}`); setM({ k: "fb", scope: "EndOfDay" }); }}
        onSubmit={sendDayRatings} />}
      {m?.k === "prefs" && <Modal onClose={close}>
        <h2 className="text-[22px] font-semibold">Preferences for this trip</h2>
        <p className="text-tx2">{it.PlanningMode === "Manual" ? "You planned this trip yourself. New stops you add use these preferences." : it.PreferenceSource === "Trip" ? "Built from the answers you gave for this trip." : "Built from your saved preferences."}{(db.trip_day_preference || []).some((x) => x.ItineraryID === itId && x.TripDate === D.date) ? ` Day ${day + 1} has its own answers.` : ""}</p>
        <dl className="mt-3">{describePreferences(tripPreferences(db, it, D.date)).map(([k, x]) => <div key={k} className="row"><dt className="text-tx2">{k}</dt><dd className="text-right font-medium">{x}</dd></div>)}</dl>
        <p className="lab text-tx2 mt-2">Showing Day {day + 1}. Rebuild a day to apply its preferences again.</p>
        <Ends><button className="btn" onClick={close}>Close</button></Ends>
      </Modal>}
    </Shell>
  );
}

function TimeModal({ item, name, row, onSave, onClose }) {
  const [start, setStart] = useState(item.StartTime?.slice(0, 5) || "09:00");
  const [dur, setDur] = useState(Math.max(15, toMin(item.EndTime) - toMin(item.StartTime)) || 60);
  const [err, setErr] = useState("");
  const hours = row?.OpeningTime && row?.ClosingTime ? `Open ${fT(row.OpeningTime)} – ${fT(row.ClosingTime)}` : row && "OpeningTime" in row ? "Opening hours not confirmed, so check before you go." : null;
  const save = (e) => { e.preventDefault(); setErr(onSave(start, dur) || ""); };
  return (
    <Modal onClose={onClose}>
      <form onSubmit={save} noValidate>
        <h2 className="text-[22px] font-semibold">Change time</h2>
        <p className="text-tx2">{name}{hours ? ` · ${hours}` : ""}</p>
        <div className="grid grid-cols-2 gap-3 mt-4">
          <Field label="Start time" error={err}><input type="time" className="input" step={300} value={start} onChange={(e) => { setStart(e.target.value); setErr(""); }} /></Field>
          <Field label="How long"><select className="input" value={dur} onChange={(e) => { setDur(+e.target.value); setErr(""); }}>
            {[...new Set([15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, dur])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{fD(x)}</option>)}
          </select></Field>
        </div>
        <p className="lab text-tx2 mt-2">Ends at {fT(toMin(start || "00:00") + dur)}. Other stops stay where they are; we&apos;ll stop you if this clashes with one.</p>
        <Ends><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn-p">Save time</button></Ends>
      </form>
    </Modal>
  );
}

function SwapModal({ itId, item, onPick, onClose, fmt }) {
  const { db }=useApp(),opts=swapOptions(db,itId,item.ItineraryItemID),it=db.itinerary.find(x=>x.ItineraryID===itId),k=kindOf(item);
  const [city,setCity]=useState("");
  return <Modal onClose={onClose}><h2 className="text-[22px] font-semibold">Swap {k}</h2><p className="text-tx2">Options across all cities that fit the existing schedule and travel time. Fares are recalculated after the swap.</p>
    <select className="input mt-3" aria-label="Filter city" value={city} onChange={e=>setCity(e.target.value)}><option value="">All cities</option>{targetOptions(db).map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select>
    {opts.filter(o=>!city||targetMatches(db,city,o.row.DestinationID)).map(o=>{const id=o.row.ActivityID||o.row.MealID,c=costFor(o.row,k,it.NumberOfTravelers,db.system_rule);return <button key={id} className="opt" onClick={()=>onPick(item.ItineraryItemID,id)}><span>{o.name}<span className="block lab text-tx2">{place(db,o.row.DestinationID)?.City}</span></span><b>{c.known?fmt(c.cost):"Price unknown"}</b></button>;})}
    {!opts.length&&<div className="note note-w">No alternatives fit this slot.</div>}<Ends><button className="btn" onClick={onClose}>Cancel</button></Ends></Modal>;
}

function FeedbackModal({ initial, targets = [], onClose, onSubmit }) {
  // Default is a quick star rating. Reporting a problem is one click away, not a form the person has to parse.
  const [scope, setScope] = useState(initial?.scope || "GeneralTrip");
  const [rating, setRating] = useState(0);
  const [msg, setMsg] = useState("");
  const [problem, setProblem] = useState(false);
  const [target, setTarget] = useState(initial?.targetId != null ? `${initial.targetType}:${initial.targetId}` : "");
  const MAX = 1000;
  const isReport = problem && (scope === "SafetyComplaint" || scope === "InaccuracyReport");
  const submit = (e) => {
    e.preventDefault();
    if (isReport ? !msg.trim() || (scope === "InaccuracyReport" && !target) : !rating) return;
    const [tType, tId] = target ? target.split(":") : [null, null];
    onSubmit({
      FeedbackScope: scope,
      FeedbackCategory: scope === "SafetyComplaint" ? "Safety" : scope === "InaccuracyReport" ? "ListingAccuracy" : "TripExperience",
      Rating: scope === "InaccuracyReport" ? null : rating || null,
      Message: msg.trim(),
      TargetType: isReport && tType ? tType : initial?.targetType || null,
      TargetID: isReport && tId ? Number(tId) : initial?.targetId || null,
      IsSafetyIssue: scope === "SafetyComplaint",
    });
  };
  return (
    <Modal onClose={onClose}>
      <form onSubmit={submit}>
        {!problem ? <>
          <h2 className="text-[22px] font-semibold">{scope === "EndOfDay" ? "How was your day?" : "How's the trip going?"}</h2>
          <div className="flex gap-1 mt-4" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)} className={`text-4xl leading-none transition-transform hover:scale-110 ${n <= rating ? "text-hi" : "text-bd"}`}>★</button>)}
          </div>
          <textarea aria-label="Comment (optional)" maxLength={MAX} className="input mt-4 !h-20 py-2" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Anything to add? (optional)" />
          <button type="button" className="text-br text-xs font-medium mt-3 hover:underline" onClick={() => { setProblem(true); setScope("InaccuracyReport"); }}>Report a problem instead</button>
        </> : <>
          <h2 className="text-[22px] font-semibold">Report a problem</h2>
          <div className="flex gap-2 mt-3 flex-wrap">
            {[["InaccuracyReport", "Wrong info (price, hours, closed)"], ["SafetyComplaint", "Safety concern"]].map(([k, l]) => <button key={k} type="button" onClick={() => setScope(k)} className={`chip ${scope === k ? "chip-on" : ""}`}>{l}</button>)}
          </div>
          {scope === "InaccuracyReport" && <select aria-label="Which place?" className="input mt-3" value={target} onChange={(e) => setTarget(e.target.value)}><option value="">Which place is it about?</option>{targets.map(([k, idv, name]) => <option key={`${k}:${idv}`} value={`${k}:${idv}`}>{name}</option>)}</select>}
          <textarea aria-label="What happened?" maxLength={MAX} className="input mt-3 !h-24 py-2" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="What happened?" />
          <p className="lab text-tx2 text-right">{msg.length}/{MAX}</p>
          {scope === "SafetyComplaint" && <p className="lab text-df mt-2">Safety reports go straight to an administrator.</p>}
          <button type="button" className="text-br text-xs font-medium mt-3 hover:underline" onClick={() => { setProblem(false); setScope(initial?.scope || "GeneralTrip"); }}>← Back to rating</button>
        </>}
        <Ends><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn-p" disabled={isReport ? !msg.trim() || (scope === "InaccuracyReport" && !target) : !rating}>Send</button></Ends>
      </form>
    </Modal>
  );
}

function SkipModal({ name, onClose, onConfirm }) {
  const [reason, setReason] = useState("");
  return (
    <Modal onClose={onClose}>
      <h2 className="text-[22px] font-semibold">Skip activity?</h2>
      <p className="text-tx2">{name} will be marked as Skipped (not Completed).</p>
      <div className="mt-3"><label className="lab text-tx2">Reason (optional)</label><input className="input mt-1" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Weather, closed, schedule change" /></div>
      <Ends><button className="btn" onClick={onClose}>Cancel</button><button className="btn-p" onClick={() => onConfirm(reason.trim() || null)}>Mark Skipped</button></Ends>
    </Modal>
  );
}

function GroupModal({ itId, onClose }) {
  const { db, commit, toast } = useApp();
  const [name, setName] = useState(""), [diet, setDiet] = useState("None"), [acc, setAcc] = useState(""), [email, setEmail] = useState("");
  const travelers = (db.trip_traveler || []).filter((t) => t.ItineraryID === itId);
  const prefsById = Object.fromEntries((db.traveler_preference || []).map((p) => [p.TravelerID, p]));
  const summary = summarizeGroupRequirements(travelers, prefsById);
  const it=db.itinerary.find(x=>x.ItineraryID===itId), meals=targetCatalog(db,tripTargetKeys(db,it)).meals;
  const mealCheck = filterGroupMeals(meals, summary.individual.map((i) => ({ ...i, MandatoryConstraints: i.MandatoryConstraints })));
  const add = () => {
    if (!name.trim()) return;
    if(travelers.length>=it.NumberOfTravelers)return toast("Increase the traveler count in Edit details first.");
    commit((d) => {
      const t = insert(d, "trip_traveler", { ItineraryID: itId, TravelerName: name.trim(), IsOrganizer: travelers.length === 0, AgeGroup: "Adult", SubmissionStatus: "Organizer-Entered", IsSynthetic: false, CreatedAt: now() });
      insert(d, "traveler_preference", { TravelerID: t.TravelerID, DietaryRequirements: diet, AccessibilityRequirements: acc.trim() || null, MandatoryConstraints: diet !== "None" ? [diet] : [], FlexiblePreferences: [], UpdatedAt: now() });
    });
    setName(""); setAcc(""); toast("Traveler added");
  };
  const invite = () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return toast("Enter a valid invitee email");
    const token = "inv_" + crypto.randomUUID();
    commit((d) => insert(d, "traveler_invitation", { ItineraryID: itId, InviteeEmail: email.trim().toLowerCase(), InviteToken: token, Status: "Pending", SentAt: now() }));
    setEmail(""); toast(`Invitation record saved; no email sent`);
  };
  return (
    <Modal onClose={onClose}>
      <h2 className="text-[22px] font-semibold">Group Travelers &amp; Compatibility</h2>
      <p className="text-tx2">Mandatory constraints: {summary.groupMandatory.length ? summary.groupMandatory.join(", ") : "None"} · Compatible meals across trip: {mealCheck.compatible.length}/{meals.length}</p>
      {mealCheck.hasConflict && <div className="note note-w mt-2">{mealCheck.conflictSummary}</div>}
      <div className="mt-3 flex flex-col gap-1.5">
        {travelers.map((t) => { const p = prefsById[t.TravelerID]; return <div key={t.TravelerID} className="row"><span><b>{t.TravelerName}</b> <span className="lab text-tx2">({t.SubmissionStatus})</span></span><span className="lab text-tx2">{p?.DietaryRequirements || "None"}{p?.AccessibilityRequirements ? ` · ${p.AccessibilityRequirements}` : ""}</span></div>; })}
      </div>
      <div className="mt-4 grid sm:grid-cols-3 gap-2">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Traveler name" />
        <select className="input" value={diet} onChange={(e) => setDiet(e.target.value)}>{DIETARY_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}</select>
        <input className="input" value={acc} onChange={(e) => setAcc(e.target.value)} placeholder="Accessibility" />
      </div>
      <div className="mt-2 flex gap-2"><button className="btn-sm" onClick={add}>+ Add traveler</button></div>
      <div className="mt-4 flex gap-2"><input className="input flex-1" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Invite traveler by email" /><button className="btn-sm" onClick={invite}>Save invite</button></div>
      <Ends><button className="btn" onClick={onClose}>Close</button></Ends>
    </Modal>
  );
}

function MoreMenu({ items }) {
  const [open, setOpen] = useState(false), ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const k = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", h); window.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); window.removeEventListener("keydown", k); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button className="btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>More ▾</button>
      {open && <div role="menu" className="absolute right-0 mt-2 z-[600] w-56 bg-card border border-bd rounded-2xl shadow-xl p-1.5 fx-modal-pop">
        {items.map(([l, fn, dis]) => <button key={l} role="menuitem" disabled={dis} className="w-full text-left px-3 py-2 rounded-xl hover:bg-bg2 font-medium" onClick={() => { setOpen(false); fn(); }}>{l}</button>)}
      </div>}
    </div>
  );
}

function DayLocationModal({db,day,onClose,onSave}){
  const [keys,setKeys]=useState(day.targets);
  return <Modal onClose={onClose} wide><h2 className="text-[22px] font-semibold">Edit destinations · {day.date}</h2><p className="text-tx2">Choose any number of cities in visit order. Save without changing existing stops, or rebuild unfinished visits and choose lodging at the final destination when available.</p><div className="mt-4"><DayDestinations db={db} value={keys} onChange={setKeys}/></div><Ends><button className="btn" onClick={onClose}>Cancel</button><button className="btn" disabled={!keys.length} onClick={()=>onSave(keys,false)}>Save destinations only</button><button className="btn-p" disabled={!keys.length} onClick={()=>onSave(keys,true)}>Save &amp; rebuild day</button></Ends></Modal>;
}

function AddStopModal({day,travelers,dayNo,fmt,onPick,onClose}){
  const {db}=useApp(),[kind,setKind]=useState("activity"),[city,setCity]=useState(""),[q,setQ]=useState(""),[start,setStart]=useState("");
  const cat=travelerCatalog(db).plannable,pk=kind==="activity"?"ActivityID":"MealID",name=kind==="activity"?"ActivityName":"MealName",rows=(kind==="activity"?cat.activities:cat.meals).filter(row=>!day.stops.some(s=>s.kind===kind&&s.row[pk]===row[pk]));
  const visible=rows.filter(row=>(!city||targetMatches(db,city,row.DestinationID))&&(!q.trim()||[row[name],place(db,row.DestinationID)?.City,place(db,row.DestinationID)?.DestinationName].join(" ").toLowerCase().includes(q.trim().toLowerCase())));
  return <Modal onClose={onClose} wide><h2 className="text-[22px] font-semibold">Add stop to Day {dayNo}</h2><p className="text-tx2">Choose a listing from any city. Stops must fit travel time, opening hours and group preferences. Prices are for {travelers} traveler(s).</p>
    <div className="flex gap-2 mt-3">{[["activity","Activity"],["meal","Meal"]].map(([k,label])=><button key={k} className={`chip ${kind===k?"chip-on":""}`} onClick={()=>setKind(k)}>{label}</button>)}</div>
    <div className="grid sm:grid-cols-2 gap-2 mt-3"><SearchBox value={q} onChange={setQ} placeholder="Search all catalog listings"/><select className="input" aria-label="Filter by destination" value={city} onChange={e=>setCity(e.target.value)}><option value="">All cities and destinations</option>{targetOptions(db).map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select><Field label="Start time (optional; blank = find a slot)"><input className="input" type="time" value={start} onChange={e=>setStart(e.target.value)}/></Field></div>
    <div className="mt-3 max-h-[45vh] overflow-auto">{visible.map(row=>{const c=costFor(row,kind,travelers,db.system_rule),p=place(db,row.DestinationID);return <button key={row[pk]} className="opt" onClick={()=>onPick(kind,row,start)}><span><b>{row[name]}</b><span className="block lab text-tx2">{p?.City} · {p?.DestinationName} · {row.ActivityType||row.MealType}</span></span><span className="text-right">{c.known?c.cost?fmt(c.cost):"Free":"Price not listed"}<span className="block lab text-tx2">{priceText(row,kind,fmt,db.system_rule)}</span></span></button>;})}{!visible.length&&<div className="note">No matching catalog listings. Try another city or search.</div>}</div><Ends><button className="btn" onClick={onClose}>Cancel</button></Ends></Modal>;
}
