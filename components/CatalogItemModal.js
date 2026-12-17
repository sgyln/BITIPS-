"use client";
import Link from "next/link";
import { Ends, Icon, Img, Modal, PhotoCredit } from "@/components/ui";
import { creditFor, imageChain } from "@/lib/images";
import { useApp } from "@/components/Providers";
import { destinationOf, place } from "@/lib/engine";
import { priceText } from "@/lib/pricing";
import useStartPlan from "@/components/useStartPlan";
import PlaceExtras, { ratingLine } from "@/components/PlaceExtras";

export default function CatalogItemModal({ kind, item, onClose }) {
  const { db, fmt } = useApp();
  const start = useStartPlan();
  if (!item) return null;

  const pl = place(db, item.DestinationID);
  const main = destinationOf(db, pl);
  const isStay = kind === "stay";
  const title = isStay ? item.AccommodationName : item.MealName;
  const img = imageChain(db, item, pl).length > 0;

  return (
    <Modal onClose={onClose} wide>
      <div className="pr-8">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className={`badge ${isStay ? "bg-af text-br" : "bg-ev text-ok"}`}>
            {isStay ? item.AccommodationType : item.MealType}
          </span>
          {item.AvailabilityStatus && item.AvailabilityStatus !== "Available" && (
            <span className="badge bg-ebg text-df">{item.AvailabilityStatus}</span>
          )}
        </div>
        <h2 className="text-[22px] font-semibold leading-snug">{title}</h2>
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
        {img ? (
          <div><Img src={imageChain(db, item, pl)} alt={title} icon={isStay ? "Stay" : "Culinary"} className="w-full rounded-2xl h-[210px] object-cover" /><PhotoCredit credit={creditFor(db, item, pl)} /></div>
        ) : (
          <div className="bg-bg2 rounded-2xl h-[210px] grid place-items-center">
            <Icon t={isStay ? "Stay" : "Culinary"} size={64} />
          </div>
        )}
        <div>
          <div className="text-df font-semibold text-base">
            {priceText(item, isStay ? "lodging" : "meal", fmt, db.system_rule)}
          </div>
          <div className="text-sm mt-1">{ratingLine(db, isStay ? "lodging" : "meal", isStay ? item.AccommodationID : item.MealID)}</div>
          {item.Description && <p className="text-tx2 mt-2 leading-relaxed">{item.Description}</p>}
          <div className="mt-3 border-t border-bd">
            {(isStay
              ? [
                  ["Destination", pl?.DestinationName || "—"],
                  ["Address", item.Address || pl?.City || "—"],
                ]
              : [
                  ["Destination", pl?.DestinationName || "—"],
                  ["Cuisine", item.Cuisine || "Local"],
                ]
            ).map(([k, v]) => (
              <div key={k} className="row text-sm">
                <span className="text-tx2">{k}</span>
                <b className="text-right">{v}</b>
              </div>
            ))}
          </div>
          <PlaceExtras kind={isStay ? "lodging" : "meal"} item={item} id={isStay ? item.AccommodationID : item.MealID} place={pl} />
        </div>
      </div>

      <Ends>
        <button className="btn" onClick={onClose}>Close</button>
        {pl && (
          <Link href={`/destinations/${pl.DestinationID}`} onClick={onClose} className="btn flex items-center">
            View destination
          </Link>
        )}
        {main && main.Status !== "Archived" && (
          <button
            className="btn-p"
            onClick={() => {
              onClose();
              start(main.DestinationID);
            }}
          >
            Plan a trip here →
          </button>
        )}
      </Ends>
    </Modal>
  );
}
