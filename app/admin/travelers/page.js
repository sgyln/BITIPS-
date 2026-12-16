"use client";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AdminShell from "@/components/AdminShell";
import { useApp } from "@/components/Providers";
import { ChartCard, Donut, HBar, Heatmap, Histogram, Kpi, Line, Scatter, binValues, foldOther, pct, peso } from "@/components/Charts";
import { DOW, avg, countBy, insights, travelerAnalytics, travelerAudit } from "@/lib/analytics";

const TABS = [["analytics", "Analytics"], ["people", "Travelers"], ["trips", "Trips"], ["log", "Activity log"]];
const fmtDay = (s) => new Date(s + (s.length === 7 ? "-01" : "") + "T00:00:00").toLocaleDateString("en-US", s.length === 7 ? { month: "short", year: "2-digit" } : { month: "short", day: "numeric" });

export default function Page() { return <Suspense fallback={null}><Travelers /></Suspense>; }

function Travelers() {
  const sp = useSearchParams(), r = useRouter(), tab = TABS.some(([k]) => k === sp.get("tab")) ? sp.get("tab") : "analytics";
  return (
    <AdminShell active="Traveler analytics">
      <div className="max-w-[1200px] flex flex-col gap-4">
        <div><h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Traveler analytics</h1><div className="text-tx2">Only traveler accounts: who they are, the trips they plan, how they rate them and what they do in the app. Administrator activity is in the Admin log.</div></div>
        <div className="fx-seg self-start" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => r.replace(`/admin/travelers?tab=${k}`)}>{l}</button>)}</div>
        {tab === "analytics" && <Analytics />}
        {tab === "people" && <People />}
        {tab === "trips" && <Trips />}
        {tab === "log" && <Log />}
      </div>
    </AdminShell>
  );
}

function Filters({ from, to, setFrom, setTo, region, setRegion, regions, children }) {
  const presets = [["30 days", 30], ["90 days", 90], ["1 year", 365]];
  const today = new Date().toISOString().slice(0, 10), back = (n) => new Date(Date.now() - (n - 1) * 86400000).toISOString().slice(0, 10);
  return (
    <div className="box !py-3 flex gap-2 flex-wrap items-end sticky top-0 z-10">
      <label className="flex flex-col"><span className="lab text-tx2">From</span><input type="date" className="input !h-10 !w-[160px]" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
      <label className="flex flex-col"><span className="lab text-tx2">To</span><input type="date" className="input !h-10 !w-[160px]" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      <div className="flex gap-1">{presets.map(([l, n]) => <button key={l} className="btn-sm" onClick={() => { setFrom(back(n)); setTo(today); }}>{l}</button>)}</div>
      {setRegion && <label className="flex flex-col"><span className="lab text-tx2">Region</span><select className="input !h-10 !w-[190px]" value={region} onChange={(e) => setRegion(e.target.value)}>{["All", ...regions].map((x) => <option key={x}>{x}</option>)}</select></label>}
      {children}
    </div>
  );
}

function Analytics() {
  const { db } = useApp();
  const [from, setFrom] = useState(""), [to, setTo] = useState(""), [region, setRegion] = useState("All"), [dest, setDest] = useState(null);
  const regions = useMemo(() => [...new Set(db.destination.map((d) => d.Region).filter(Boolean))].sort(), [db.destination]);
  const A = useMemo(() => travelerAnalytics(db, { from, to, region }), [db, from, to, region]);
  const I = insights(A, peso), K = A.kpi;
  // A click on a destination bar narrows the trip-level charts to that destination.
  const destId = dest && db.destination.find((d) => d.DestinationName === dest)?.DestinationID;
  const money = dest ? A.money.filter((m) => db.itinerary.find((i) => i.ItineraryID === m.id)?.DestinationID === destId) : A.money;
  const bins = binValues(money.map((m) => m.budget), 8);
  return (
    <>
      <Filters {...{ from, to, setFrom, setTo, region, setRegion, regions }}>
        <span className="lab text-tx2 self-center">Showing {A.R.start} to {A.R.end}{dest ? ` · ${dest}` : ""}</span>
        {dest && <button className="btn-sm" onClick={() => setDest(null)}>Clear {dest}</button>}
      </Filters>
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
        <Kpi label="Active travelers" value={K.travelers} sub={`${K.newTravelers} joined in range`} delta={K.newGrowth} />
        <Kpi label="Trips planned" value={K.trips} delta={K.tripGrowth} />
        <Kpi label="Average budget per trip" value={peso(K.avgBudget)} delta={K.budgetGrowth} />
        <Kpi label="Trips booked" value={pct(K.bookingRate)} sub={`was ${pct(K.prevBookingRate)}`} />
        <Kpi label="Average rating given" value={K.ratings ? `${K.avgRating.toFixed(1)} ★` : "No ratings"} sub={`${K.ratings} rating${K.ratings === 1 ? "" : "s"}`} />
        <Kpi label="Over budget" value={K.overBudget} sub={`of ${A.money.length} trips with a budget`} />
      </div>
      <ChartCard title={`New trips per ${A.byWeek ? "week" : "month"}`} sub="When travelers created their trips" insight={I.trend}
        table={{ head: [A.byWeek ? "Week of" : "Month", "Trips"], rows: A.trend.map(([k, n]) => [k, n]) }}>
        <Line points={A.trend} xfmt={fmtDay} fmt={(x) => Math.round(x)} />
      </ChartCard>
      <div className="grid lg:grid-cols-2 gap-4">
        <ChartCard title="Trips by destination" sub="Click a bar to narrow the budget charts" insight={I.destinations} table={{ head: ["Destination", "Trips"], rows: A.destinations }}>
          <HBar rows={A.destinations.slice(0, 10)} onPick={setDest} picked={dest} />
        </ChartCard>
        <ChartCard title="Where trips stand" sub="Share of trips by status" insight={I.status} table={{ head: ["Status", "Trips"], rows: A.status }}>
          <Donut rows={foldOther(A.status, 6)} />
        </ChartCard>
        <ChartCard title="Trip budgets" sub={`How budgets spread${dest ? ` for ${dest}` : ""}`} insight={dest ? null : I.budgets} table={{ head: ["Budget from", "to", "Trips"], rows: bins.map((b) => [peso(b.from), peso(b.to), b.n]) }}>
          <Histogram bins={bins} fmt={peso} />
        </ChartCard>
        <ChartCard title="Budget against planned spend" sub="Each dot is a trip; orange dots plan to spend more than the budget" insight={dest ? null : I.scatter} table={{ head: ["Trip", "Budget", "Planned"], rows: money.map((m) => [m.label, peso(m.budget), peso(m.planned)]) }}>
          <Scatter pts={money.map((m) => ({ x: m.budget, y: m.planned, label: m.label, flag: m.planned > m.budget }))} xfmt={peso} yfmt={peso} xLabel="Budget" yLabel="Planned" diagonal />
        </ChartCard>
      </div>
      <ChartCard title="When travelers use the app" sub="Actions by weekday and hour, Philippine time" insight={I.heat}
        table={{ head: ["Day", ...Array.from({ length: 24 }, (_, h) => `${h}h`)], rows: A.heat.map((r, i) => [DOW[i], ...r]) }}>
        <Heatmap rows={DOW} cols={Array.from({ length: 24 }, (_, h) => (h === 0 ? "12a" : h < 12 ? `${h}a` : h === 12 ? "12p" : `${h - 12}p`))} value={(r, c) => A.heat[r][c]} unit="actions" />
      </ChartCard>
      <div className="grid lg:grid-cols-2 gap-4">
        <ChartCard title="What travelers ask for" sub="Activity types in profiles and trip preferences" insight={I.prefs} table={{ head: ["Activity type", "Mentions"], rows: A.activityTypes }}>
          <HBar rows={A.activityTypes.slice(0, 8)} color="#00b894" />
        </ChartCard>
        <ChartCard title="Preferred places to stay" sub="From profiles and trip preferences" table={{ head: ["Stay type", "Mentions"], rows: A.stays }}>
          <Donut rows={foldOther(A.stays, 5)} />
        </ChartCard>
      </div>
    </>
  );
}

function People() {
  const { db } = useApp(), [q, setQ] = useState(""), [sort, setSort] = useState(["trips", -1]), [st, setSt] = useState("All");
  const rows = useMemo(() => db.user.filter((u) => u.UserRole === "Traveler").map((u) => {
    const trips = db.itinerary.filter((i) => i.UserID === u.UserID && i.Status !== "Deleted"), ids = new Set(trips.map((i) => i.ItineraryID));
    const ratings = [...(db.itinerary_feedback || []).filter((f) => ids.has(f.ItineraryID) && f.Rating).map((f) => f.Rating), ...(db.listing_review || []).filter((x) => x.UserID === u.UserID).map((x) => x.Rating)];
    const spent = (db.booking || []).filter((b) => b.UserID === u.UserID && b.BookingStatus !== "Cancelled").reduce((s, b) => s + Number(b.TotalAmount || 0), 0);
    const last = (db.audit_log || []).filter((a) => a.UserID === u.UserID).map((a) => a.ActionDateTime).sort().pop();
    const pref = (db.user_preference || []).find((p) => p.UserID === u.UserID);
    return { u, name: `${u.FirstName} ${u.LastName}`, trips: trips.length, booked: trips.filter((i) => i.Status === "Booked").length, rating: avg(ratings), nr: ratings.length, spent, last: last || "", likes: pref?.PreferredActivityType || "" };
  }), [db]);
  const cols = [["name", "Traveler"], ["trips", "Trips"], ["booked", "Booked"], ["spent", "Booked value"], ["rating", "Avg rating"], ["last", "Last active"]];
  const shown = rows.filter((x) => (st === "All" || x.u.AccountStatus === st) && (!q || `${x.name} ${x.u.Email} ${x.likes}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => sort[1] * (typeof a[sort[0]] === "string" ? a[sort[0]].localeCompare(b[sort[0]]) : a[sort[0]] - b[sort[0]]));
  return (
    <>
      <div className="flex gap-2 flex-wrap"><input className="input !max-w-[320px] !h-10" placeholder="Search name, email or interest" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Account status" className="input !w-[160px] !h-10" value={st} onChange={(e) => setSt(e.target.value)}>{["All", "Active", "Suspended", "Deleted"].map((x) => <option key={x}>{x}</option>)}</select>
        <span className="lab text-tx2 self-center">{shown.length} travelers</span></div>
      <div className="box !p-0 overflow-auto"><table className="w-full"><thead><tr>{cols.map(([k, l]) => <th key={k} className="th" aria-sort={sort[0] === k ? (sort[1] > 0 ? "ascending" : "descending") : undefined}><button className="font-semibold" onClick={() => setSort([k, sort[0] === k ? -sort[1] : -1])}>{l}{sort[0] === k ? (sort[1] > 0 ? " ↑" : " ↓") : ""}</button></th>)}<th className="th">Interests</th><th className="th">Status</th></tr></thead>
        <tbody>{shown.map((x) => <tr key={x.u.UserID}><td className="td"><b>{x.name}</b><div className="lab text-tx2">{x.u.Email}</div></td><td className="td tabular-nums">{x.trips}</td><td className="td tabular-nums">{x.booked}</td><td className="td tabular-nums">{peso(x.spent)}</td><td className="td tabular-nums">{x.nr ? `${x.rating.toFixed(1)} ★ (${x.nr})` : "—"}</td><td className="td whitespace-nowrap">{x.last ? x.last.slice(0, 10) : "—"}</td><td className="td lab text-tx2">{x.likes.split(",").filter(Boolean).join(", ") || "—"}</td><td className="td"><span className={`badge ${x.u.AccountStatus === "Active" ? "bg-ev text-ok" : "bg-ebg text-df"}`}>{x.u.AccountStatus}</span></td></tr>)}</tbody></table>
        {!shown.length && <div className="p-5 text-tx2">No travelers match.</div>}</div>
      <div className="lab text-tx2">Roles and suspensions are changed under Users.</div>
    </>
  );
}

function Trips() {
  const { db } = useApp(), [q, setQ] = useState(""), [st, setSt] = useState("All"), [desc, setDesc] = useState(true);
  const tIds = new Set(db.user.filter((u) => u.UserRole === "Traveler").map((u) => u.UserID));
  const all = db.itinerary.filter((i) => tIds.has(i.UserID) && i.Status !== "Deleted");
  const statuses = ["All", ...countBy(all.map((i) => i.Status)).map((x) => x[0])];
  const who = (id) => { const u = db.user.find((x) => x.UserID === id); return u ? `${u.FirstName} ${u.LastName}` : "—"; };
  const rows = all.filter((i) => (st === "All" || i.Status === st) && (!q || `${i.ItineraryName} ${who(i.UserID)} ${db.destination.find((d) => d.DestinationID === i.DestinationID)?.DestinationName}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (desc ? -1 : 1) * String(a.StartDate).localeCompare(String(b.StartDate))).slice(0, 300);
  const money = (i) => { const b = db.trip_budget.find((x) => x.ItineraryID === i.ItineraryID), p = db.itinerary_item.filter((x) => x.ItineraryID === i.ItineraryID).reduce((s, x) => s + (Number(x.EstimatedCost) || 0), 0); return [Number(b?.TotalBudget) || 0, p]; };
  return (
    <>
      <div className="flex gap-2 flex-wrap"><input className="input !max-w-[320px] !h-10" placeholder="Search trip, traveler or destination" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Trip status" className="input !w-[180px] !h-10" value={st} onChange={(e) => setSt(e.target.value)}>{statuses.map((x) => <option key={x}>{x}</option>)}</select>
        <span className="lab text-tx2 self-center">{rows.length} trips</span></div>
      <div className="box !p-0 overflow-auto"><table className="w-full"><thead><tr><th className="th">Trip</th><th className="th">Traveler</th><th className="th">Destination</th><th className="th"><button className="font-semibold" onClick={() => setDesc(!desc)}>Dates {desc ? "↓" : "↑"}</button></th><th className="th">People</th><th className="th">Budget / planned</th><th className="th">Status</th></tr></thead>
        <tbody>{rows.map((i) => { const [b, p] = money(i); return <tr key={i.ItineraryID}><td className="td"><b>{i.ItineraryName}</b></td><td className="td">{who(i.UserID)}</td><td className="td">{db.destination.find((d) => d.DestinationID === i.DestinationID)?.DestinationName || "—"}</td><td className="td whitespace-nowrap tabular-nums">{i.StartDate} to {i.EndDate}</td><td className="td tabular-nums">{i.NumberOfTravelers || 1}</td><td className={`td tabular-nums ${p > b && b ? "text-df font-semibold" : ""}`}>{peso(b)} / {peso(p)}</td><td className="td"><span className="badge bg-bg2 text-tx2">{i.Status}</span></td></tr>; })}</tbody></table>
        {!rows.length && <div className="p-5 text-tx2">No trips match.</div>}</div>
    </>
  );
}

function Log() {
  const { db } = useApp(), [type, setType] = useState("All"), [q, setQ] = useState(""), [from, setFrom] = useState(""), [to, setTo] = useState("");
  const all = useMemo(() => travelerAudit(db).sort((a, b) => b.ActionDateTime.localeCompare(a.ActionDateTime)), [db]);
  const who = (id) => { const u = db.user.find((x) => x.UserID === id); return u ? `${u.FirstName} ${u.LastName}` : "—"; };
  const types = ["All", ...[...new Set(all.map((a) => a.ActionType))].sort()];
  const rows = all.filter((a) => (type === "All" || a.ActionType === type) && (!from || a.ActionDateTime.slice(0, 10) >= from) && (!to || a.ActionDateTime.slice(0, 10) <= to) && (!q || `${a.ActionDescription} ${who(a.UserID)}`.toLowerCase().includes(q.toLowerCase())));
  const top = countBy(rows.map((a) => a.ActionType)).slice(0, 8);
  return (
    <>
      <Filters {...{ from, to, setFrom, setTo }}>
        <label className="flex flex-col"><span className="lab text-tx2">Action</span><select className="input !h-10 !w-[220px]" value={type} onChange={(e) => setType(e.target.value)}>{types.map((t) => <option key={t}>{t}</option>)}</select></label>
        <input className="input !h-10 !w-[240px]" placeholder="Search description or traveler" value={q} onChange={(e) => setQ(e.target.value)} />
      </Filters>
      <ChartCard title="Most common traveler actions" sub={`${rows.length} actions match`} insight={top.length ? `${top[0][0]} makes up ${Math.round((top[0][1] / rows.length) * 100)}% of these actions.` : null} table={{ head: ["Action", "Count"], rows: top }}>
        <HBar rows={top} color="#6a4ce2" />
      </ChartCard>
      <div className="box !p-0 overflow-auto"><table className="w-full"><thead><tr>{["Time", "Traveler", "Action", "Description", "Status"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody>{rows.slice(0, 300).map((a) => <tr key={a.AuditLogID}><td className="td whitespace-nowrap tabular-nums">{a.ActionDateTime.replace("T", " ").slice(0, 16)}</td><td className="td">{who(a.UserID)}</td><td className="td"><span className="badge bg-bg2 text-tx2">{a.ActionType}</span></td><td className="td">{a.ActionDescription}</td><td className="td"><span className={`badge ${a.ActivityStatus === "Success" ? "bg-ev text-ok" : "bg-ebg text-df"}`}>{a.ActivityStatus}</span></td></tr>)}</tbody></table>
        {!rows.length && <div className="p-5 text-tx2">No traveler activity matches.</div>}</div>
    </>
  );
}
