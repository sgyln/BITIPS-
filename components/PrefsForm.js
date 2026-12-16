"use client";
import { useState } from "react";
import { PrefAccordion } from "@/components/PrefSections";

// Default (saved) preferences. Every trip planned with "Use my saved preferences" uses these,
// and the trip questions start from them. One section opens at a time.
export default function PrefsForm({ value, onChange, destinations = [] }) {
  const [open, setOpen] = useState(null);
  return <PrefAccordion value={value} onChange={onChange} destinations={destinations} keys={["interests", "pace", "stay", "food", "transport", "setting", "needs", ...(destinations.length ? ["destination"] : [])]} open={open} setOpen={setOpen} />;
}
