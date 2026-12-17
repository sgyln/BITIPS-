// Traveler lodging choice: pick where to stay for every night of a trip, or for one night only.
// The options come from the admin's Catalog (Accommodations tab), so anything the admin adds,
// edits or archives there shows up here right away.
import { travelerCatalog } from "@/lib/catalog";
import { rememberPlace } from "@/lib/day-destinations";
import { insert, audit } from "@/lib/db";
import { catalog, regionOf, itemsOf, itemCost, recalc, daysBetween, place } from "@/lib/engine";

// A "night" is every day except the last one (guests check out on the final day).
export const nightsOf = (it) => daysBetween(it.StartDate, it.EndDate).slice(0, -1);

// Dates on which the availability records say this lodging is unavailable.
const closedOn = (db, accId, dates) =>
  dates.filter((d) => db.availability.some((a) => a.AccommodationID === accId && a.AvailabilityDate === d && a.AvailabilityStatus === "Unavailable"));

// Lodging the traveler can choose for this trip: same region, not archived or unavailable in the catalog.
export function lodgingOptions(db, itId, dates) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId);
  return travelerCatalog(db).plannable.stays
    .map((row) => ({ row, place: place(db, row.DestinationID), perNight: itemCost(db, "lodging", row, it.NumberOfTravelers), closed: closedOn(db, row.AccommodationID, dates) }))
    .sort((a, b) => a.perNight - b.perNight || (b.row.Rating || 0) - (a.row.Rating || 0));
}

// Applies the choice. date = one night (YYYY-MM-DD), or null for every night. Returns an error message or null.
export function setLodging(db, itId, accId, date = null) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId), row = db.accommodation.find((a) => a.AccommodationID === accId);
  if (!it) return "Trip not found.";
  if (!row || !travelerCatalog(db).plannable.stays.includes(row)) return "That lodging is no longer available.";
  const nights = nightsOf(it), targets = date ? nights.filter((d) => d === date) : nights;
  if (!targets.length) return "This trip has no nights to stay.";
  if(itemsOf(db,itId).some(i=>i.AccommodationID&&targets.includes(i.ItemDate)&&["Completed","In progress","Skipped","Cancelled"].includes(i.ItemStatus)))return "A selected night has already started or finished. Choose another night.";
  const shut = closedOn(db, accId, targets);
  if (shut.length) return `${row.AccommodationName} is not available on ${shut.join(", ")}.`;
  targets.forEach((d) => {
    const cur = itemsOf(db, itId).find((i) => i.ItemDate === d && i.AccommodationID);
    rememberPlace(db,it,d,row.DestinationID);
    if (cur) { cur.AccommodationID = accId; cur.ItemStatus = "Adjusted"; }
    else insert(db, "itinerary_item", { ItineraryID: itId, ActivityID: null, AccommodationID: accId, MealID: null, TransportID: null, ItemDate: d, StartTime: "20:30", EndTime: null, SequenceNumber: 0, EstimatedCost: 0, ItemStatus: "Adjusted" });
  });
  recalc(db, itId);
  audit(db, it.UserID, "LODGING_CHANGED", `Chose ${row.AccommodationName} for ${date ? date : "all nights"} on "${it.ItineraryName}"`, "Success", it.ItineraryID);
  return null;
}
