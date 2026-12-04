"use client";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/Providers";

export const isoIn = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
export default function useStartPlan() {
  const r = useRouter(), { setDraft, cur, toast } = useApp();
  return (destId) => {
    if (!destId) return toast("No destination is available yet.");
    setDraft({ title: "", origin: "Manila", destId, start: isoIn(14), end: isoIn(16), trav: 2, budget: 15000, cur }); r.push("/plan");
  };
}
