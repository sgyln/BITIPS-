"use client";
import { useMemo, useState } from "react";
import AdminShell from "@/components/AdminShell";
import { useApp } from "@/components/Providers";
import { ChartCard, Donut, HBar, Kpi, foldOther } from "@/components/Charts";
import { audit, insert, now } from "@/lib/db";
import { avg, countBy } from "@/lib/analytics";

const PRI = { Critical: 0, High: 1, Normal: 2, Low: 3 };

// Feedback travelers send from their trips (day ratings, problem reports, safety issues) and the
// listing corrections waiting for verification. Safety and critical items sort first.
export default function FeedbackPage() {
  const { db, user, commit, toast } = useApp();
  const [show, setShow] = useState("Open"), [scope, setScope] = useState("All"), [q, setQ] = useState("");
  const fb = db.itinerary_feedback || [], acts = db.feedback_action || [];
  const handled = (f) => acts.some((a) => a.FeedbackID === f.FeedbackID && a.ActionType === "AdminReviewed");
  const who = (f) => { const u = db.user.find((x) => x.UserID === f.UserID); return u ? `${u.FirstName} ${u.LastName}` : "—"; };
  const trip = (f) => db.itinerary.find((i) => i.ItineraryID === f.ItineraryID)?.ItineraryName || "—";
  const rows = useMemo(() => fb.filter((f) => (show === "All" || (show === "Open" ? !handled(f) : show === "Safety" ? f.IsSafetyIssue : handled(f))) && (scope === "All" || f.FeedbackScope === scope) && (!q || `${f.Message} ${who(f)} ${trip(f)}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (b.IsSafetyIssue - a.IsSafetyIssue) || ((PRI[a.PriorityLevel] ?? 2) - (PRI[b.PriorityLevel] ?? 2)) || String(b.CreatedAt).localeCompare(String(a.CreatedAt))), [fb, acts, show, scope, q, db]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = fb.filter((f) => !handled(f)), safety = open.filter((f) => f.IsSafetyIssue);
  const pending = (db.listing_verification_request || []).filter((v) => v.Status === "Pending").sort((a, b) => (PRI[a.PriorityLevel] ?? 2) - (PRI[b.PriorityLevel] ?? 2));
  const cats = countBy(fb.map((f) => f.FeedbackCategory)), scopes = countBy(fb.map((f) => f.FeedbackScope));
  const markHandled = (f) => { const e = commit((d) => { insert(d, "feedback_action", { FeedbackID: f.FeedbackID, ActionType: "AdminReviewed", ActionDetails: `Reviewed by ${user.FirstName} ${user.LastName}`, ProcessedAutomatically: false, CreatedAt: now() }); audit(d, user.UserID, "FEEDBACK_REVIEWED", `Reviewed feedback #${f.FeedbackID}`); }); toast(e || "Marked as handled"); };
  const decide = (v, Status) => { const e = commit((d) => { const x = d.listing_verification_request.find((r) => r.VerificationRequestID === v.VerificationRequestID); if (x) { x.Status = Status; x.ResolvedAt = now(); } audit(d, user.UserID, "VERIFICATION_RESOLVED", `${Status === "Rejected" ? "Dismissed" : "Verified"} ${v.TargetType} #${v.TargetID}`); }); toast(e || (Status === "Rejected" ? "Dismissed" : "Marked verified")); };
  return (
    <AdminShell active="Feedback">
      <div className="max-w-[1200px] flex flex-col gap-4">
        <div><h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Feedback &amp; reports</h1><div className="text-tx2">What travelers send from their trips, and listing corrections to verify. Safety reports come first.</div></div>
        <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
          <Kpi label="Open feedback" value={open.length} sub={`of ${fb.length} received`} />
          <Kpi label="Open safety reports" value={safety.length} />
          <Kpi label="Listings to verify" value={pending.length} />
          <Kpi label="Average day rating" value={fb.some((f) => f.Rating) ? `${avg(fb.filter((f) => f.Rating).map((f) => f.Rating)).toFixed(1)} ★` : "—"} sub={`${fb.filter((f) => f.Rating).length} rated`} />
        </div>
        {pending.length > 0 && <section className="box"><h2 className="font-semibold">Listings to verify</h2><div className="lab text-tx2 mb-2">Corrections travelers reported. Public catalog changes need a check first.</div>
          {pending.map((v) => <div key={v.VerificationRequestID} className="row items-center"><span><span className={`badge mr-2 ${v.PriorityLevel === "Critical" ? "bg-ebg text-df" : "bg-bg2 text-tx2"}`}>{v.PriorityLevel}</span><b>{v.TargetType} #{v.TargetID}</b> · {v.ReportedIssue}</span><span className="flex gap-1.5"><button className="btn-sm" onClick={() => decide(v, "VerifiedAndUpdated")}>Verify</button><button className="btn-sm" onClick={() => decide(v, "Rejected")}>Dismiss</button></span></div>)}</section>}
        <div className="grid lg:grid-cols-2 gap-4">
          <ChartCard title="What feedback is about" table={{ head: ["Category", "Items"], rows: cats }} insight={cats.length ? `${cats[0][0]} is the most common topic (${cats[0][1]} of ${fb.length}).` : null}><HBar rows={cats.slice(0, 8)} color="#6a4ce2" /></ChartCard>
          <ChartCard title="Where it was sent from" table={{ head: ["Scope", "Items"], rows: scopes }}><Donut rows={foldOther(scopes, 5)} /></ChartCard>
        </div>
        <div className="box !py-3 flex gap-2 flex-wrap items-end">
          <div className="fx-seg" role="tablist">{["Open", "Safety", "Handled", "All"].map((k) => <button key={k} role="tab" aria-selected={show === k} onClick={() => setShow(k)}>{k}</button>)}</div>
          <select aria-label="Scope" className="input !h-10 !w-[180px]" value={scope} onChange={(e) => setScope(e.target.value)}>{["All", ...scopes.map((s) => s[0])].map((x) => <option key={x}>{x}</option>)}</select>
          <input className="input !h-10 !w-[260px]" placeholder="Search message, traveler or trip" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          {rows.slice(0, 200).map((f) => <article key={f.FeedbackID} className={`box !p-4 flex gap-3 items-start ${f.IsSafetyIssue ? "border-l-4 !border-l-df" : ""}`}>
            <div className="flex-1 min-w-0">
              <div className="flex gap-2 flex-wrap items-center">{f.IsSafetyIssue && <span className="badge bg-ebg text-df">Safety</span>}<span className="badge bg-bg2 text-tx2">{f.FeedbackScope}</span><span className="badge bg-bg2 text-tx2">{f.FeedbackCategory}</span>{f.Rating ? <span className="lab">{"★".repeat(f.Rating)}</span> : null}<span className="lab text-tx2">{who(f)} · {trip(f)} · {String(f.CreatedAt).slice(0, 10)}</span></div>
              <p className="mt-1">{f.Message || <span className="text-tx2">Rating only</span>}</p>
            </div>
            {handled(f) ? <span className="badge bg-ev text-ok shrink-0">Handled</span> : <button className="btn-sm shrink-0" onClick={() => markHandled(f)}>Mark handled</button>}
          </article>)}
          {!rows.length && <div className="box text-tx2">Nothing here.</div>}
        </div>
      </div>
    </AdminShell>
  );
}
