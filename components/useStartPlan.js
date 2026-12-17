"use client";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/Providers";
import { rowToPref, travelerLimit } from "@/lib/consts";

// The three ways to plan. "path" decides which preferences the generator uses:
//   Trip    -> answers to this trip's questions (whole trip, or day by day)
//   Profile -> the default preferences saved in the profile
//   Manual  -> nothing is generated; the traveler adds every stop
// Places saved while browsing are added to the generated plan either way.
export const PLAN_PATHS = [
  ["Trip", "Answer a few questions", "We ask about this trip, like what you want to do, your pace and any diet needs, then build it."],
  ["Profile", "Use my saved preferences", "Skip the questions. We build the trip from the default preferences in your profile."],
  ["Manual", "Plan it myself", "Start with an empty itinerary and pick every stop yourself."],
];
export const PLAN_MODES = PLAN_PATHS;
export const isoIn = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
export const pathOf = (mode) => (["Trip", "Profile", "Manual"].includes(mode) ? mode : "Trip");
export default function useStartPlan() {
  const r = useRouter(), { setDraft, cur, toast, prefRow, db } = useApp();
  return (destId, mode) => {
    if (!destId) return toast("No destination is available yet.");
    setDraft({ title: "", origin: "Manila", destId, start: isoIn(14), end: isoIn(16), trav: Math.min(2, travelerLimit(db.system_rule)), budget: 15000, cur, path: pathOf(mode), tp: rowToPref(prefRow), scope: "trip", dayPrefs: {} }); r.push("/plan");
  };
}
