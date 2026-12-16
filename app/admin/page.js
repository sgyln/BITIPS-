"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import AdminShell from "@/components/AdminShell";
import { Field } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { audit } from "@/lib/db";
import { computeBudget, daysBetween, place } from "@/lib/engine";
import { ChartCard, Donut, HBar, Kpi, Line, foldOther, pct } from "@/components/Charts";
import { countBy as count, insights, travelerAnalytics } from "@/lib/analytics";

export default function AdminDashboard() {
  const { db, user, commit, toast } = useApp();
  const [from, setFrom] = useState(""), [to, setTo] = useState(""), [gen, setGen] = useState(null);
  // 8.1 report request -> 8.2 aggregate D1, D3, D4, D6, D7 -> 8.3 analytics report
  const R = useMemo(() => {
    const ok = (s) => (!from || s.slice(0, 10) >= from) && (!to || s.slice(0, 10) <= to);
    const its = db.itinerary.filter((i) => i.Status !== "Deleted" && ok(i.CreatedAt) && db.trip_budget.some((b) => b.ItineraryID === i.ItineraryID)), travelers = db.user.filter((u) => u.UserRole === "Traveler");
    const spend = {}, peak = {};
    its.forEach((i) => { const m = i.CreatedAt.slice(0, 7), c = computeBudget(db, i.ItineraryID); (spend[m] ||= { n: 0, budget: 0, planned: 0 }); spend[m].n++; spend[m].budget += c.budget.TotalBudget; spend[m].planned += c.sum; daysBetween(i.StartDate, i.EndDate).forEach((d) => (peak[d] = (peak[d] || 0) + 1)); });
    const prefs = db.user_preference.filter((p) => travelers.some((u) => u.UserID === p.UserID));
    const live = (t) => (db[t] || []).filter((x) => x.AvailabilityStatus !== "Archived");
    const coverage = count([...live("activity"), ...live("accommodation"), ...live("meal_option")].map((x) => place(db, x.DestinationID)?.Region || "Other"));
    return {
      its, travelers, audits: db.audit_log.filter((a) => ok(a.ActionDateTime)).length, coverage,
      popularity: count(its.map((i) => place(db, i.DestinationID)?.DestinationName)), acts: count(prefs.flatMap((p) => (p.PreferredActivityType || "").split(",").filter(Boolean))), accs: count(prefs.map((p) => p.PreferredAccommodationType).filter(Boolean)), meals: count(prefs.map((p) => p.PreferredMealPreference).filter(Boolean)),
      spend: Object.entries(spend).sort().map(([m, x]) => [m, x.n, Math.round(x.budget / x.n), Math.round(x.planned / x.n)]), peak: Object.entries(peak).sort((a, b) => b[1] - a[1]).slice(0, 8),
    };
  }, [db, from, to]);
  const A = useMemo(() => travelerAnalytics(db, { from, to }), [db, from, to]), I = insights(A, (n) => "₱" + Math.round(n).toLocaleString("en-US"));
  const openFb = (db.itinerary_feedback || []).filter((f) => !(db.feedback_action || []).some((a) => a.FeedbackID === f.FeedbackID && a.ActionType === "AdminReviewed"));
  const pendingV = (db.listing_verification_request || []).filter((v) => v.Status === "Pending").length;
  const revenue = (db.booking || []).filter((b) => b.BookingStatus !== "Cancelled" && (!from || String(b.BookingDate).slice(0, 10) >= from) && (!to || String(b.BookingDate).slice(0, 10) <= to)).reduce((s, b) => s + Number(b.TotalAmount || 0), 0);
  const peso = (n) => "₱" + Math.round(n).toLocaleString("en-US");
  const generate = () => { setGen(new Date().toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })); commit((d) => audit(d, user.UserID, "REPORT_GENERATED", `Analytics ${from || "start"} to ${to || "now"}`)); toast("Analytics report generated"); };
  const csv = () => {
    const rows = [["Section", "Item", "Value"], ...R.popularity.map(([a, b]) => ["Destination popularity", a, b]), ...R.acts.map(([a, b]) => ["Preferred activity type", a, b]), ...R.accs.map(([a, b]) => ["Accommodation preference", a, b]), ...R.meals.map(([a, b]) => ["Meal preference", a, b]), ...R.spend.map(([m, n, b, p]) => ["Spending " + m, `${n} trips: avg budget / avg planned`, `${b} / ${p}`])];
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([["\ufeff" + rows.map((r) => r.map((c) => { let v = String(c ?? ""); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; }).join(",")).join("\r\n")].join("")], { type: "text/csv" })); a.download = "bitips-analytics.csv"; a.click();
    commit((d) => audit(d, user.UserID, "REPORT_EXPORTED", "Analytics CSV")); toast("CSV download started");
  };
  return (
    <AdminShell active="Dashboard">
      <div className="max-w-[1100px] flex flex-col gap-4">
        <div className="flex justify-between items-end flex-wrap gap-3"><div><h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Dashboard &amp; Analytics</h1><div className="text-tx2">Aggregated from users, itineraries, budgets and the audit log.</div></div>
          <div className="flex gap-2 items-end flex-wrap"><Field label="From"><input type="date" className="input !h-10" value={from} onChange={(e) => setFrom(e.target.value)} /></Field><Field label="To"><input type="date" className="input !h-10" value={to} onChange={(e) => setTo(e.target.value)} /></Field><button className="btn" onClick={generate}>Generate report</button><button className="btn-p !h-10" onClick={csv}>Export CSV</button></div></div>
        {gen && <div className="note">Report generated {gen}. Figures below reflect the selected range.</div>}
        <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
          <Kpi label="Active travelers" value={A.kpi.travelers} sub={`${A.kpi.newTravelers} new`} delta={A.kpi.newGrowth} />
          <Kpi label="Trips planned" value={A.kpi.trips} delta={A.kpi.tripGrowth} />
          <Kpi label="Booked value" value={peso(revenue)} sub={`${pct(A.kpi.bookingRate)} of trips booked`} />
          <Kpi label="Average rating" value={A.kpi.ratings ? `${A.kpi.avgRating.toFixed(1)} ★` : "—"} sub={`${A.kpi.ratings} ratings`} />
          <Kpi label="Audit events" value={R.audits} />
        </div>
        {(openFb.length > 0 || pendingV > 0) && <Link href="/admin/feedback" className="note !my-0 flex justify-between items-center gap-3 hover:bg-bd/40"><span><b>{openFb.filter((f) => f.IsSafetyIssue).length ? `${openFb.filter((f) => f.IsSafetyIssue).length} safety report${openFb.filter((f) => f.IsSafetyIssue).length > 1 ? "s" : ""} and ` : ""}{openFb.length} open feedback item{openFb.length === 1 ? "" : "s"}</b>{pendingV ? `, ${pendingV} listing${pendingV > 1 ? "s" : ""} to verify` : ""}</span><span aria-hidden="true">→</span></Link>}
        <ChartCard title="New trips over time" sub={`Traveler trips created, ${A.R.start} to ${A.R.end}`} insight={I.trend} table={{ head: ["Period", "Trips"], rows: A.trend }}>
          <Line points={A.trend} fmt={(x) => Math.round(x)} xfmt={(k) => k.slice(5)} />
        </ChartCard>
        <div className="grid lg:grid-cols-2 gap-4">
          <ChartCard title="Destination popularity" insight={I.destinations} table={{ head: ["Destination", "Trips"], rows: R.popularity }}><HBar rows={R.popularity.slice(0, 8)} /></ChartCard>
          <ChartCard title="Catalog coverage by region" sub="Activities, food and stays listed in each region" insight={R.coverage.length ? `${R.coverage[0][0]} has the most listings (${R.coverage[0][1]}); ${R.coverage[R.coverage.length - 1][0]} has the fewest (${R.coverage[R.coverage.length - 1][1]}), so trips there have fewer choices.` : null} table={{ head: ["Region", "Listings"], rows: R.coverage }}><HBar rows={R.coverage} color="#00b894" /></ChartCard>
          <ChartCard title="Preferred activity types" insight={I.prefs} table={{ head: ["Type", "Travelers"], rows: R.acts }}><HBar rows={R.acts.slice(0, 8)} color="#f47230" /></ChartCard>
          <ChartCard title="Meal preferences" table={{ head: ["Preference", "Travelers"], rows: R.meals }} insight={R.meals.length ? `${R.meals[0][0]} is the most common meal preference.` : null}><Donut rows={foldOther(R.meals, 5)} /></ChartCard>
          <ChartCard title="Accommodation preferences" table={{ head: ["Preference", "Travelers"], rows: R.accs }}><Donut rows={foldOther(R.accs, 5)} /></ChartCard>
          <ChartCard title="Peak travel dates" sub="Days with the most trips under way" table={{ head: ["Date", "Trips"], rows: R.peak }} insight={R.peak.length ? `${R.peak[0][0]} is the busiest day with ${R.peak[0][1]} trips under way.` : null}><HBar rows={R.peak} color="#6a4ce2" /></ChartCard>
        </div>
        <ChartCard title="Visitor spending trends" sub="Average budget and planned spend per trip, by month created"
          insight={R.spend.length ? (() => { const over = R.spend.filter(([, , b, p]) => p > b); return over.length ? `In ${over.length} of ${R.spend.length} months the average plan cost more than the average budget.` : "In every month the average plan stayed inside the average budget."; })() : null}>
          <table className="w-full"><thead><tr><th className="th">Month created</th><th className="th">Trips</th><th className="th">Avg budget</th><th className="th">Avg planned spend</th><th className="th">Difference</th></tr></thead><tbody>{R.spend.map(([m, n, b, p]) => <tr key={m}><td className="td">{m}</td><td className="td">{n}</td><td className="td tabular-nums">{peso(b)}</td><td className="td tabular-nums">{peso(p)}</td><td className={`td tabular-nums ${p > b ? "text-df font-semibold" : "text-ok"}`}>{p > b ? "+" : "−"}{peso(Math.abs(p - b))}</td></tr>)}</tbody></table>{!R.spend.length && <div className="text-tx2 mt-2">No itineraries in this range.</div>}
        </ChartCard>
        <div className="lab text-tx2">Deeper traveler figures, with filters, are under <Link className="underline" href="/admin/travelers">Traveler analytics</Link>.</div>
      </div>
    </AdminShell>
  );
}
