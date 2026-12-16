"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import MapView from "@/components/MapView";
import { AdjustModal, EditModal, ExportModal } from "@/components/TripModals";
import LodgingModal from "@/components/LodgingModal";
import TransportGuide from "@/components/TransportGuide";
import ExtLink from "@/components/ExtLink";
import { Ends, Icon, Modal, Thumb } from "@/components/ui";
import { Chips, EmptyResults, PRICE_OPTS, SearchBox, Select, matchPrice } from "@/components/Filters";
import { useApp } from "@/components/Providers";
import { BD, DIETARY_OPTIONS, FEEDBACK_SCOPES } from "@/lib/consts";
import { insert, now } from "@/lib/db";
import { addActivity, activeActivities, catalog, recalc, regenerateDay, dateRange, fD, fDate, fT, place, removeItem, swapItem, swapOptions, toMin, viewTrip, regionOf } from "@/lib/engine";
import { advanceItemStatus, canReviewItem, isDayResolved } from "@/lib/monitoring";
import { processFeedback } from "@/lib/feedback";
import { filterGroupMeals, summarizeGroupRequirements } from "@/lib/group";
import { queryProvider, refsFor, sourceBadge, storeAvailability } from "@/lib/provider";
import { daysBetween } from "@/lib/engine";

const SLOTS = [["M", "Morning", "bg-mo"], ["A", "Afternoon", "bg-af"], ["E", "Evening", "bg-ev"]];
const STATUS_CLS = { "In progress": "bg-mo text-efg", Completed: "bg-ev text-ok", Skipped: "bg-bg2 text-tx2", Cancelled: "bg-bg2 text-tx2", Booked: "bg-violet-100 text-violet-700" };
const slotOf = (t) => (toMin(t) < 720 ? "M" : toMin(t) < 1020 ? "A" : "E");

export default function StudioPage() {
  const { id } = useParams(), itId = Number(id), r = useRouter(), A = useApp(), { db, commit, toast, failProvider } = A;
  const [day, setDay] = useState(0), [m, setM] = useState(null), [busy, setBusy] = useState(false);
  const v = viewTrip(db, itId);
  const locked = v?.it.Status === "Booked";
  // Plan = shape the itinerary (swap, add, lodging). Track = use it on the trip (start, done, skip, review).
  const tdy = new Date().toISOString().slice(0, 10);
  const [mode, setMode] = useState(() => (locked || (v && v.it.StartDate <= tdy) ? "Track" : "Plan"));
  const [show, setShow] = useState("All");
  useEffect(() => {
    const h = (e) => {
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || m || e.metaKey || e.ctrlKey) return;
      if (e.key === "a" && !locked) setM({ k: "add" });
      if (e.key === "f") { failProvider.current = !failProvider.current; toast(failProvider.current ? "Failure simulation ON: provider outage" : "Failure simulation off"); }
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [m, locked, failProvider, toast]);
  if (!v || v.it.UserID !== A.user.UserID || v.it.Status === "Deleted") return <Shell active="Trips"><div className="p-8">Trip not found. <Link className="underline" href="/trips">Back to My Trips</Link></div></Shell>;
  const { it, totals: T, fmt } = v, D = v.days[Math.min(day, v.days.length - 1)], close = () => setM(null), df = T.deficit;
  const booked = it.Status === "Booked";
  const isLast = D.date === v.days[v.days.length - 1].date;
  const doneCount = D.stops.filter((s) => s.item.ItemStatus === "Completed").length;
  const skippedCount = D.stops.filter((s) => ["Skipped", "Cancelled"].includes(s.item.ItemStatus)).length;
  const matchShow = (st) => show === "All" || (show === "Done" ? st === "Completed" : show === "Skipped" ? st === "Skipped" || st === "Cancelled" : !["Completed", "Skipped", "Cancelled"].includes(st));

  const refresh = async () => {
    setBusy(true);
    const refs = refsFor(db, regionOf(db, it), daysBetween(it.StartDate, it.EndDate)), q = await queryProvider(refs, { outage: failProvider.current });
    commit((d) => {
      const map = storeAvailability(d, refs, q);
      d.itinerary_item.filter((i) => i.ItineraryID === itId && !i.TransportID).forEach((i) => { const k = i.ActivityID ? "activity" : i.MealID ? "meal" : "lodging", idv = i.ActivityID || i.MealID || i.AccommodationID, s = map[`${k}:${idv}:${i.ItemDate}`]; if (s && i.ItemStatus !== "Booked") i.ItemStatus = s === "Available" ? "Planned" : s; });
    });
    setBusy(false); toast(q.live ? "Availability refreshed from provider" : "Provider unavailable. Showing cached records and catalog data.");
  };
  const doSwap = (itemId, toId) => { const e = commit((d) => swapItem(d, itId, itemId, toId)); close(); toast(e || "Swapped"); };
  const doAdd = (a) => { const e = commit((d) => addActivity(d, itId, D.date, a.ActivityID)); close(); toast(e || `Added ${a.ActivityName}`); };
  const doRem = (item) => { const copy = { ...item }; commit((d) => removeItem(d, itId, item.ItineraryItemID)); close(); toast("Activity removed", "Undo", () => commit((d) => { d.itinerary_item.push(copy); recalc(d, itId); })); };
  const doRegenDay = () => { const res = commit((d) => regenerateDay(d, itId, D.date)); toast(res?.ok ? `Regenerated Day ${day + 1}` : res?.error || "Could not regenerate day"); };
  const dayItems = D.stops.map((s) => s.item);
  const dayResolved = isDayResolved(dayItems);
  const doStatus = (itemId, nextStatus, reason = null) => {
    const res = commit((d) => advanceItemStatus(d.itinerary_item.filter((i) => i.ItineraryID === itId && i.ItemDate === D.date && (i.ActivityID || i.MealID)), itemId, nextStatus, reason));
    toast(res?.ok ? `Marked ${nextStatus}` : res?.error || "Cannot update status");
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
  const stops = [
    ...D.stops.map((s) => ({ lat: s.pl.Latitude, lng: s.pl.Longitude, name: s.name })),
    ...(D.stay?.pl?.Latitude != null ? [{ lat: D.stay.pl.Latitude, lng: D.stay.pl.Longitude, name: `Lodging: ${D.stay.row.AccommodationName}` }] : []), // appended last so route-leg indexes stay valid
  ];

  return (
    <Shell active="Trips">
      <div className="flex-1 flex flex-col overflow-auto lg:overflow-hidden lg:grid lg:grid-cols-[minmax(460px,700fr)_minmax(280px,660fr)] min-h-0">
        <main className="bg-bg2 p-4 md:p-8 lg:overflow-auto flex flex-col gap-4 min-w-0">
          <div className="flex justify-between items-center gap-3 flex-wrap">
            <div><h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">{it.ItineraryName}</h1><div className="text-tx2">{dateRange(it.StartDate, it.EndDate)} · {it.NumberOfTravelers} traveler{it.NumberOfTravelers > 1 ? "s" : ""} · {v.dest.DestinationName} · <b>{it.Status}</b></div></div>
            <div className="flex gap-2 flex-wrap items-center">
              {!booked && <button className="btn" onClick={() => setM({ k: "edit" })}>Edit details</button>}
              <MoreMenu items={[
                [busy ? "Checking availability…" : "Check availability", refresh, busy],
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
            <span className="lab text-tx2">{mode === "Plan" ? (booked ? "Booked trips can't be edited" : "Swap, add or remove stops and pick lodging") : `${doneCount} of ${D.stops.length} done on Day ${day + 1}`}</span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">{v.days.map((x, i) => <button key={x.date} className={`chip shrink-0 !py-1.5 text-left ${i === day ? "chip-on" : ""}`} onClick={() => setDay(i)}><span className="block leading-tight">Day {i + 1}</span><span className={`block lab font-normal ${i === day ? "text-white/75" : "text-tx2"}`}>{fDate(x.date, { weekday: "short", month: "short", day: "numeric" })}</span></button>)}</div>
          {mode === "Plan" && !booked && <div className="flex gap-2 flex-wrap"><button className="btn-sm" onClick={() => setM({ k: "add" })}>+ Add activity</button><button className="btn-sm" onClick={doRegenDay}>↻ Regenerate Day {day + 1}</button></div>}
          {mode === "Track" && D.stops.length > 0 && <Chips small options={[["All", "All", D.stops.length], ["Todo", "To do", D.stops.length - doneCount - skippedCount], ["Done", "Done", doneCount], ["Skipped", "Skipped", skippedCount]]} value={show} onChange={setShow} />}
          {SLOTS.map(([k, label, c]) => {
            const L = D.stops.map((s, idx) => ({ ...s, idx })).filter((s) => slotOf(s.item.StartTime) === k && (mode === "Plan" || matchShow(s.item.ItemStatus))); if (!L.length) return null;
            return (
              <div key={k} className="max-w-[660px]">
                <div className={`inline-block px-4 py-1 rounded-t-[10px] lab ${c}`}>{label} · subtotal {fmt(L.reduce((s, x) => s + x.item.EstimatedCost, 0))}</div>
                <div className={`${c} rounded-b-2xl rounded-tr-2xl p-3 flex flex-col gap-2`}>
                  {L.map((s) => { const leg = D.legs.find((g) => g.to === s.idx), badge = sourceBadge(db, s.item, s.row, s.kind), st = s.item.ItemStatus; return (
                    <div key={s.item.ItineraryItemID}>
                      {leg && <div className="lab text-tx2 px-2 pb-1">{leg.boat ? "⚠ Route unavailable · ocean boundary" : `↓ ${leg.mode || "Local"} · ${leg.km.toFixed(1)} km · ${leg.mins} min · ${fmt(leg.cost)}`}</div>}
                      <div className="bg-white rounded-2xl p-2.5 min-h-[72px] flex items-center gap-2 md:gap-3">
                                                <div className="w-[52px] h-[52px] rounded-xl grid place-items-center shrink-0" style={{ background: "linear-gradient(127deg,#d9c9b4,#b89f82 71%)" }}><Icon t={s.kind === "meal" ? "Culinary" : s.row.ActivityType} /></div>
                        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                          <span className="lab text-br">{fT(s.item.StartTime)} – {fT(s.item.EndTime)} · {fD(toMin(s.item.EndTime) - toMin(s.item.StartTime))}</span>
                          <span className="font-semibold truncate"><ExtLink url={s.row.LinkURL}>{s.name}</ExtLink></span>
                          <span className="lab text-tx2 flex gap-2 items-center flex-wrap">{fmt(s.item.EstimatedCost)}<span>{s.pl.DestinationName}</span><span className={`badge ${BD[badge]}`}>{badge}</span>{(st === "Limited" || st === "Unavailable") ? <span className="badge bg-ebg text-df">{st}</span> : mode === "Track" && st !== "Planned" && <span className={`badge ${STATUS_CLS[st] || "bg-bg2 text-tx2"}`}>{st}</span>}</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {mode === "Track" && st !== "Completed" && st !== "Skipped" && st !== "Cancelled" && (
                            <>
                              {st !== "In progress" && <button className="btn-sm" onClick={() => doStatus(s.item.ItineraryItemID, "In progress")}>Start</button>}
                              <button className="btn-sm" onClick={() => doStatus(s.item.ItineraryItemID, "Completed")}>Done</button>
                              <button className="btn-sm" onClick={() => setM({ k: "skip", item: s.item, name: s.name })}>Skip</button>
                            </>
                          )}
                          {mode === "Track" && canReviewItem(s.item) && <button className="btn-sm" onClick={() => setM({ k: "fb", scope: "GeneralTrip", targetType: s.kind, targetId: s.row.ActivityID || s.row.MealID, targetName: s.name })}>Review</button>}
                          {mode === "Plan" && !booked && <><button className="btn-sm" onClick={() => setM({ k: "swap", item: s.item })}>Swap</button><button className="px-1.5 text-base text-tx2" title="Remove" onClick={() => setM({ k: "rem", item: s.item, name: s.name })}>✕</button></>}
                        </div>
                      </div>
                    </div>); })}
                </div>
              </div>);
          })}
          {(D.stay || !isLast) && <div className="max-w-[660px] bg-white rounded-2xl p-3 flex items-center gap-3 flex-wrap">
            {D.stay && <Thumb src={D.stay.row.ImageURL || D.stay.pl.ImageURL} alt={D.stay.row.AccommodationName} icon="Map" size={56} />}
            <div className="flex-1 min-w-0">
              <div className="lab text-tx2">Lodging tonight</div>
              {D.stay ? <><div className="font-semibold truncate"><ExtLink url={D.stay.row.LinkURL}>{D.stay.row.AccommodationName}</ExtLink></div><div className="lab text-tx2">{D.stay.row.AccommodationType} · {D.stay.pl.DestinationName} · {fmt(D.stay.item.EstimatedCost)} · check-in {fT(D.stay.item.StartTime)}{D.stay.row.Address ? ` · ${D.stay.row.Address}` : ""}</div></> : <div className="text-tx2">No lodging chosen for this night.</div>}
            </div>
            {mode === "Plan" && !booked && <button className="btn-sm" onClick={() => setM({ k: "stay" })}>{D.stay ? "Change lodging" : "Choose lodging"}</button>}
          </div>}
          <TransportGuide itId={itId} legs={D.legs} stops={D.stops} fmt={fmt} />
          {mode === "Track" && dayResolved && <div className="note flex justify-between items-center gap-3 flex-wrap"><span>All items for Day {day + 1} are resolved. How did your day go?</span><button className="btn-sm" onClick={() => setM({ k: "fb", scope: "EndOfDay" })}>Submit Day Feedback</button></div>}
          {!D.stops.length && <div className="note">This day is empty.{!booked && <> <button className="text-br font-medium hover:underline" onClick={() => { setMode("Plan"); setM({ k: "add" }); }}>Add an activity</button></>}</div>}
          {mode === "Track" && D.stops.length > 0 && show !== "All" && !D.stops.some((s) => matchShow(s.item.ItemStatus)) && <div className="note">Nothing in “{show === "Todo" ? "To do" : show}” for Day {day + 1}. <button className="text-br font-medium hover:underline" onClick={() => setShow("All")}>Show all</button></div>}
          {booked && <div className="note">This itinerary is booked (simulated), so editing is locked.</div>}
        </main>
        <MapView stops={stops} legs={D.legs} className="h-[340px] shrink-0 lg:h-auto" />
      </div>
      <footer className="h-20 shrink-0 bg-card border border-bd flex items-center gap-3 pl-4 md:pl-8 pr-4 md:pr-6 overflow-auto">
        {[["Transport", T.transport, "#3d6473"], ["Lodging", T.lodging, "#e8592a"], ["Meals", T.meals, "#f59e0b"], ["Activities", T.activities, "#15803d"], ["Other", T.other, "#9ca3af"]].map(([l, x, c]) => <span key={l} className="lab bg-bg2 px-3.5 py-2 rounded-full flex gap-2 items-center whitespace-nowrap"><i className="w-2 h-2 rounded-full" style={{ background: c }} />{l} {fmt(x)}</span>)}
        <span className="flex-1" />
        {df > 0 ? <button disabled={booked} className="bg-ebg text-df font-semibold px-3.5 py-2 rounded-full whitespace-nowrap" onClick={() => setM({ k: "opt" })}>Deficit -{fmt(df)}</button> : <span className="bg-ev text-ok font-semibold px-3.5 py-2 rounded-full whitespace-nowrap">Within budget · {fmt(-df)} left</span>}
      </footer>

      {m?.k === "swap" && <SwapModal itId={itId} item={m.item} onPick={doSwap} onClose={close} fmt={fmt} />}
      {m?.k === "add" && <AddActivityModal region={v.dest.Region} exclude={D.stops.map((x) => x.row.ActivityID).filter(Boolean)} travelers={it.NumberOfTravelers} dayNo={day + 1} fmt={fmt} onPick={doAdd} onClose={close} />}
      {m?.k === "rem" && <Modal onClose={close}><h2 className="text-[22px] font-semibold">Remove this activity?</h2><p className="text-tx2">{m.name} will be removed from Day {day + 1}.</p><Ends><button className="btn" onClick={close}>Keep</button><button className="btn-p" onClick={() => doRem(m.item)}>Remove</button></Ends></Modal>}
      {m?.k === "stay" && <LodgingModal itId={itId} date={D.date} dayNo={v.days.indexOf(D) + 1} onClose={close} />}
      {m?.k === "edit" && <EditModal itId={itId} onClose={close} />}
      {m?.k === "exp" && <ExportModal itId={itId} onClose={close} />}
      {m?.k === "opt" && <AdjustModal itId={itId} onClose={close} onEdit={() => setM({ k: "edit" })} />}
      {m?.k === "fb" && <FeedbackModal initial={m} onClose={close} onSubmit={submitFeedbackDb} />}
      {m?.k === "skip" && <SkipModal item={m.item} name={m.name} onClose={close} onConfirm={(reason) => { doStatus(m.item.ItineraryItemID, "Skipped", reason); close(); }} />}
      {m?.k === "grp" && <GroupModal itId={itId} region={v.dest.Region} onClose={close} />}
    </Shell>
  );
}

function SwapModal({ itId, item, onPick, onClose, fmt }) {
  const { db } = useApp(), opts = swapOptions(db, itId, item.ItineraryItemID), it = db.itinerary.find((x) => x.ItineraryID === itId);
  return (
    <Modal onClose={onClose}>
      <h2 className="text-[22px] font-semibold">Swap activity</h2><p className="text-tx2">Only options that fit the schedule and opening hours are shown.</p>
      {opts.map((o) => { const id = o.row.ActivityID || o.row.MealID, diff = (o.unit * it.NumberOfTravelers) - item.EstimatedCost; return (
        <button key={id} className="opt" onClick={() => onPick(item.ItineraryItemID, id)}><span>{o.name}</span><span className={diff < 0 ? "text-ok font-semibold" : ""}>{fmt(o.unit * it.NumberOfTravelers)}{diff < 0 ? ` · saves ${fmt(-diff)}` : ""}</span></button>); })}
      {!opts.length && <div className="note note-w">No alternatives fit this slot.</div>}
      <Ends><button className="btn" onClick={onClose}>Cancel</button></Ends>
    </Modal>
  );
}

function FeedbackModal({ initial, onClose, onSubmit }) {
  const [scope, setScope] = useState(initial?.scope || "GeneralTrip");
  const [rating, setRating] = useState(5);
  const [msg, setMsg] = useState("");
  const submit = (e) => {
    e.preventDefault();
    if (!msg.trim()) return;
    onSubmit({
      FeedbackScope: scope,
      FeedbackCategory: scope === "SafetyComplaint" ? "Safety" : scope === "InaccuracyReport" ? "ListingAccuracy" : "TripExperience",
      Rating: scope === "InaccuracyReport" ? null : rating,
      Message: msg.trim(),
      TargetType: initial?.targetType || null,
      TargetID: initial?.targetId || null,
      IsSafetyIssue: scope === "SafetyComplaint",
    });
  };
  return (
    <Modal onClose={onClose}>
      <h2 className="text-[22px] font-semibold">{initial?.targetName ? `Review: ${initial.targetName}` : "Trip Feedback & Reporting"}</h2>
      <form onSubmit={submit}>
        <div className="mt-3"><label className="lab text-tx2">Feedback type</label><select className="input mt-1" value={scope} onChange={(e) => setScope(e.target.value)}>{FEEDBACK_SCOPES.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
        {scope !== "InaccuracyReport" && <div className="mt-3"><label className="lab text-tx2">Rating (1–5)</label><input type="number" min="1" max="5" className="input mt-1" value={rating} onChange={(e) => setRating(+e.target.value)} /></div>}
        <div className="mt-3"><label className="lab text-tx2">Details</label><textarea className="input mt-1 !h-24 py-2" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Share your experience, report incorrect listing details, or flag a safety concern..." /></div>
        <Ends><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn-p">Submit</button></Ends>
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

function GroupModal({ itId, region, onClose }) {
  const { db, commit, toast } = useApp();
  const [name, setName] = useState(""), [diet, setDiet] = useState("None"), [acc, setAcc] = useState(""), [email, setEmail] = useState("");
  const travelers = (db.trip_traveler || []).filter((t) => t.ItineraryID === itId);
  const prefsById = Object.fromEntries((db.traveler_preference || []).map((p) => [p.TravelerID, p]));
  const summary = summarizeGroupRequirements(travelers, prefsById);
  const mealCheck = filterGroupMeals(catalog(db, region).meals, summary.individual.map((i) => ({ ...i, MandatoryConstraints: i.MandatoryConstraints })));
  const add = () => {
    if (!name.trim()) return;
    commit((d) => {
      const t = insert(d, "trip_traveler", { ItineraryID: itId, TravelerName: name.trim(), IsOrganizer: travelers.length === 0, AgeGroup: "Adult", SubmissionStatus: "Organizer-Entered", IsSynthetic: false, CreatedAt: now() });
      insert(d, "traveler_preference", { TravelerID: t.TravelerID, DietaryRequirements: diet, AccessibilityRequirements: acc.trim() || null, MandatoryConstraints: diet !== "None" ? [diet] : [], FlexiblePreferences: [], UpdatedAt: now() });
    });
    setName(""); setAcc(""); toast("Traveler added");
  };
  const invite = () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return toast("Enter a valid invitee email");
    const token = "inv_" + Math.random().toString(36).slice(2, 10);
    commit((d) => insert(d, "traveler_invitation", { ItineraryID: itId, InviteeEmail: email.trim().toLowerCase(), InviteToken: token, Status: "Pending", SentAt: now() }));
    setEmail(""); toast(`Invitation created (${token})`);
  };
  return (
    <Modal onClose={onClose}>
      <h2 className="text-[22px] font-semibold">Group Travelers &amp; Compatibility</h2>
      <p className="text-tx2">Mandatory constraints: {summary.groupMandatory.length ? summary.groupMandatory.join(", ") : "None"} · Compatible meals in region: {mealCheck.compatible.length}/{catalog(db, region).meals.length}</p>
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
      <div className="mt-4 flex gap-2"><input className="input flex-1" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Invite traveler by email" /><button className="btn-sm" onClick={invite}>Send invite</button></div>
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

const ACT_TYPES = ["All", "Heritage", "Culinary", "Nature", "Coastal"];
function AddActivityModal({ region, exclude, travelers, dayNo, fmt, onPick, onClose }) {
  const { db } = useApp();
  const [q, setQ] = useState(""), [type, setType] = useState("All"), [price, setPrice] = useState("All"), [sort, setSort] = useState("rec");
  const base = activeActivities(db).filter((a) => place(db, a.DestinationID)?.Region === region && !exclude.includes(a.ActivityID));
  const s = q.trim().toLowerCase();
  let L = base.filter((a) => (type === "All" || a.ActivityType === type) && matchPrice(price, a.ActivityCost) && (!s || `${a.ActivityName} ${a.Description || ""} ${place(db, a.DestinationID)?.DestinationName}`.toLowerCase().includes(s)));
  if (sort === "low") L = [...L].sort((a, b) => a.ActivityCost - b.ActivityCost);
  if (sort === "short") L = [...L].sort((a, b) => (a.Duration || 0) - (b.Duration || 0));
  if (sort === "az") L = [...L].sort((a, b) => a.ActivityName.localeCompare(b.ActivityName));
  const counts = Object.fromEntries(ACT_TYPES.map((t) => [t, base.filter((a) => t === "All" || a.ActivityType === t).length]));
  const reset = () => { setQ(""); setType("All"); setPrice("All"); };
  return (
    <Modal onClose={onClose} wide>
      <h2 className="text-[22px] font-semibold">Add activity to Day {dayNo}</h2>
      <p className="text-tx2">It must fit opening hours and the existing schedule. Prices are for {travelers} traveler{travelers > 1 ? "s" : ""}.</p>
      <div className="grid gap-2 sm:grid-cols-[1.5fr_1fr_1fr] mt-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search activities..." />
        <Select label="Price" value={price} onChange={setPrice} options={PRICE_OPTS(fmt)} />
        <Select label="Sort" value={sort} onChange={setSort} options={[["rec", "Recommended"], ["low", "Cheapest first"], ["short", "Shortest first"], ["az", "Name: A to Z"]]} />
      </div>
      <div className="mt-3"><Chips small options={ACT_TYPES.map((t) => [t, t, counts[t]])} value={type} onChange={setType} /></div>
      <div className="mt-2 max-h-[45vh] overflow-auto -mx-1 px-1">
        {L.map((a) => <button key={a.ActivityID} className="opt" onClick={() => onPick(a)}>
          <span className="flex items-center gap-2.5 min-w-0"><Icon t={a.ActivityType} size={18} /><span className="min-w-0"><span className="block truncate font-medium">{a.ActivityName}</span><span className="block lab text-tx2 truncate">{a.ActivityType} · {a.Duration ? fD(a.Duration) : "Flexible"}{a.OpeningTime ? ` · opens ${fT(a.OpeningTime)}` : ""} · {place(db, a.DestinationID)?.DestinationName}</span></span></span>
          <span className="font-semibold whitespace-nowrap">{a.ActivityCost ? fmt(a.ActivityCost * travelers) : "Free"}</span>
        </button>)}
        {!L.length && <div className="mt-2"><EmptyResults title={base.length ? "No activities match" : "Every activity here is already in this day"} hint={base.length ? "Try another type or price." : ""} onReset={base.length ? reset : null} /></div>}
      </div>
      <Ends><button className="btn" onClick={onClose}>Cancel</button></Ends>
    </Modal>
  );
}
