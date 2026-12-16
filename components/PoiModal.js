"use client";
import Link from "next/link";
import PlaceExtras, { ratingLine } from "@/components/PlaceExtras";
import { Ends, Icon, Img, Modal, PhotoCredit } from "@/components/ui";
import { creditFor, imageChain } from "@/lib/images";
import { useApp } from "@/components/Providers";
import { BD } from "@/lib/consts";
import { destinationOf, fD, fT, place } from "@/lib/engine";
import { priceText } from "@/lib/pricing";
import useStartPlan from "@/components/useStartPlan";

export default function PoiModal({ a, onClose, onPlan }) {
  const { db, fmt, picks, setPicks, toast } = useApp();
  const start = useStartPlan();
  const pl = place(db, a.DestinationID);
  const main = destinationOf(db, pl);
  const queued = picks.includes(a.ActivityID);
  const planHere = onPlan || (() => start(main?.DestinationID));

  const toggleQueue = () => {
    if (queued) {
      setPicks(picks.filter((id) => id !== a.ActivityID));
      toast(`${a.ActivityName} removed from queue.`);
      return;
    }
    setPicks([...picks, a.ActivityID]);
    onClose();
    toast(`${a.ActivityName} added. It's included when you plan a trip.`, "Plan trip", planHere);
  };

  return (
    <Modal onClose={onClose} wide>
      <div className="pr-8">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className="badge bg-af text-br">{a.ActivityType}</span>
        </div>
        <h2 className="text-[22px] font-semibold leading-snug">{a.ActivityName}</h2>
        {pl && (
          <Link
            href={`/destinations/${pl.DestinationID}`}
            onClick={onClose}
            className="inline-flex items-center gap-1 text-br font-medium text-xs mt-1 hover:underline"
          >
            {[pl.DestinationName, pl.City, pl.Region].filter(Boolean).join(" · ")} →
          </Link>
        )}
      </div>

      <div className="grid sm:grid-cols-2 gap-4 mt-4 items-start">
        {imageChain(db, a, pl).length ? (
          <div><Img src={imageChain(db, a, pl)} alt={a.ActivityName} icon={a.ActivityType} className="w-full rounded-2xl h-[210px] object-cover" /><PhotoCredit credit={creditFor(db, a, pl)} /></div>
        ) : (
          <div className="bg-bg2 rounded-2xl h-[210px] grid place-items-center">
            <Icon t={a.ActivityType} size={64} />
          </div>
        )}
        <div>
          <div className="text-df font-semibold text-base">
            {(() => { const t = priceText(a, "activity", fmt, db.system_rule); return t === "Free" ? "Free entry" : t; })()}
          </div>
          <div className="text-sm mt-1">{ratingLine(db, "activity", a.ActivityID)}</div>
          {a.Description && <p className="text-tx2 mt-2 leading-relaxed">{a.Description}</p>}
          <div className="mt-3 border-t border-bd">
            {[
              ["Location", pl?.DestinationName || "—"],
              ["Hours", a.OpeningTime && a.ClosingTime ? `${fT(a.OpeningTime)} – ${fT(a.ClosingTime)}` : "Not confirmed"],
              ["Duration", a.Duration ? fD(a.Duration) : "Flexible"],
            ].map(([x, y]) => (
              <div key={x} className="row text-sm">
                <span className="text-tx2">{x}</span>
                <b className="text-right">{y}</b>
              </div>
            ))}
          </div>
          <PlaceExtras kind="activity" item={a} id={a.ActivityID} place={pl} />
        </div>
      </div>

      <Ends>
        <button className="btn" onClick={onClose}>Close</button>
        {main && (
          <button
            className="btn"
            onClick={() => {
              onClose();
              planHere();
            }}
          >
            Plan trip here
          </button>
        )}
        <button className="btn-p" onClick={toggleQueue}>
          {queued ? "✓ Added (remove)" : "+ Add to trip"}
        </button>
      </Ends>
    </Modal>
  );
}
