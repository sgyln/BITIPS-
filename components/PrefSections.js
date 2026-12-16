"use client";
// Preference questions, one small section each. The profile (default preferences), the trip planner
// (preferences for one trip) and the per-day screen all use these, so every place asks the same
// question with the same choices, and the choices match the tags on listings and the search filters.
import { ACC_RANGE, ACC_TYPES, ATMOSPHERES, CUISINES, DIETARY_OPTIONS, ENVIRONMENTS, INTENSITIES, INTS, LEVELS, PACE, STYLES, TRANSPORTS } from "@/lib/consts";

export const Chips = ({ list, on, onPick, labels = {} }) => (
  <div className="flex gap-2 flex-wrap mt-2">{list.map((i) => <button type="button" key={i} aria-pressed={on(i)} onClick={() => onPick(i)} className={`chip ${on(i) ? "chip-on" : ""}`}>{on(i) ? "✓ " : ""}{labels[i] || i}</button>)}</div>
);
const Seg = ({ list, value, onPick }) => (
  <div className="grid bg-bg2 rounded-full mt-2" style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}>
    {list.map((p) => <button type="button" key={p} aria-pressed={value === p} onClick={() => onPick(p)} className={`h-11 rounded-full text-sm ${value === p ? "bg-tx text-white font-semibold" : "text-tx2"}`}>{p}</button>)}
  </div>
);
const Q = ({ children, hint }) => <div className="mt-5"><div className="font-medium">{children}</div>{hint && <div className="text-tx2 text-sm">{hint}</div>}</div>;

const INTEREST_HINT = { Heritage: "Old houses, churches, museums", Culinary: "Food tours and local dishes", Nature: "Falls, parks, mountains", Coastal: "Beaches and islands" };
const PACE_HINT = { Relaxed: "2 stops a day, slow mornings", Moderate: "3 stops a day", "Fast-Paced": "4 stops a day, early starts" };
const NONE = "No preference";

// Each section: [key, title, question shown as the screen heading, which fields it sets, component]
function Interests({ value, set }) {
  const toggle = (i) => set({ interests: value.interests.includes(i) ? value.interests.filter((x) => x !== i) : [...value.interests, i] });
  return <>
    <Q hint="Pick one or more.">What kinds of places do you enjoy?</Q>
    <div className="grid sm:grid-cols-2 gap-2 mt-2">
      {INTS.map((i) => { const on = value.interests.includes(i); return (
        <button type="button" key={i} aria-pressed={on} onClick={() => toggle(i)} className={`text-left rounded-2xl border p-3 ${on ? "border-tx bg-bg2" : "border-bd"}`}><b className="block">{on ? "✓ " : ""}{i}</b><span className="text-tx2 text-sm">{INTEREST_HINT[i]}</span></button>); })}
    </div>
    <Q>Travel style</Q><Seg list={STYLES} value={value.style} onPick={(v) => set({ style: v })} />
  </>;
}
function Pace({ value, set }) {
  return <>
    <Q hint={PACE_HINT[value.pace]}>How full should each day be?</Q><Seg list={PACE} value={value.pace} onPick={(v) => set({ pace: v })} />
    <Q hint="Low skips steep hikes and long walks.">How active do you want to be?</Q><Seg list={INTENSITIES} value={value.intensity} onPick={(v) => set({ intensity: v })} />
  </>;
}
function Stay({ value, set }) {
  return <>
    <Q>Where do you like to stay?</Q>
    <div className="grid sm:grid-cols-3 gap-2 mt-2">
      {ACC_TYPES.map((k) => <button type="button" key={k} aria-pressed={value.acc === k} onClick={() => set({ acc: k })} className={`text-left rounded-2xl p-3 border ${value.acc === k ? "bg-bg2 border-tx" : "border-bd"}`}><b className="block">{k}</b><span className="lab text-tx2">{ACC_RANGE[k]}</span></button>)}
    </div>
    <Q hint="Used when two places fit equally well.">Spending level</Q><Seg list={LEVELS} value={value.level} onPick={(v) => set({ level: v })} />
  </>;
}
function Food({ value, set }) {
  const diets = value.dietary || [];
  const toggle = (i) => set({ dietary: i === "None" ? [] : diets.includes(i) ? diets.filter((x) => x !== i) : [...diets.filter((x) => x !== "None"), i] });
  return <>
    <Q>What kind of food do you like most?</Q><Chips list={CUISINES} on={(i) => value.meal === i} onPick={(v) => set({ meal: v })} />
    <Q hint="Vegan, vegetarian and halal are kept strict: we only pick places that list them. Seafood just moves those places up.">Any dietary needs?</Q>
    <Chips list={DIETARY_OPTIONS} labels={{ None: "No dietary needs" }} on={(i) => (i === "None" ? !diets.length : diets.includes(i))} onPick={toggle} />
  </>;
}
function Transport({ value, set }) {
  return <><Q hint="Used between stops in town.">How do you like to get around?</Q><Chips list={TRANSPORTS} on={(i) => value.transport === i} onPick={(v) => set({ transport: v })} /></>;
}
function Setting({ value, set }) {
  return <>
    <Q>What kind of setting?</Q><Chips list={[NONE, ...ENVIRONMENTS]} on={(i) => (value.environment || NONE) === i} onPick={(v) => set({ environment: v === NONE ? "" : v })} />
    <Q>What kind of mood?</Q><Chips list={[NONE, ...ATMOSPHERES]} on={(i) => (value.atmosphere || NONE) === i} onPick={(v) => set({ atmosphere: v === NONE ? "" : v })} />
  </>;
}
function Needs({ value, set }) {
  return <>
    <Q hint="For example: wheelchair, no stairs, stroller.">Accessibility needs</Q>
    <input className="input mt-2" value={value.accessibility || ""} onChange={(e) => set({ accessibility: e.target.value })} placeholder="Leave empty if none" />
    <Q>Who's coming along?</Q>
    <div className="flex gap-2 flex-wrap mt-2">
      <button type="button" aria-pressed={!!value.familyFriendly} onClick={() => set({ familyFriendly: !value.familyFriendly })} className={`chip ${value.familyFriendly ? "chip-on" : ""}`}>{value.familyFriendly ? "✓ " : ""}Kids</button>
      <button type="button" aria-pressed={!!value.petFriendly} onClick={() => set({ petFriendly: !value.petFriendly })} className={`chip ${value.petFriendly ? "chip-on" : ""}`}>{value.petFriendly ? "✓ " : ""}Pets</button>
    </div>
    <p className="text-tx2 text-sm mt-3">We put places that list these first and tell you when a stop doesn't confirm them.</p>
  </>;
}
function Destination({ value, set, destinations = [] }) {
  return <><Q>Favorite destination</Q><select className="input mt-2" value={value.dest || ""} onChange={(e) => set({ dest: e.target.value })}><option value="">No preference</option>{destinations.map((d) => <option key={d}>{d}</option>)}</select></>;
}

export const SECTIONS = {
  interests: { title: "Interests", heading: "What do you want to do?", C: Interests, sum: (v) => `${v.interests.join(", ") || "None picked"} · ${v.style}` },
  pace: { title: "Pace", heading: "How busy should it be?", C: Pace, sum: (v) => `${v.pace} · ${v.intensity || "Moderate"} activity` },
  stay: { title: "Stay", heading: "Where will you stay?", C: Stay, sum: (v) => `${v.acc} · ${v.level}` },
  food: { title: "Food", heading: "What about food?", C: Food, sum: (v) => `${v.meal}${(v.dietary || []).length ? ` · ${v.dietary.join(", ")}` : ""}` },
  transport: { title: "Getting around", heading: "Getting around", C: Transport, sum: (v) => v.transport },
  setting: { title: "Setting", heading: "What setting do you like?", C: Setting, sum: (v) => [v.environment, v.atmosphere].filter(Boolean).join(" · ") || NONE },
  needs: { title: "Needs", heading: "Anything we should plan around?", C: Needs, sum: (v) => [v.accessibility, v.familyFriendly && "Kids", v.petFriendly && "Pets"].filter(Boolean).join(" · ") || "None" },
  destination: { title: "Destination", heading: "Favorite destination", C: Destination, sum: (v) => v.dest || NONE },
};
// The trip planner asks these in this order. A single day can only change the ones in DAY_SECTIONS.
// How to get around is not asked while planning: it is chosen on the trip's Getting around screen,
// once the stops are known (app/trips/[id]/getting-around). The profile still keeps a default.
export const TRIP_SECTIONS = ["interests", "pace", "stay", "food", "setting", "needs"];
export const DAY_SECTIONS = ["interests", "pace", "food", "setting"];
export const PROFILE_SECTIONS = ["interests", "pace", "stay", "food", "transport", "setting", "needs"];

export function PrefSection({ k, value, onChange, destinations }) {
  const S = SECTIONS[k];
  return <S.C value={value} set={(patch) => onChange({ ...value, ...patch })} destinations={destinations} />;
}

/** All sections as a list. One opens at a time, so the screen never shows every question at once. */
export function PrefAccordion({ value, onChange, keys = [...PROFILE_SECTIONS, "destination"], destinations, open, setOpen }) {
  return (
    <div className="flex flex-col gap-2 mt-3">
      {keys.map((k) => {
        const S = SECTIONS[k], isOpen = open === k;
        return (
          <div key={k} className={`rounded-2xl border ${isOpen ? "border-tx" : "border-bd"}`}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : k)} className="w-full flex items-center justify-between gap-3 p-3 text-left">
              <span className="min-w-0"><b className="block">{S.title}</b><span className="text-tx2 text-sm block truncate">{S.sum(value)}</span></span>
              <span className="text-br text-sm font-medium shrink-0">{isOpen ? "Done" : "Edit"}</span>
            </button>
            {isOpen && <div className="px-3 pb-4 -mt-3"><PrefSection k={k} value={value} onChange={onChange} destinations={destinations} /></div>}
          </div>
        );
      })}
    </div>
  );
}
