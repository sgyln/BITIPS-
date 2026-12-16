"use client";
// Compact "Good to know" tags and a short review summary for a place. Keeps details light: tags only
// when the catalog actually knows them, and at most two recent comments.
import { useApp } from "@/components/Providers";
import { classifyListingPrice } from "@/lib/budget";
import { pricingOf } from "@/lib/pricing";

const SERVICE = { activity: "Activity", meal: "Restaurant", lodging: "Accommodation" };
const yes = (v) => v === true || v === "true" || v === 1;

export function placeTags(kind, item) {
  const tags = [];
  // Price tiers compare the listed price in its own unit (per person, per room, per group).
  const { price } = pricingOf(item, kind);
  const tier = classifyListingPrice(SERVICE[kind], price);
  if (price === 0) tags.push("Free");
  else if (tier) tags.push(tier.replace("-", " "));
  const flags = [["WheelchairAccessible", "Wheelchair accessible"], ["PetFriendly", "Pet friendly"], ["FamilyFriendly", "Family friendly"], ["ChildFriendly", "Good for kids"], ["HasWifi", "Wi-Fi"], ["Wifi", "Wi-Fi"], ["IsHalal", "Halal"], ["HalalVerified", "Halal"], ["IsVegan", "Vegan options"], ["IsVegetarian", "Vegetarian options"], ["HasParking", "Parking"]];
  for (const [k, label] of flags) if (yes(item[k]) && !tags.includes(label)) tags.push(label);
  if (item.Accessibility === "Boat") tags.push("Boat access only");
  return tags;
}

export function reviewsFor(db, kind, id) {
  const rows = (db?.itinerary_feedback || []).filter((f) => f.TargetType === kind && Number(f.TargetID) === Number(id) && f.Rating != null && !f.IsSafetyIssue && f.FeedbackScope !== "InaccuracyReport");
  const avg = rows.length ? rows.reduce((s, f) => s + Number(f.Rating), 0) / rows.length : null;
  const recent = rows.filter((f) => String(f.Message || "").trim()).sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt))).slice(0, 2);
  return { count: rows.length, avg, recent };
}

export default function PlaceExtras({ kind, item, id }) {
  const { db } = useApp();
  const tags = placeTags(kind, item);
  const r = reviewsFor(db, kind, id);
  const known = tags.filter((t) => !["Free", "Budget Friendly", "Mid Range", "High End"].includes(t));
  return (
    <div className="mt-3 flex flex-col gap-3">
      <div>
        <div className="lab text-tx2 mb-1">Good to know</div>
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => <span key={t} className="badge bg-bg2 text-tx">{t}</span>)}
          {!known.length && <span className="lab text-tx2">Accessibility, pet and amenity details not specified yet.</span>}
        </div>
      </div>
      <div>
        <div className="lab text-tx2 mb-1">What travelers say</div>
        {r.count ? (
          <>
            <div className="text-sm"><b>★ {r.avg.toFixed(1)}</b> <span className="text-tx2">from {r.count} {r.count === 1 ? "review" : "reviews"}</span></div>
            {r.recent.map((f) => <p key={f.FeedbackID} className="text-sm text-tx2 mt-1 line-clamp-2 break-words">“{String(f.Message).trim()}”</p>)}
          </>
        ) : <div className="text-sm text-tx2">No reviews yet.</div>}
      </div>
    </div>
  );
}
