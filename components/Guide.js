"use client";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui";

// The whole journey in four steps. Shown once on Home, and always available from the "Help" button.
export const GUIDE_STEPS = [
  ["Choose how to plan", "Let BITIPS plan it for you, browse first, or build it yourself."],
  ["Answer a few questions", "Where, when, who's going and your budget. One question at a time."],
  ["Review your itinerary", "Swap or remove anything you don't like. The budget updates as you go."],
  ["Use it on your trip", "Open “On the trip” each day and tick things off as you go."],
];

// Remembers dismissal per browser, so a tip shows until the person closes it.
export function useDismissed(id) {
  const [hidden, setHidden] = useState(true);
  useEffect(() => { try { setHidden(localStorage.getItem(`bitips.tip.${id}`) === "1"); } catch { setHidden(false); } }, [id]);
  const dismiss = () => { setHidden(true); try { localStorage.setItem(`bitips.tip.${id}`, "1"); } catch {} };
  return [hidden, dismiss];
}

export function GuideSteps({ active }) {
  return (
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {GUIDE_STEPS.map(([t, d], i) => (
        <li key={t} className={`rounded-2xl p-4 border ${active === i ? "border-tx bg-card" : "border-bd bg-card/70"}`}>
          <span className="w-7 h-7 rounded-full bg-hi text-tx font-semibold grid place-items-center text-xs">{i + 1}</span>
          <b className="block mt-2">{t}</b>
          <span className="block text-tx2 text-sm mt-0.5">{d}</span>
        </li>
      ))}
    </ol>
  );
}

// First-visit walkthrough card for Home.
export function WelcomeGuide({ onStart }) {
  const [hidden, dismiss] = useDismissed("welcome");
  if (hidden) return null;
  return (
    <section className="box !bg-bg2 !border-transparent fx-frame-enter">
      <div className="flex justify-between items-start gap-3 mb-3">
        <div><h2 className="text-lg font-semibold">New here? Here's how it works</h2><p className="text-tx2 text-sm">Planning a trip takes about a minute.</p></div>
        <button type="button" onClick={dismiss} className="text-tx2 hover:text-tx text-sm whitespace-nowrap">Hide guide ✕</button>
      </div>
      <GuideSteps />
      {onStart && <button type="button" className="btn-p mt-4" onClick={onStart}>Start planning →</button>}
    </section>
  );
}

// A single short hint at the top of a screen. One sentence, dismissible.
export function Tip({ id, children }) {
  const [hidden, dismiss] = useDismissed(id);
  if (hidden) return null;
  return (
    <div className="flex items-start gap-2.5 rounded-xl bg-af/60 text-tx px-3.5 py-2.5 text-sm fx-frame-enter" role="note">
      <span aria-hidden className="font-semibold text-br">i</span>
      <span className="flex-1">{children}</span>
      <button type="button" aria-label="Dismiss tip" onClick={dismiss} className="text-tx2 hover:text-tx">✕</button>
    </div>
  );
}

export function HelpModal({ onClose }) {
  return (
    <Modal onClose={onClose} wide>
      <h2 className="text-[22px] font-semibold">How BITIPS works</h2>
      <p className="text-tx2 mb-4">Four steps from idea to trip.</p>
      <GuideSteps />
      <div className="note mt-4">Prices are estimates from our catalog. Check availability before you go.</div>
    </Modal>
  );
}
