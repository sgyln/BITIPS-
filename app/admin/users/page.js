"use client";
import { useState } from "react";
import AdminShell from "@/components/AdminShell";
import { useApp } from "@/components/Providers";
import { Ends, Modal } from "@/components/ui";
import { now } from "@/lib/db";

export default function UsersPage() {
  const { db, user: me, save, toast } = useApp(), [q, setQ] = useState(""), [ask, setAsk] = useState(null);
  const rows = db.user.filter((u) => !q || `${u.FirstName} ${u.LastName} ${u.Email}`.toLowerCase().includes(q.toLowerCase()));
  const upd = async (u, patch, what) => { const error = await save((d) => { Object.assign(d.user.find((x) => x.UserID === u.UserID), patch, { UpdatedAt: now() }); }); toast(error || "User updated"); }; // The role or status change is recorded by the database (migration 0010).
  return (
    <AdminShell active="Users">
      <div className="max-w-[1100px] flex flex-col gap-4">
        <div><h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Users &amp; roles</h1><div className="text-tx2">Travelers and administrators. Suspended accounts lose all access. New accounts are created through registration.</div></div>
        <input className="input !max-w-[360px]" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="box !p-0 overflow-auto"><table className="w-full"><thead><tr>{["Name", "Email", "Phone", "Role", "Status", "Created", ""].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody>{rows.map((u) => { const self = u.UserID === me.UserID; return (
            <tr key={u.UserID}><td className="td">{u.FirstName} {u.LastName}{self && <span className="badge bg-bg2 text-tx2 ml-2">you</span>}</td><td className="td">{u.Email}</td><td className="td">{u.PhoneNumber || "—"}</td>
              <td className="td"><select disabled={self || u.AccountStatus === "Deleted"} className="h-9 rounded-lg border border-bd px-2 bg-white" value={u.UserRole} onChange={(e) => setAsk({ u, patch: { UserRole: e.target.value }, what: "Role → " + e.target.value, title: `Make ${u.FirstName} ${u.LastName} ${e.target.value === "Administrator" ? "an Administrator" : "a Traveler"}?`, body: e.target.value === "Administrator" ? "They will get full access to the admin portal, catalog and all users." : "They will lose access to the admin portal." })}><option>Traveler</option><option>Administrator</option></select></td>
              <td className="td"><span className={`badge ${u.AccountStatus === "Active" ? "bg-ev text-ok" : u.AccountStatus === "Deleted" ? "bg-bg2 text-tx2" : "bg-ebg text-df"}`}>{u.AccountStatus}</span></td><td className="td">{u.CreatedAt ? String(u.CreatedAt).slice(0, 10) : "—"}</td>
              <td className="td text-right">{u.AccountStatus === "Deleted" ? <span className="lab text-tx2">Deleted by the traveler</span> : <button disabled={self} className="btn-sm" onClick={() => setAsk(u.AccountStatus === "Active" ? { u, patch: { AccountStatus: "Suspended" }, what: "Suspended", title: `Suspend ${u.FirstName} ${u.LastName}?`, body: "They are signed out and can't see their trips or pay until you reactivate them." } : { u, patch: { AccountStatus: "Active" }, what: "Reactivated", title: `Reactivate ${u.FirstName} ${u.LastName}?`, body: "They can sign in and use the app again." })}>{u.AccountStatus === "Active" ? "Suspend" : "Reactivate"}</button>}</td></tr>); })}</tbody></table></div>
      </div>
      {ask && <Modal onClose={() => setAsk(null)}><h2 className="text-[22px] font-semibold">{ask.title}</h2><p className="text-tx2">{ask.body}</p><Ends><button className="btn" onClick={() => setAsk(null)}>Cancel</button><button className="btn-p" onClick={() => { upd(ask.u, ask.patch, ask.what); setAsk(null); }}>Confirm</button></Ends></Modal>}
    </AdminShell>
  );
}
