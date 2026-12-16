"use client";
import { useState } from "react";
import { Logo } from "@/components/ui";
import { useApp } from "@/components/Providers";
import {
  ACC_RANGE,
  ACC_TYPES,
  ATMOSPHERES,
  CUISINES,
  DIETARY_OPTIONS,
  ENVIRONMENTS,
  INTENSITIES,
  INTS,
  LEVELS,
  PACE,
  STYLES,
  TRANSPORTS,
  rowToPref,
} from "@/lib/consts";
import { mainDestinations } from "@/lib/engine";

const FRAMES = [
  { title: "What's your travel pace?", sub: "Choose how packed you want your daily schedule to be." },
  { title: "What do you love doing?", sub: "Pick at least one interest to weight your itinerary." },
  { title: "Where do you like to stay?", sub: "Select your preferred accommodation and budget tier." },
  { title: "Food & dietary preferences", sub: "Tell us your favorite cuisine and any dietary needs." },
  { title: "How do you like to travel?", sub: "Pick your transport, style, and preferred vibe." },
  { title: "Any special requirements?", sub: "Optional accessibility, group needs, or a favorite destination." },
];

const Chips = ({ list, isOn, onPick }) => (
  <div className="flex gap-2.5 flex-wrap mt-2.5">
    {list.map((item) => (
      <button
        type="button"
        key={item}
        onClick={() => onPick(item)}
        className={`chip ${isOn(item) ? "chip-on" : ""}`}
      >
        {isOn(item) ? "✓ " : ""}
        {item}
      </button>
    ))}
  </div>
);

export default function OnboardingPage() {
  const { db, savePrefs, toast } = useApp();
  const [p, setP] = useState(rowToPref(null));
  const [step, setStep] = useState(0);

  const destinations = db ? mainDestinations(db).map((d) => d.DestinationName) : [];
  const set = (k, v) => setP({ ...p, [k]: v });
  const toggleInterest = (i) =>
    set("interests", p.interests.includes(i) ? p.interests.filter((x) => x !== i) : [...p.interests, i]);
  const toggleDiet = (i) => {
    const cur = p.dietary || [];
    set("dietary", cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]);
  };

  const next = () => {
    if (step === 1 && !p.interests.length) {
      toast("Pick at least one interest to continue");
      return;
    }
    setStep((s) => Math.min(FRAMES.length - 1, s + 1));
  };

  const finish = () => {
    if (!p.interests.length) {
      setStep(1);
      toast("Pick at least one interest");
      return;
    }
    savePrefs(p);
    toast("Preferences saved! Welcome to BITIPS.");
  };

  const pct = Math.round(((step + 1) / FRAMES.length) * 100);

  return (
    <div className="min-h-screen bg-bg grid place-items-center p-4 sm:p-6">
      <div className="w-full max-w-[640px] bg-card border border-bd rounded-3xl p-6 sm:p-10 shadow-sm">
        {/* Header + Progress */}
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5">
            <Logo size={36} />
            <span className="font-semibold text-sm text-tx2">Personalize your profile</span>
          </div>
          <span className="lab text-tx2">
            Step {step + 1} of {FRAMES.length}
          </span>
        </div>

        <div className="h-1.5 w-full bg-bg2 rounded-full overflow-hidden mb-7">
          <div
            className="h-full fx-progress rounded-full transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div key={step} className="fx-frame-enter">
        <h1 className="text-[26px] leading-8 font-semibold tracking-[-.5px]">
          {FRAMES[step].title}
        </h1>
        <p className="text-tx2 mt-1 mb-6">{FRAMES[step].sub}</p>

        {/* Frame 0: Pace & Intensity */}
        {step === 0 && (
          <div className="flex flex-col gap-6">
            <div>
              <div className="font-medium">Travel Pace</div>
              <div className="grid grid-cols-3 bg-bg2 rounded-full p-1 mt-2.5">
                {PACE.map((item) => (
                  <button
                    type="button"
                    key={item}
                    onClick={() => set("pace", item)}
                    className={`h-11 rounded-full transition-colors ${
                      p.pace === item ? "bg-tx text-white font-semibold" : "text-tx2 hover:text-tx"
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="font-medium">Activity Intensity</div>
              <Chips list={INTENSITIES} isOn={(i) => p.intensity === i} onPick={(i) => set("intensity", i)} />
            </div>
          </div>
        )}

        {/* Frame 1: Interests */}
        {step === 1 && (
          <div>
            <div className="font-medium">Select all that interest you</div>
            <Chips list={INTS} isOn={(i) => p.interests.includes(i)} onPick={toggleInterest} />
          </div>
        )}

        {/* Frame 2: Accommodation & Budget Level */}
        {step === 2 && (
          <div className="flex flex-col gap-6">
            <div>
              <div className="font-medium">Preferred Accommodation</div>
              <div className="grid sm:grid-cols-3 gap-3 mt-2.5">
                {ACC_TYPES.map((k) => (
                  <button
                    type="button"
                    key={k}
                    onClick={() => set("acc", k)}
                    className={`relative text-left rounded-2xl p-4 border transition-colors ${
                      p.acc === k ? "bg-bg2 border-tx" : "bg-white border-bd hover:border-tx/40"
                    }`}
                  >
                    <i
                      className={`absolute right-3.5 top-3.5 w-3.5 h-3.5 rounded-full border ${
                        p.acc === k ? "bg-hi border-hi" : "bg-white border-bd"
                      }`}
                    />
                    <div className="font-semibold">{k}</div>
                    <div className="lab text-tx2 mt-0.5">{ACC_RANGE[k]}</div>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="font-medium">Budget Level</div>
              <Chips list={LEVELS} isOn={(i) => p.level === i} onPick={(i) => set("level", i)} />
            </div>
          </div>
        )}

        {/* Frame 3: Food & Dietary */}
        {step === 3 && (
          <div className="flex flex-col gap-6">
            <div>
              <div className="font-medium">Meal / Cuisine Preference</div>
              <Chips list={CUISINES} isOn={(i) => p.meal === i} onPick={(i) => set("meal", i)} />
            </div>
            <div>
              <div className="font-medium">Dietary Preferences (optional)</div>
              <Chips list={DIETARY_OPTIONS} isOn={(i) => (p.dietary || []).includes(i)} onPick={toggleDiet} />
            </div>
          </div>
        )}

        {/* Frame 4: Transport, Style & Vibe */}
        {step === 4 && (
          <div className="flex flex-col gap-5">
            <div>
              <div className="font-medium">Local Transport</div>
              <Chips list={TRANSPORTS} isOn={(i) => p.transport === i} onPick={(i) => set("transport", i)} />
            </div>
            <div>
              <div className="font-medium">Travel Style</div>
              <Chips list={STYLES} isOn={(i) => p.style === i} onPick={(i) => set("style", i)} />
            </div>
            <div>
              <div className="font-medium">Environment &amp; Atmosphere</div>
              <Chips list={ENVIRONMENTS} isOn={(i) => p.environment === i} onPick={(i) => set("environment", i)} />
              <Chips list={ATMOSPHERES} isOn={(i) => p.atmosphere === i} onPick={(i) => set("atmosphere", i)} />
            </div>
          </div>
        )}

        {/* Frame 5: Accessibility & Destination */}
        {step === 5 && (
          <div className="flex flex-col gap-5">
            <div>
              <div className="font-medium">Accessibility &amp; special requirements</div>
              <input
                className="input mt-2.5"
                value={p.accessibility || ""}
                onChange={(e) => set("accessibility", e.target.value)}
                placeholder="e.g. Wheelchair accessible, step-free"
              />
              <div className="flex gap-2.5 flex-wrap mt-3">
                <button
                  type="button"
                  onClick={() => set("familyFriendly", !p.familyFriendly)}
                  className={`chip ${p.familyFriendly ? "chip-on" : ""}`}
                >
                  {p.familyFriendly ? "✓ " : ""}Family / child-friendly
                </button>
                <button
                  type="button"
                  onClick={() => set("petFriendly", !p.petFriendly)}
                  className={`chip ${p.petFriendly ? "chip-on" : ""}`}
                >
                  {p.petFriendly ? "✓ " : ""}Pet-friendly
                </button>
              </div>
            </div>

            {destinations.length > 0 && (
              <div>
                <div className="font-medium">Preferred destination (optional)</div>
                <select
                  className="input mt-2.5"
                  value={p.dest}
                  onChange={(e) => set("dest", e.target.value)}
                >
                  <option value="">No preference</option>
                  {destinations.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Footer Actions */}
        </div>
        <div className="flex items-center justify-between gap-3 mt-8 pt-5 border-t border-bd">
          {step > 0 ? (
            <button type="button" onClick={() => setStep((s) => s - 1)} className="btn h-12 px-6">
              ← Back
            </button>
          ) : (
            <div />
          )}

          {step < FRAMES.length - 1 ? (
            <button type="button" onClick={next} className="btn-p">
              Continue →
            </button>
          ) : (
            <button type="button" onClick={finish} className="btn-p">
              Save &amp; Start Exploring →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
