"use client";
import { useMemo, useState } from "react";
import AdminShell from "@/components/AdminShell";
import { useApp } from "@/components/Providers";
import { ChartCard, HBar, Kpi } from "@/components/Charts";
import { audit } from "@/lib/db";
import { avg, countBy } from "@/lib/analytics";

const KIND = { destination: ["destination", "DestinationID", "DestinationName", "Place"], activity: ["activity", "ActivityID", "ActivityName", "Activity"], lodging: ["accommodation", "AccommodationID", "AccommodationName", "Stay"], meal: ["meal_option", "MealID", "MealName", "Food"], transport: ["transport_option", "TransportID", "TransportType", "Transport"] };

// What travelers see on listings: every rating and review, with hide and publish.
// Administrators can't edit what someone wrote; the database only lets them change Status.
export default function ReviewsPage() {
  const { db, user, commit, toast } = useApp();
  const [kind, setKind] = useState("All"), [stars, setStars] = useState("All"), [st, setSt] = useState("All"), [q, setQ] = useState(""), [sort, setSort] = useState("new");
  const nameOf = (r) => { const k = KIND[r.TargetType]; const row = k && (db[k[0]] || []).find((x) => x[k[1]] === Number(r.TargetID)); return row ? row[k[2]] : `${r.TargetType} #${r.TargetID}`; };
  const all = db.listing_review || [];
  const rows = useMemo(() => all.filter((r) => (kind === "All" || r.TargetType === kind) && (stars === "All" || r.Rating === Number(stars)) && (st === "All" || r.Status === st) && (!q || `${nameOf(r)} ${r.ReviewerName} ${r.ReviewText || ""}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (sort === "low" ? a.Rating - b.Rating : 0) || String(b.CreatedAt).localeCompare(String(a.CreatedAt))), [all, kind, stars, st, q, sort, db]); // eslint-disable-line react-hooks/exhaustive-deps
  const pub = all.filter((r) => r.Status === "Published");
  const dist = [5, 4, 3, 2, 1].map((n) => [`${n} ★`, rows.filter((r) => r.Rating === n).length]);
  // Listings with at least three reviews, lowest average first: the ones worth a look.
  const byListing = Object.values(rows.reduce((m, r) => { const k = `${r.TargetType}:${r.TargetID}`; (m[k] ||= { name: nameOf(r), kind: KIND[r.TargetType]?.[3], v: [] }).v.push(r.Rating); return m; }, {})).filter((x) => x.v.length >= 3).map((x) => ({ ...x, avg: avg(x.v) })).sort((a, b) => a.avg - b.avg);
  const low = rows.filter((r) => r.Rating <= 2).length;
  const setStatus = (r, Status) => {
    const e = commit((d) => { const x = d.listing_review.find((y) => y.ReviewID === r.ReviewID); if (x) x.Status = Status; audit(d, user.UserID, Status === "Hidden" ? "REVIEW_HIDDEN" : "REVIEW_PUBLISHED", `${Status === "Hidden" ? "Hid" : "Published"} a ${r.Rating}★ review of ${nameOf(r)}`); });
    toast(e || (Status === "Hidden" ? "Review hidden from travelers" : "Review published"));
  };
  return (
    <AdminShell active="Reviews">
      <div className="max-w-[1200px] flex flex-col gap-4">
        <div><h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Ratings &amp; reviews</h1><div className="text-tx2">Everything travelers see on places, activities, food, stays and transport. Hide a review that breaks the rules; you can publish it again later.</div></div>
        <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
          <Kpi label="Published reviews" value={pub.length} sub={`${all.length - pub.length} hidden`} />
          <Kpi label="Average rating" value={`${avg(pub.map((r) => r.Rating)).toFixed(2)} ★`} />
          <Kpi label="With written text" value={`${Math.round((all.filter((r) => r.ReviewText).length / Math.max(1, all.length)) * 100)}%`} />
          <Kpi label="Low ratings (1–2 ★)" value={low} sub="in the current filter" />
        </div>
        <div className="box !py-3 flex gap-2 flex-wrap items-end">
          <select aria-label="Listing type" className="input !h-10 !w-[170px]" value={kind} onChange={(e) => setKind(e.target.value)}><option value="All">All listings</option>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v[3]}</option>)}</select>
          <select aria-label="Stars" className="input !h-10 !w-[130px]" value={stars} onChange={(e) => setStars(e.target.value)}><option value="All">Any rating</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}</select>
          <select aria-label="Status" className="input !h-10 !w-[140px]" value={st} onChange={(e) => setSt(e.target.value)}>{["All", "Published", "Hidden"].map((x) => <option key={x}>{x}</option>)}</select>
          <select aria-label="Sort" className="input !h-10 !w-[160px]" value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Newest first</option><option value="low">Lowest rating first</option></select>
          <input className="input !h-10 !w-[260px]" placeholder="Search listing, name or text" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="grid lg:grid-cols-2 gap-4">
          <ChartCard title="Rating spread" sub={`${rows.length} reviews match`} insight={rows.length ? `${Math.round((dist[0][1] / rows.length) * 100)}% are 5 stars and ${Math.round((low / rows.length) * 100)}% are 1 or 2 stars.` : null} table={{ head: ["Rating", "Reviews"], rows: dist }}>
            <HBar rows={dist} color="#f2a600" onPick={(l) => setStars(l ? l[0] : "All")} picked={stars === "All" ? null : `${stars} ★`} />
          </ChartCard>
          <ChartCard title="Lowest-rated listings" sub="Listings with 3 or more reviews" insight={byListing.length ? `${byListing[0].name} has the lowest average (${byListing[0].avg.toFixed(1)} ★ from ${byListing[0].v.length}). ${byListing[byListing.length - 1].name} has the highest (${byListing[byListing.length - 1].avg.toFixed(1)} ★).` : null}
            table={{ head: ["Listing", "Type", "Average", "Reviews"], rows: byListing.map((x) => [x.name, x.kind, x.avg.toFixed(2), x.v.length]) }}>
            <HBar rows={byListing.slice(0, 6).map((x) => [`${x.name} (${x.kind})`, Number(x.avg.toFixed(2))])} fmt={(v) => `${v} ★`} color="#ec4647" />
          </ChartCard>
        </div>
        <div className="box !p-0 overflow-auto"><table className="w-full"><thead><tr>{["Listing", "Rating", "Review", "By", "Date", "Status", ""].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody>{rows.slice(0, 300).map((r) => <tr key={r.ReviewID}><td className="td"><b>{nameOf(r)}</b><div className="lab text-tx2">{KIND[r.TargetType]?.[3]}</div></td><td className="td whitespace-nowrap">{"★".repeat(r.Rating)}<span className="text-bd">{"★".repeat(5 - r.Rating)}</span></td><td className="td max-w-[420px]">{r.ReviewText || <span className="text-tx2">Rating only</span>}</td><td className="td whitespace-nowrap">{r.ReviewerName}</td><td className="td whitespace-nowrap tabular-nums">{String(r.CreatedAt).slice(0, 10)}</td><td className="td"><span className={`badge ${r.Status === "Published" ? "bg-ev text-ok" : "bg-bg2 text-tx2"}`}>{r.Status}</span></td>
            <td className="td text-right">{r.Status === "Published" ? <button className="btn-sm" onClick={() => setStatus(r, "Hidden")}>Hide</button> : <button className="btn-sm" onClick={() => setStatus(r, "Published")}>Publish</button>}</td></tr>)}</tbody></table>
          {!rows.length && <div className="p-5 text-tx2">No reviews match.</div>}</div>
        <div className="lab text-tx2">Showing up to 300 matching reviews. {countBy(all.map((r) => r.TargetType)).map(([k, n]) => `${KIND[k]?.[3] || k}: ${n}`).join(" · ")}</div>
      </div>
    </AdminShell>
  );
}
