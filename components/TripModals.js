"use client";
import { useState } from "react";
import { Ends, Field, Modal } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { applyAdjustments, previewAdjustments, suggestAdjustments, updateTrip, viewTrip } from "@/lib/engine";
import { insert, now, audit } from "@/lib/db";
import { buildItineraryPdf } from "@/lib/pdf";
import { budgetInput,budgetNumber,budgetError } from "@/lib/plan-flow";
import { CURS, MAX_BUDGET, travelerLimit } from "@/lib/consts";

export function EditModal({ itId, onClose }) {
  const { db, commit, toast } = useApp(), v = viewTrip(db, itId);
  const MAX_TRAVELERS = travelerLimit(db.system_rule);
  const [f, setF] = useState({ title: v.it.ItineraryName, budget: budgetInput(v.budget.TotalBudget), trav: v.it.NumberOfTravelers, cur: v.budget.DisplayCurrency }), [e, setE] = useState({});
  const save = () => {
    const x = {};
    if (!f.title.trim()) x.title = "Required"; if (budgetError(f.budget)) x.budget = budgetError(f.budget); if (!(Number.isInteger(f.trav) && f.trav >= 1 && (f.trav === v.it.NumberOfTravelers || f.trav <= MAX_TRAVELERS))) x.trav = `Whole number from 1 to ${MAX_TRAVELERS}`;
    setE(x); if (Object.keys(x).length) return;
    const error=commit((d) => updateTrip(d, itId, { ...f, budget:budgetNumber(f.budget), title: f.title.trim() })); if(error)return toast(error); onClose(); toast("Trip updated");
  };
  return (
    <Modal onClose={onClose}>
      <h2 className="text-[22px] font-semibold">Edit trip details</h2>
      <Field label="Trip name" error={e.title}><input className="input" value={f.title} onChange={(x) => setF({ ...f, title: x.target.value })} /></Field>
      <Field label="Total budget (PHP)" error={e.budget}><input type="number" min={1000} max={MAX_BUDGET} step="0.01" inputMode="decimal" className="input" value={f.budget} onChange={(x) => setF({ ...f, budget: x.target.value })} /></Field>
      <Field label="Travelers" error={e.trav}><input type="number" min={1} max={Math.max(MAX_TRAVELERS, v.it.NumberOfTravelers)} step={1} className="input" value={f.trav} onChange={(x) => setF({ ...f, trav: +x.target.value })} /></Field>
      <Field label="Display currency"><select className="input" value={f.cur} onChange={(x) => setF({ ...f, cur: x.target.value })}>{Object.keys(CURS).map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Ends><button className="btn" onClick={onClose}>Cancel</button><button className="btn-p" onClick={save}>Save</button></Ends>
    </Modal>
  );
}

export function ExportModal({ itId, onClose }) {
  const { db, commit, toast, user } = useApp();
  const [z, setZ] = useState("A4"), [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const { doc, name } = await buildItineraryPdf(db, itId, z); doc.save(name);
      commit((d) => { insert(d, "pdf_report", { ItineraryID: itId, UserID: user.UserID, ReportType: "Itinerary & Expense Report", GeneratedDate: now(), FileName: name, ReportStatus: "Generated" }); audit(d, user.UserID, "PDF_EXPORT", name, "Success", itId); });
      toast("PDF saved"); onClose();
    } catch { toast("Couldn't create the PDF"); setBusy(false); }
  };
  return (
    <Modal onClose={onClose}>
      <h2 className="text-[22px] font-semibold">Export PDF</h2><p className="text-tx2">Schedule, route overview and expense breakdown.</p>
      <Field label="Page size"><select className="input" value={z} onChange={(e) => setZ(e.target.value)}><option>A4</option><option>Letter</option></select></Field>
      <Ends><button className="btn" onClick={onClose}>Cancel</button><button className="btn-p" disabled={busy} onClick={go}>{busy ? "Creating…" : "Export PDF"}</button></Ends>
    </Modal>
  );
}

// Traveler-controlled adjustment: each ranked suggestion is accepted or rejected individually.
export function AdjustModal({ itId, onClose, onEdit }) {
  const { db, commit, toast } = useApp(), v = viewTrip(db, itId);
  const [sugs] = useState(() => suggestAdjustments(db, itId));
  const [on, setOn] = useState(() => new Set(sugs.filter((s) => s.preselected).map((s) => s.id)));
  const df=v.totals.deficit, preview=previewAdjustments(db,itId,sugs.filter(s=>on.has(s.id))),saved=preview.saving||0,left=df-saved;
  const toggle = (id) => { const n = new Set(on); n.has(id) ? n.delete(id) : n.add(id); setOn(n); };
  const apply = () => { const error=commit((d) => applyAdjustments(d, itId, sugs.filter((s) => on.has(s.id)))); if(error)return toast(error); onClose(); toast("Recalculated and revalidated."); };
  const C = { pref: "Preference", budget: "Budget", schedule: "Schedule", data: "Data", route: "Route" };
  return (
    <Modal onClose={onClose} dark wide>
      <h2 className="text-[22px] font-semibold">Optimize Your Budget</h2>
      <div className="bg-ebg rounded-xl p-4 my-4">
        <div className="text-df font-medium text-[15px]">{df > 0 ? "Budget Deficit Detected: -" + v.fmt(df) : "Your plan is within budget"}</div>
        <div>{df > 0 ? `Accept or reject each suggestion. Nothing changes until you confirm. Target: within ${v.fmt(v.budget.TotalBudget)}.` : "No changes are needed."}</div>
      </div>
      {preview.error&&<div className="note note-w">{preview.error}</div>}
      <div className="grid sm:grid-cols-2 gap-3">
        {sugs.map((s) => (
          <button key={s.id} onClick={() => toggle(s.id)} className={`text-left rounded-[20px] border p-3.5 ${on.has(s.id) ? "border-tx bg-bg2" : "border-bd bg-white"}`}>
            <div className="flex justify-between gap-2"><div className="lab text-tx2 line-through">{s.date} · {s.fromName}</div><span className="lab">{on.has(s.id) ? "✓ Accepted" : "Rejected"}</span></div>
            <div className="font-semibold mt-0.5">{s.toName}{s.nights ? " (one night)" : ""}</div>
            <div className="flex gap-2 mt-1.5 flex-wrap"><span className="badge bg-af text-br">{Math.round(s.parts.budget * 100)}% of deficit</span><span className="badge bg-ev text-ok">Estimated saving {v.fmt(s.saving)}</span></div>
            <div className="lab text-tx2 mt-1.5">{Object.keys(C).map((k) => `${C[k]} ${Math.round(s.parts[k] * 100)}`).join(" · ")}</div>
          </button>
        ))}
      </div>
      {!sugs.length && <div className="note note-w">No lower-cost alternatives fit the schedule.</div>}
      {df > 0 && sugs.length > 0 && <div className={`note ${left > 0 ? "note-w" : ""}`}>{left > 0 ? `Still ${v.fmt(left)} over with the selected changes.` : `Selected changes would bring the plan ${v.fmt(-left)} under budget.`}</div>}
      <Ends>
        <button className="btn" onClick={onClose}>Keep Original</button>
        {df > 0 && <button className="btn" onClick={onEdit}>Adjust Budget</button>}
        <button className="btn-p" disabled={!on.size||!!preview.error} onClick={apply}>Confirm &amp; Recalculate</button>
      </Ends>
    </Modal>
  );
}
