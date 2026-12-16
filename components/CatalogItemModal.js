"use client";
import Link from "next/link";
import { Ends, Icon, Modal } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { mainDestinations, place } from "@/lib/engine";
import ExtLink from "@/components/ExtLink";
import useStartPlan from "@/components/useStartPlan";

export default function CatalogItemModal({ kind, item, onClose }) {
  const { db, fmt } = useApp();
  const start = useStartPlan();
  if (!item) return null;

  const pl = place(db, item.DestinationID);
  const main = mainDestinations(db).find((d) => d.Region === pl?.Region);
  const isStay = kind === "stay";
  const title = isStay ? item.AccommodationName : item.MealName;
  const img = item.ImageURL || pl?.ImageURL;

  return (
    <Modal onClose={onClose} wide>
      <div className="pr-8">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className={`badge ${isStay ? "bg-af text-br" : "bg-ev text-ok"}`}>
            {isStay ? item.AccommodationType : item.MealType}
          </span>
          {!isStay && item.Cuisine && (
            <span className="badge bg-bg2 text-tx2">{item.Cuisine}</span>
          )}
          {isStay && item.Rating != null && (
            <span className="badge bg-ebg text-efg">★ {Number(item.Rating).toFixed(1)}</span>
          )}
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
          <img src={img} alt={title} className="w-full rounded-2xl h-[210px] object-cover" />
        ) : (
          <div className="bg-bg2 rounded-2xl h-[210px] grid place-items-center">
            <Icon t={isStay ? "Stay" : "Culinary"} size={64} />
          </div>
        )}
        <div>
          <div className="text-df font-semibold text-base">
            {isStay
              ? `${fmt(item.PricePerNight)} / night`
              : item.Price
              ? `From ${fmt(item.Price)} / guest`
              : "Free"}
          </div>
          {item.Description && <p className="text-tx2 mt-2 leading-relaxed">{item.Description}</p>}
          <div className="mt-3 border-t border-bd">
            {(isStay
              ? [
                  ["Destination", pl?.DestinationName || "—"],
                  ["Address", item.Address || pl?.City || "—"],
                  ["Category", item.AccommodationType || "—"],
                  ["Availability", item.AvailabilityStatus || "Available"],
                ]
              : [
                  ["Destination", pl?.DestinationName || "—"],
                  ["Meal", item.MealType || "—"],
                  ["Cuisine", item.Cuisine || "Local"],
                  ["Availability", item.AvailabilityStatus || "Available"],
                ]
            ).map(([k, v]) => (
              <div key={k} className="row text-sm">
                <span className="text-tx2">{k}</span>
                <b className="text-right">{v}</b>
              </div>
            ))}
          </div>
          {item.LinkURL && (
            <div className="mt-3">
              <ExtLink url={item.LinkURL}>Visit website / page</ExtLink>
            </div>
          )}
        </div>
      </div>

      <Ends>
        <button className="btn" onClick={onClose}>Close</button>
        {pl && (
          <Link href={`/destinations/${pl.DestinationID}`} onClick={onClose} className="btn flex items-center">
            View destination
          </Link>
        )}
        {main && (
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
