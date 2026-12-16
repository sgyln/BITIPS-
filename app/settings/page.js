"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import { Ends, Modal } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { CURS } from "@/lib/consts";

const LANGS = ["English", "Filipino", "Hiligaynon", "Cebuano"];
export default function SettingsPage() {
  const r = useRouter(), { db, user, isAdmin, prefRow, setSetting, setPicks, setSearch, toast, deleteAccount } = useApp(), [m, setM] = useState(null);
  const [confirm, setConfirm] = useState(""), [busy, setBusy] = useState(false), [delErr, setDelErr] = useState("");
  const row = prefRow || {};
  const tg = (k, l) => (
    <div className="row items-center"><span>{l}</span>
      <button aria-label={l} onClick={() => setSetting({ [k]: !(row[k] ?? false) })} className={`relative w-11 h-[26px] rounded-full ${row[k] ? "bg-tx" : "bg-bd"}`}><i className={`absolute top-[3px] w-5 h-5 rounded-full bg-white transition-all ${row[k] ? "left-[21px]" : "left-[3px]"}`} /></button></div>
  );
  const mine = db.itinerary.filter((i) => i.UserID === user.UserID);
  const booked = mine.filter((i) => i.Status === "Booked").length;
  const doDelete = async () => { setBusy(true); setDelErr(""); const res = await deleteAccount(); setBusy(false); if (res?.error) setDelErr(res.error); };
  const json = JSON.stringify({ user: { ...user, auth_id: undefined }, preferences: prefRow, itineraries: mine.map((i) => ({ ...i, items: db.itinerary_item.filter((x) => x.ItineraryID === i.ItineraryID), budget: db.trip_budget.find((b) => b.ItineraryID === i.ItineraryID) })), bookings: db.booking.filter((b) => b.UserID === user.UserID), transactions: db.transaction.filter((t) => t.UserID === user.UserID), reviews: (db.listing_review || []).filter((x) => x.UserID === user.UserID) }, null, 1);
  const pick = (k, list, label) => (
    <Modal onClose={() => setM(null)}><h2 className="text-[22px] font-semibold">{label}</h2>
      {list.map((v) => <button key={v} className="opt" onClick={() => { setSetting({ [k]: v }); setM(null); toast(`${v} selected${k === "Language" ? " (text stays English in this prototype)" : ""}`); }}><span>{v}</span><span>{row[k] === v ? "✓" : ""}</span></button>)}
      <Ends><button className="btn" onClick={() => setM(null)}>Close</button></Ends></Modal>
  );
  return (
    <Shell active="Profile">
      <main className="flex-1 overflow-auto p-4 md:p-8"><div className="max-w-[640px] flex flex-col gap-4">
        <div className="flex justify-between items-center"><h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Settings</h1><button className="btn" onClick={() => r.push("/profile")}>← Back to profile</button></div>
        <div className="box"><b>Notifications</b>{tg("NotifyBudgetAlerts", "Budget alerts")}{tg("NotifyReminders", "Trip reminders")}{tg("NotifyTips", "Tips & offers")}</div>
        <div className="box"><b>Display &amp; Units</b><div className="row"><span>Currency</span><button className="text-br" onClick={() => setM("cur")}>{row.DisplayCurrency || "PHP"} →</button></div><div className="row"><span>Language</span><button className="text-br" onClick={() => setM("lang")}>{row.Language || "English"} →</button></div></div>
        <div className="box"><b>Data &amp; Privacy</b><div className="row"><span>Cached search data</span><button className="text-br" onClick={() => setM("clear")}>Clear →</button></div><div className="row"><span>Password</span><button className="text-br" onClick={() => r.push("/reset-password")}>Change →</button></div><div className="row"><span>Download my data</span><button className="text-br" onClick={() => setM("data")}>View →</button></div></div>
        <div className="box"><b>Delete account</b><p className="text-tx2 text-sm mt-1">Removes your profile details, preferences, reviews and trips you haven't booked. You can download your data first.</p>{isAdmin ? <p className="lab text-tx2 mt-2">Administrator accounts can't be deleted here. Ask another administrator to remove your admin role first.</p> : <button className="btn mt-3 !text-df" onClick={() => { setConfirm(""); setDelErr(""); setM("del"); }}>Delete my account</button>}</div>
      </div></main>
      {m === "cur" && pick("DisplayCurrency", Object.keys(CURS), "Currency")}
      {m === "lang" && pick("Language", LANGS, "Language")}
      {m === "clear" && <Modal onClose={() => setM(null)}><h2 className="text-[22px] font-semibold">Clear cached data?</h2><p className="text-tx2">Clears your search text and queued activities. Saved trips are kept.</p><Ends><button className="btn" onClick={() => setM(null)}>Cancel</button><button className="btn-p" onClick={() => { setPicks([]); setSearch({ q: "", c: "All" }); setM(null); toast("Cached data cleared"); }}>Clear</button></Ends></Modal>}
      {m === "del" && <Modal onClose={() => !busy && setM(null)}>
        <h2 className="text-[22px] font-semibold">Delete your account?</h2>
        <p className="text-tx2 mt-1">This can't be undone. You'll be signed out, and you can sign up again later with the same email as a new account.</p>
        <ul className="text-sm mt-3 flex flex-col gap-1.5 list-disc pl-5">
          <li>Removed: your name, phone, preferences, reviews, invitations and {mine.filter((i) => i.Status !== "Booked").length} trip{mine.filter((i) => i.Status !== "Booked").length === 1 ? "" : "s"} you haven't booked.</li>
          {booked > 0 && <li>Kept without your name: {booked} booked trip{booked === 1 ? "" : "s"} with {booked === 1 ? "its" : "their"} booking and payment records, because they're needed for refunds and accounting.</li>}
          <li>Kept: the activity log and any safety reports you sent, linked to an unnamed account.</li>
        </ul>
        <label className="block mt-4 text-sm">Type <b>DELETE</b> to confirm<input className="input mt-1" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" /></label>
        {delErr && <p className="text-df text-sm mt-2" role="alert">{delErr}</p>}
        <Ends><button className="btn" disabled={busy} onClick={() => setM(null)}>Cancel</button><button className="btn-p !bg-df !border-df" disabled={confirm !== "DELETE" || busy} onClick={doDelete}>{busy ? "Deleting…" : "Delete account"}</button></Ends>
      </Modal>}
      {m === "data" && <Modal onClose={() => setM(null)} wide><h2 className="text-[22px] font-semibold">Download my data</h2><textarea readOnly value={json} className="w-full h-[240px] mt-3 border border-bd rounded-xl p-3 font-mono text-xs bg-white" /><Ends><button className="btn" onClick={() => setM(null)}>Close</button><button className="btn-p" onClick={() => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([json], { type: "application/json" })); a.download = "bitips-my-data.json"; a.click(); toast("Download started"); }}>Download JSON</button></Ends></Modal>}
    </Shell>
  );
}
