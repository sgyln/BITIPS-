"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import AdminShell from "@/components/AdminShell";
import { useApp } from "@/components/Providers";
import { adminAudit, auditSide } from "@/lib/analytics";

// The organization's own log: what administrators changed and what the database recorded on their
// behalf. Traveler actions live under Traveler analytics > Activity log.
export default function AuditPage() {
  const { db } = useApp(), [type, setType] = useState("All"), [st, setSt] = useState("All"), [q, setQ] = useState(""), [from, setFrom] = useState(""), [to, setTo] = useState(""), [desc, setDesc] = useState(true);
  const who = (id) => { const u = db.user.find((x) => x.UserID === id); return u ? `${u.FirstName} ${u.LastName}` : "System"; };
  const all = useMemo(() => adminAudit(db), [db]);
  const types = ["All", ...[...new Set(all.map((a) => a.ActionType))].sort()];
  const rows = all.filter((a) => (type === "All" || a.ActionType === type) && (st === "All" || a.ActivityStatus === st) && (!from || a.ActionDateTime.slice(0, 10) >= from) && (!to || a.ActionDateTime.slice(0, 10) <= to) && (!q || `${a.ActionDescription} ${who(a.UserID)}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (desc ? -1 : 1) * a.ActionDateTime.localeCompare(b.ActionDateTime)).slice(0, 300);
  const failed = all.filter((a) => a.ActivityStatus === "Failed").length;
  return (
    <AdminShell active="Admin log">
      <div className="max-w-[1200px] flex flex-col gap-4">
        <div><h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Admin log</h1><div className="text-tx2">Changes made by administrators and recorded by the database: catalog edits, prices, roles, rules and reports. Traveler actions are under <Link className="underline" href="/admin/travelers?tab=log">Traveler analytics</Link>.</div></div>
        <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
          {[["Admin events", all.length], ["By administrators", all.filter((a) => auditSide(db, a) === "admin").length], ["Recorded by the system", all.filter((a) => auditSide(db, a) === "system").length], ["Failed", failed]].map(([a, b]) => <div key={a} className="box !p-4"><div className="lab text-tx2">{a}</div><b className="text-2xl tabular-nums">{b}</b></div>)}
        </div>
        <div className="flex gap-2 flex-wrap items-end">
          <select aria-label="Action" className="input !w-[220px] !h-10" value={type} onChange={(e) => setType(e.target.value)}>{types.map((t) => <option key={t}>{t}</option>)}</select>
          <select aria-label="Status" className="input !w-[140px] !h-10" value={st} onChange={(e) => setSt(e.target.value)}>{["All", "Success", "Failed"].map((t) => <option key={t}>{t}</option>)}</select>
          <input aria-label="From" type="date" className="input !w-[160px] !h-10" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input aria-label="To" type="date" className="input !w-[160px] !h-10" value={to} onChange={(e) => setTo(e.target.value)} />
          <input className="input !w-[260px] !h-10" placeholder="Search description or person" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="box !p-0 overflow-auto"><table className="w-full"><thead><tr>
          <th className="th"><button className="font-semibold" onClick={() => setDesc(!desc)}>Time {desc ? "↓" : "↑"}</button></th>{["By", "Action", "Description", "Status"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody>{rows.map((a) => <tr key={a.AuditLogID}><td className="td whitespace-nowrap tabular-nums">{a.ActionDateTime.replace("T", " ").slice(0, 16)}</td><td className="td">{who(a.UserID)}</td><td className="td"><span className="badge bg-bg2 text-tx2">{a.ActionType}</span></td><td className="td">{a.ActionDescription}</td><td className="td"><span className={`badge ${a.ActivityStatus === "Success" ? "bg-ev text-ok" : "bg-ebg text-df"}`}>{a.ActivityStatus}</span></td></tr>)}</tbody></table>{!rows.length && <div className="p-5 text-tx2">No events match.</div>}</div>
        <div className="lab text-tx2">Showing up to 300 matching events.</div>
      </div>
    </AdminShell>
  );
}
