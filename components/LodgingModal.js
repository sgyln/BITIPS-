"use client";
import { useEffect, useState } from "react";
import { Ends, Modal } from "@/components/ui";
import PlaceExtras, { ratingLine } from "@/components/PlaceExtras";
import { attributesOf } from "@/lib/attributes";
import { useApp } from "@/components/Providers";
import { daysBetween, itemsOf, regionOf, viewTrip } from "@/lib/engine";
import { queryProvider, refsFor, storeAvailability } from "@/lib/provider";
import { lodgingOptions, nightsOf, setLodging } from "@/lib/lodging";
import { targetOptions,targetMatches } from "@/lib/day-destinations";
import { costBreakdown } from "@/lib/pricing";

// Traveler picks where to stay: the same lodging for every night, or just one night.
export default function LodgingModal({ itId, date, dayNo, onClose }) {
  const { db, commit, toast, failProvider } = useApp(), v = viewTrip(db, itId), nights = nightsOf(v.it);
  // Refresh lodging availability when the modal opens so unavailable dates are blocked.
  useEffect(() => {
    let live = true;
    (async () => {
      const refs = lodgingOptions(db,itId,nights).flatMap(o=>nights.map(date=>({type:"lodging",id:o.row.AccommodationID,date})));
      const q = await queryProvider(refs, { outage: !!failProvider?.current });
      if (live && q.live) commit((d) => { storeAvailability(d, refs, q); });
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const canSplit = nights.length > 1 && nights.includes(date);
  const [scope, setScope] = useState(canSplit?"one":"all"), [city,setCity]=useState(""), [sel, setSel] = useState(null), [info, setInfo] = useState(null);
  const dates = scope === "one" ? [date] : nights, opts = lodgingOptions(db, itId, dates).filter(o=>!city||targetMatches(db,city,o.row.DestinationID));
  const now = itemsOf(db, itId).filter((i) => i.AccommodationID && dates.includes(i.ItemDate));
  const nowCost = now.reduce((s, i) => s + Number(i.EstimatedCost||0), 0), known = now.length === dates.length;
  const chosen = opts.find((o) => o.row.AccommodationID === sel), diff = chosen && known ? chosen.perNight * dates.length - nowCost : null;
  const over = diff != null && diff > 0 && v.totals.deficit + diff > 0;
  const apply = () => {
    const e = commit((d) => setLodging(d, itId, sel, scope === "one" ? date : null));
    if(!e)onClose(); toast(e || "Lodging updated");
  };
  return (
    <Modal onClose={onClose} wide>
      <h2 className="text-[22px] font-semibold">Choose your lodging</h2>
      <p className="text-tx2">Each price is for {v.it.NumberOfTravelers} traveler{v.it.NumberOfTravelers > 1 ? "s" : ""}, with as many rooms as that stay needs for your group.</p>
      {canSplit && <div className="flex gap-2 flex-wrap mt-3">
        <button className={`chip ${scope === "all" ? "chip-on" : ""}`} onClick={() => { setScope("all"); setSel(null); }}>All {nights.length} nights</button>
        <button className={`chip ${scope === "one" ? "chip-on" : ""}`} onClick={() => { setScope("one"); setSel(null); }}>Day {dayNo} night only</button>
      </div>}
      <select className="input mt-3" value={city} aria-label="Filter lodging by city" onChange={e=>{setCity(e.target.value);setSel(null);}}><option value="">All cities</option>{targetOptions(db).map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select>
      <div className="flex flex-col gap-2 mt-3">
        {opts.map((o) => {
          const id = o.row.AccommodationID, shut = o.closed.length > 0, mine = known && now.every((i) => i.AccommodationID === id), on = sel === id;
          const total = o.perNight * dates.length, d = known ? total - nowCost : null;
          return (
            <div key={id} className="flex flex-col gap-1"><button disabled={shut} onClick={() => setSel(id)} className={`text-left rounded-[20px] border p-3.5 w-full ${on ? "border-tx bg-bg2" : "border-bd bg-white"} ${shut ? "opacity-50" : ""}`}>
              <div className="flex justify-between gap-3 items-start">
                <div className="min-w-0">
                  <div className="font-semibold">{o.row.AccommodationName}</div>
                  <div className="lab text-tx2">{[o.place?.DestinationName, o.row.Address].filter(Boolean).join(" · ")}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-semibold">{v.fmt(total)}</div>
                  <div className="lab text-tx2">{costBreakdown(o.row, "lodging", v.it.NumberOfTravelers, v.fmt, db.system_rule)} / night</div>
                </div>
              </div>
              <div className="flex gap-2 mt-1.5 flex-wrap">
                <span className="badge bg-af text-br">{o.row.AccommodationType}</span>
                <span className="badge bg-bg2 text-tx2">{ratingLine(db, "lodging", id)}</span>
                {attributesOf(db, "lodging", o.row).filter((a) => ["Good for", "Accessibility", "Amenities"].includes(a.group)).slice(0, 3).map((a) => <span key={a.code} className="badge bg-bg2 text-tx2">{a.label}{a.status === "unverified" ? " (unconfirmed)" : ""}</span>)}
                {o.row.AvailabilityStatus === "Limited" && <span className="badge bg-ebg text-df">Limited rooms</span>}
                {shut && <span className="badge bg-ebg text-df">Not available on your dates</span>}
                {mine && <span className="badge bg-ev text-ok">Current</span>}
                {!mine && d != null && d < 0 && <span className="badge bg-ev text-ok">Room cost saves {v.fmt(-d)}</span>}
                {!mine && d != null && d > 0 && <span className="badge bg-bg2 text-tx2">+{v.fmt(d)}</span>}
              </div>
            </button>
            <button type="button" className="lab text-br self-start px-3.5 hover:underline" aria-expanded={info === id} onClick={() => setInfo(info === id ? null : id)}>{info === id ? "Hide details" : "Details, contact and reviews"}</button>
            {info === id && <div className="px-3.5"><PlaceExtras kind="lodging" item={o.row} id={id} place={o.place} /></div>}
            </div>
          );
        })}
      </div>
      {!opts.length && <div className="note note-w">No lodging is available for this destination yet.</div>}
      {over && <div className="note note-w">The room cost alone may put the trip over budget. Travel fares will be recalculated after choosing.</div>}
      <Ends>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn-p" disabled={!sel} onClick={apply}>Use this lodging</button>
      </Ends>
    </Modal>
  );
}
