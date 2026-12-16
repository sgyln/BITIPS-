"use client";
// Details for any listing (destination, activity, food, stay, transport), in three small tabs so a
// detail window never shows everything at once:
//   Contact  - phone, website and address, or a plain "not listed yet"
//   Features - every tag the listing has, grouped, with unconfirmed ones marked
//   Reviews  - real in-app reviews only: average, how many people rated it, and what they wrote
import { useState } from "react";
import { useApp } from "@/components/Providers";
import ExtLink from "@/components/ExtLink";
import { ATTRIBUTE_GROUPS, PK_OF, attributesOf, canReview, dietOf, myReview, reviewStats } from "@/lib/attributes";
import { insert, now } from "@/lib/db";

const telOf = (n) => String(n || "").replace(/[^0-9+]/g, "");
const stars = (n) => "★★★★★".slice(0, Math.round(n)) + "☆☆☆☆☆".slice(0, 5 - Math.round(n));

export function ContactRows({ item, place }) {
  const phone = item?.ContactNumber, site = item?.LinkURL, addr = item?.Address || [place?.City, place?.Region].filter(Boolean).join(", ");
  return (
    <dl className="text-sm">
      <div className="row"><dt className="text-tx2">Phone</dt><dd className="text-right">{phone ? <a className="text-br underline" href={`tel:${telOf(phone)}`}>{phone}</a> : <span className="text-tx2">Not listed yet</span>}</dd></div>
      <div className="row"><dt className="text-tx2">Website</dt><dd className="text-right">{/^https:\/\//.test(site || "") ? <ExtLink url={site}>Open page</ExtLink> : <span className="text-tx2">Not listed yet</span>}</dd></div>
      <div className="row"><dt className="text-tx2">Address</dt><dd className="text-right">{addr || <span className="text-tx2">Not listed yet</span>}</dd></div>
    </dl>
  );
}

export function Features({ kind, item }) {
  const { db } = useApp();
  const attrs = attributesOf(db, kind, item);
  const groups = ATTRIBUTE_GROUPS.map((g) => [g, attrs.filter((a) => a.group === g)]).filter(([, l]) => l.length);
  const diet = kind === "meal" ? dietOf(item) : null;
  return (
    <div className="flex flex-col gap-3">
      {groups.map(([g, l]) => (
        <div key={g}>
          <div className="lab text-tx2 mb-1">{g}</div>
          <div className="flex flex-wrap gap-1.5">{l.map((a) => <span key={a.code} className={`badge ${a.status === "unverified" ? "bg-bg2 text-tx2 border border-dashed border-bd" : "bg-bg2 text-tx"}`} title={a.status === "unverified" ? "From our dataset, not confirmed yet" : undefined}>{a.label}{a.status === "unverified" ? " · unconfirmed" : ""}</span>)}</div>
        </div>
      ))}
      {diet && (
        <div>
          <div className="lab text-tx2 mb-1">Dietary options</div>
          <dl className="text-sm">{[["Vegan", diet.vegan], ["Vegetarian", diet.vegetarian], ["Halal", diet.halal], ["Seafood", diet.seafood]].map(([k, v]) => <div key={k} className="row"><dt className="text-tx2">{k}</dt><dd className={v === true ? "text-ok font-medium" : v === false ? "" : "text-tx2"}>{v === true ? "Yes" : v === false ? "No" : "Not specified"}</dd></div>)}</dl>
        </div>
      )}
      {!groups.length && !diet && <p className="text-sm text-tx2">No features listed yet.</p>}
      {attrs.some((a) => a.status === "unverified") && <p className="lab text-tx2">Unconfirmed tags come from our dataset and haven't been checked yet. Call ahead if you rely on one.</p>}
    </div>
  );
}

export function Reviews({ kind, id, name }) {
  const { db, user, commit, toast } = useApp();
  const s = reviewStats(db, kind, id), mine = myReview(db, user?.UserID, kind, id), allowed = user && canReview(db, user.UserID, kind, id);
  const [edit, setEdit] = useState(false), [rating, setRating] = useState(mine?.Rating || 0), [text, setText] = useState(mine?.ReviewText || "");
  const save = () => {
    if (!rating) return toast("Pick a star rating");
    const who = `${user.PreferredName || user.FirstName || "Traveler"}${user.LastName ? ` ${user.LastName[0]}.` : ""}`;
    commit((d) => {
      const cur = d.listing_review.find((r) => r.UserID === user.UserID && r.TargetType === kind && Number(r.TargetID) === Number(id));
      if (cur) Object.assign(cur, { Rating: rating, ReviewText: text.trim() || null, UpdatedAt: now() });
      else insert(d, "listing_review", { UserID: user.UserID, TargetType: kind, TargetID: Number(id), Rating: rating, ReviewText: text.trim() || null, ReviewerName: who, Status: "Published", IsSynthetic: false, CreatedAt: now() });
    });
    setEdit(false); toast(mine ? "Review updated" : "Thanks, your review is posted");
  };
  return (
    <div className="flex flex-col gap-3">
      {s.count ? (
        <div className="flex gap-4 items-center">
          <div className="text-center"><div className="text-3xl font-semibold">{s.avg.toFixed(1)}</div><div className="text-hi text-sm" aria-hidden="true">{stars(s.avg)}</div><div className="lab text-tx2">{s.count} {s.count === 1 ? "person" : "people"} rated</div></div>
          <div className="flex-1 flex flex-col gap-0.5">{s.dist.map(([n, c]) => <div key={n} className="flex items-center gap-2 lab text-tx2"><span className="w-3">{n}</span><span className="flex-1 h-1.5 rounded-full bg-bg2 overflow-hidden"><i className="block h-full bg-hi" style={{ width: `${(c / s.count) * 100}%` }} /></span><span className="w-5 text-right">{c}</span></div>)}</div>
        </div>
      ) : <p className="text-sm text-tx2">No reviews yet.</p>}

      {!edit && allowed && <button type="button" className="btn-sm self-start" onClick={() => setEdit(true)}>{mine ? "Edit your review" : `Review ${name || "this place"}`}</button>}
      {!allowed && user && <p className="lab text-tx2">You can review this after a trip day that includes it.</p>}
      {edit && (
        <div className="rounded-2xl border border-bd p-3">
          <div className="flex gap-1" role="radiogroup" aria-label="Your rating">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)} className={`text-3xl leading-none ${n <= rating ? "text-hi" : "text-bd"}`}>★</button>)}</div>
          <textarea className="input mt-2 !h-20 py-2" maxLength={2000} aria-label="Your review" value={text} onChange={(e) => setText(e.target.value)} placeholder="What should other travelers know? (optional)" />
          <p className="lab text-tx2">Other travelers see your first name and last initial.</p>
          <div className="flex gap-2 justify-end mt-2"><button type="button" className="btn-sm" onClick={() => setEdit(false)}>Cancel</button><button type="button" className="btn-sm !bg-tx !text-white !border-tx" onClick={save}>{mine ? "Save" : "Post review"}</button></div>
        </div>
      )}

      {s.reviews.map((r) => (
        <div key={r.ReviewID} className="border-t border-bd pt-2">
          <div className="flex justify-between gap-2 text-sm"><b>{r.ReviewerName || "Traveler"}</b><span className="text-tx2">{String(r.CreatedAt).slice(0, 10)}</span></div>
          <div className="text-hi text-sm" aria-label={`${r.Rating} out of 5`}>{stars(r.Rating)}</div>
          {r.ReviewText && <p className="text-sm text-tx2 mt-0.5 break-words">{r.ReviewText}</p>}
        </div>
      ))}
    </div>
  );
}

export const ratingLine = (db, kind, id) => { const s = reviewStats(db, kind, id); return s.count ? `★ ${s.avg.toFixed(1)} (${s.count})` : "No reviews yet"; };

export default function PlaceExtras({ kind, item, id, place }) {
  const { db } = useApp();
  const [tab, setTab] = useState("Features");
  const rid = id ?? item?.[PK_OF[kind]], s = reviewStats(db, kind, rid);
  const name = item?.ActivityName || item?.MealName || item?.AccommodationName || item?.DestinationName || item?.TransportName;
  return (
    <div className="mt-3">
      <div role="tablist" className="flex gap-1 border-b border-bd">
        {[["Features", "Features"], ["Contact", "Contact"], ["Reviews", s.count ? `Reviews (${s.count})` : "Reviews"]].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-3 h-9 text-sm font-medium -mb-px border-b-2 ${tab === k ? "border-tx text-tx" : "border-transparent text-tx2"}`}>{l}</button>)}
      </div>
      <div className="pt-3">
        {tab === "Features" && <Features kind={kind} item={item} />}
        {tab === "Contact" && <ContactRows item={item} place={place} />}
        {tab === "Reviews" && <Reviews kind={kind} id={rid} name={name} />}
      </div>
    </div>
  );
}
