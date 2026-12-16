"use client";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/Providers";

export const PLAN_MODES = [
  ["Automatic", "Plan my trip for me", "Quickest. Tell us dates, budget and who's going, and we build the whole itinerary."],
  ["ExploreAndGenerate", "Explore, then generate", "Browse and queue the places you like. We fit them into a full plan."],
  ["Manual", "Plan everything myself", "Start from an empty itinerary and pick every stop yourself."],
];
export const isoIn = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
export default function useStartPlan() {
  const r = useRouter(), { setDraft, cur, toast } = useApp();
  // mode: "Automatic" (plan it for me), "ExploreAndGenerate" (my picks + generator) or "Manual" (build it myself)
  return (destId, mode) => {
    if (!destId) return toast("No destination is available yet.");
    setDraft({ title: "", origin: "Manila", destId, start: isoIn(14), end: isoIn(16), trav: 2, budget: 15000, cur, planningMode: mode || "Automatic" }); r.push("/plan");
  };
}
