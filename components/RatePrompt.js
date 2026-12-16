"use client";
// Rating pop-ups that appear when something finishes (a stop marked Done, a day with every stop resolved,
// the last day of a trip). One star row per thing to rate, an optional note, and "Not now".
// A prompt is shown once: answering or dismissing it is remembered on this device.
import { Fragment, useState } from "react";
import { Modal } from "@/components/ui";
import { insert, now } from "@/lib/db";

const KEY = (k) => `bitips:prompted:${k}`;
export const wasPrompted = (k) => { try { return typeof window !== "undefined" && window.localStorage.getItem(KEY(k)) === "1"; } catch { return false; } };
export const markPrompted = (k) => { try { window.localStorage.setItem(KEY(k), "1"); } catch { /* private mode: the prompt may show again */ } };

/** Writes (or updates) the signed-in traveler's review of one listing. Same shape as the Reviews panel. */
export function saveReview(d, user, kind, id, rating, text, itineraryId = null) {
  const who = `${user.PreferredName || user.FirstName || "Traveler"}${user.LastName ? ` ${user.LastName[0]}.` : ""}`;
  const cur = d.listing_review.find((r) => r.UserID === user.UserID && r.TargetType === kind && Number(r.TargetID) === Number(id));
  if (cur) Object.assign(cur, { Rating: rating, ReviewText: text || cur.ReviewText || null, UpdatedAt: now() });
  else insert(d, "listing_review", { UserID: user.UserID, TargetType: kind, TargetID: Number(id), ItineraryID: itineraryId, Rating: rating, ReviewText: text || null, ReviewerName: who, Status: "Published", IsSynthetic: false, CreatedAt: now() });
}

function Stars({ name, label, value, onChange }) {
  return (
    <fieldset className="mt-3">
      <legend className="font-medium">{label}</legend>
      <div className="fx-stars mt-1">
        {[5, 4, 3, 2, 1].map((n) => (
          <Fragment key={n}>
            <input type="radio" id={`${name}-${n}`} name={name} value={n} checked={value === n} onChange={() => onChange(n)} />
            <label htmlFor={`${name}-${n}`} title={`${n} star${n > 1 ? "s" : ""}`}><span aria-hidden="true">★</span><span className="sr-only">{n} star{n > 1 ? "s" : ""}</span></label>
          </Fragment>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * items: [{ key, label }]. onSubmit({ [key]: rating }, note) runs only for rows that got a rating.
 * onMore opens the full feedback form (for reporting a problem).
 */
export default function RatePrompt({ title, subtitle, items, onSubmit, onLater, onMore, noteLabel = "Anything to add? (optional)" }) {
  const [val, setVal] = useState({}), [note, setNote] = useState("");
  const any = Object.values(val).some(Boolean);
  return (
    <Modal onClose={onLater}>
      <div className="fx-sheet">
        <div className="fx-gradient-border rounded-2xl px-4 py-3">
          <h2 className="text-[22px] font-semibold">{title}</h2>
          {subtitle && <p className="text-tx2 text-sm mt-0.5">{subtitle}</p>}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (any) onSubmit(val, note.trim()); }}>
          {items.map((it) => <Stars key={it.key} name={`rate-${it.key}`} label={it.label} value={val[it.key] || 0} onChange={(n) => setVal((v) => ({ ...v, [it.key]: n }))} />)}
          <label className="block mt-3"><span className="block lab text-tx2 mb-1">{noteLabel}</span><textarea className="input !h-20 py-2" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <div className="flex gap-2 justify-between items-center mt-4 flex-wrap">
            {onMore ? <button type="button" className="text-tx2 text-sm hover:text-tx" onClick={onMore}>Report a problem instead</button> : <span />}
            <span className="flex gap-2"><button type="button" className="btn" onClick={onLater}>Not now</button><button type="submit" className="btn-p" disabled={!any}>Send rating</button></span>
          </div>
        </form>
      </div>
    </Modal>
  );
}
