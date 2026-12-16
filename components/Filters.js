"use client";
import { useState } from "react";
// Shared filter building blocks so every list in the app filters the same way.

export function SearchBox({ value, onChange, placeholder = "Search...", className = "" }) {
  return (
    <div className={`relative ${className}`}>
      <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6e6862" strokeWidth="2" strokeLinecap="round"><path d="M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM20 20l-4.5-4.5" /></svg>
      <input className="input !h-11 pl-10 pr-8" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => onChange("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-tx2 hover:text-tx">✕</button>
      )}
    </div>
  );
}

// options: array of strings, or [value, label, count?] tuples
export function Chips({ label, options, value, onChange, small }) {
  return (
    <div className="flex gap-1.5 flex-wrap items-center">
      {label && <span className="lab text-tx2 mr-1">{label}</span>}
      {options.map((o) => {
        const [v, l, n] = Array.isArray(o) ? o : [o, o];
        const on = value === v;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(v)}
            className={`${small ? "px-3 py-1 text-xs" : "px-3.5 py-1.5 text-[13px]"} rounded-full font-medium border transition-colors ${on ? "bg-br text-white border-br" : "bg-card border-bd text-tx2 hover:text-tx hover:border-tx/30"}`}
          >
            {l}
            {n != null && <span className={`ml-1.5 ${on ? "text-white/80" : "text-tx2/80"}`}>{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

// options: array of [value, label]
export function Select({ value, onChange, options, label, className = "" }) {
  return (
    <select aria-label={label} className={`input !h-11 ${className}`} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

// noun: "trip" or ["activity", "activities"]
// pills: array of { key, label, clear } for every filter that is not at its default
export function ActiveFilters({ pills, onClearAll, count, noun = "result" }) {
  return (
    <div className="flex items-center gap-2 flex-wrap min-h-7">
      {count != null && <span className="text-tx2 text-xs mr-1">{count} {count === 1 ? (Array.isArray(noun) ? noun[0] : noun) : Array.isArray(noun) ? noun[1] : noun + "s"}</span>}
      {pills.map((p) => (
        <button key={p.key} type="button" onClick={p.clear} className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full bg-bg2 text-tx text-xs font-medium hover:bg-bd transition-colors">
          {p.label} <span aria-hidden className="text-tx2">✕</span>
        </button>
      ))}
      {pills.length > 1 && <button type="button" onClick={onClearAll} className="text-br font-medium text-xs hover:underline">Clear all</button>}
    </div>
  );
}

export function EmptyResults({ title = "Nothing matches these filters", hint = "Try removing a filter or searching for something else.", onReset }) {
  return (
    <div className="box text-center py-10">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-tx2 mt-1">{hint}</p>
      {onReset && <button type="button" onClick={onReset} className="btn mt-4">Clear filters</button>}
    </div>
  );
}

// Price buckets used across catalog lists
export const PRICE_OPTS = (fmt) => [["All", "Any price"], ["Free", "Free"], ["500", `Under ${fmt(500)}`], ["1500", `Under ${fmt(1500)}`], ["3000", `Under ${fmt(3000)}`]];
export const matchPrice = (cap, p) => cap === "All" || (cap === "Free" ? !p : (p || 0) <= Number(cap));
export const priceLabel = (cap, fmt) => (cap === "Free" ? "Free only" : `Under ${fmt(Number(cap))}`);

export const SORTS = [["rec", "Recommended"], ["low", "Price: low to high"], ["high", "Price: high to low"], ["az", "Name: A to Z"]];
export function sortBy(arr, how, price, name, rating) {
  const a = [...arr];
  if (how === "low") return a.sort((x, y) => (price(x) || 0) - (price(y) || 0));
  if (how === "high") return a.sort((x, y) => (price(y) || 0) - (price(x) || 0));
  if (how === "az") return a.sort((x, y) => String(name(x)).localeCompare(String(name(y))));
  if (how === "rating" && rating) return a.sort((x, y) => (rating(y) || 0) - (rating(x) || 0));
  return a;
}

export const DURATIONS = [["All", "Any length"], ["short", "Under 1h"], ["mid", "1–3h"], ["long", "3h+"]];
export const matchDuration = (d, m) => d === "All" || (d === "short" ? (m || 0) < 60 : d === "mid" ? m >= 60 && m <= 180 : m > 180);

// Compact filter bar: search and one row of quick chips stay visible; everything else hides behind "Filters".
export function FilterBar({ search, quick, children, pills = [], onClearAll, count, noun, advancedCount = 0 }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex gap-2">
        <div className="flex-1 min-w-0">{search}</div>
        {children && (
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`h-11 px-4 rounded-xl border font-semibold whitespace-nowrap flex items-center gap-2 transition-colors ${open || advancedCount ? "border-tx bg-card" : "border-bd bg-card hover:border-tx/30"}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
            Filters{advancedCount > 0 && <span className="w-5 h-5 rounded-full bg-tx text-white text-[11px] grid place-items-center">{advancedCount}</span>}
          </button>
        )}
      </div>
      {quick}
      {open && children && <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 p-3 rounded-2xl bg-bg2 fx-frame-enter">{children}</div>}
      {(pills.length > 0 || count != null) && <ActiveFilters pills={pills} onClearAll={onClearAll} count={count} noun={noun} />}
    </div>
  );
}
