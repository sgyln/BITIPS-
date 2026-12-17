"use client";
import { useState } from "react";
import Link from "next/link";
import { Ends, Img, Modal, PhotoCredit } from "@/components/ui";
import { creditFor } from "@/lib/images";
import { useApp } from "@/components/Providers";
import { activeActivities, destinationOf } from "@/lib/engine";
import { priceText } from "@/lib/pricing";
import { cleanDescription } from "@/lib/catalog";
import useStartPlan from "@/components/useStartPlan";
import PlaceExtras, { ratingLine } from "@/components/PlaceExtras";
import PoiModal from "@/components/PoiModal";

export default function DestinationModal({ d, onClose }) {
  const { db, fmt } = useApp();
  const start = useStartPlan();
  const [selPoi, setSelPoi] = useState(null);
  const here = activeActivities(db).filter((a) => a.DestinationID === d.DestinationID);
  const main = destinationOf(db, d);

  return (
    <>
      <Modal onClose={onClose} wide>
        <div className="pr-8">
          <h2 className="text-[22px] font-semibold">{d.DestinationName}</h2>
          <div className="lab text-tx2">{[d.City, d.Region, d.Country].filter(Boolean).join(" · ")}</div>
        </div>
        {d.ImageURL && (
          <><Img src={d.ImageURL} alt={d.DestinationName} icon="Nature" className="w-full h-[220px] object-cover rounded-2xl mt-3" /><PhotoCredit credit={creditFor(null, d, null)} /></>
        )}
        <p className="mt-3 text-tx leading-relaxed">
          {cleanDescription(d) || "Explore curated activities, stays, and dining in this destination."}
        </p>
        <div className="text-sm mt-1">{ratingLine(db, "destination", d.DestinationID)}</div>
        <PlaceExtras kind="destination" item={d} id={d.DestinationID} place={d} />

        {here.length > 0 && (
          <div className="mt-4">
            <div className="flex justify-between items-center mb-1.5">
              <b>Activities here ({here.length})</b>
            </div>
            <div className="flex flex-col gap-1.5">
              {here.slice(0, 3).map((a) => (
                <button
                  key={a.ActivityID}
                  type="button"
                  onClick={() => setSelPoi(a)}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-bd bg-bg hover:bg-bg2 transition-colors text-left"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{a.ActivityName}</div>
                    <div className="lab text-tx2">{a.ActivityType}</div>
                  </div>
                  <span className="text-br font-medium whitespace-nowrap text-xs">
                    {priceText(a, "activity", fmt, db.system_rule)} →
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <Ends>
          <button className="btn" onClick={onClose}>Close</button>
          <Link href={`/destinations/${d.DestinationID}`} onClick={onClose} className="btn flex items-center">
            Full destination guide →
          </Link>
          {main && main.Status !== "Archived" && (
            <button className="btn-p" onClick={() => start(main.DestinationID)}>
              Plan a trip here
            </button>
          )}
        </Ends>
      </Modal>
      {selPoi && <PoiModal a={selPoi} onClose={() => setSelPoi(null)} />}
    </>
  );
}
