// Day destinations are stored in the existing itinerary.TripPreferences JSON.
// Numeric catalog destination IDs remain the trip's reference; ordered day targets
// may include any listed city or a traveler-entered city with no catalog yet.
import { destinationFor, isDestination, travelerCatalog } from "./catalog.js";

export const destKey = (id) => `dest:${id}`;
export const cityKey = (city) => `city:${String(city || "").trim().replace(/\s+/g, " ")}`;
const normalize = (x) => String(x || "").trim().toLowerCase();
const slotKey = (x) => /^\d+$/.test(String(x)) ? destKey(Number(x)) : String(x || "");
const currentDest = (db, id) => (db.destination || []).find(d => Number(d.DestinationID) === Number(id));
export function validTarget(db, value, { historical = false } = {}) {
  const key = slotKey(value);
  if (key.startsWith("dest:")) {
    const d = currentDest(db, key.slice(5));
    return d && isDestination(d) && (historical || d.Status !== "Archived") ? destKey(d.DestinationID) : null;
  }
  if (key.startsWith("city:")) {
    const city = key.slice(5).trim().replace(/\s+/g," ");
    if (!city || city.length > 100 || /[\x00-\x1f]/.test(city)) return null;
    const known = [...(db.negros_occidental_lgu || []).filter(l=>l.IsActive !== false).map(l=>l.CityMunicipality), ...(db.destination || []).map(d=>d.City)].find(c => c && normalize(c) === normalize(city));
    return cityKey(known || city);
  }
  return null;
}
export function normalizeTargets(db, values, opts = {}) {
  if (!Array.isArray(values)) return [];
  const seen = new Set(), out=[];
  for (const x of values) {
    const key = validTarget(db,x,opts), id=normalize(key);
    if (key && !seen.has(id)) { seen.add(id); out.push(key); }
  }
  return out;
}
export function targetLabel(db, key) {
  const k = slotKey(key);
  if (k.startsWith("city:")) return k.slice(5);
  const d = currentDest(db,k.slice(5));
  if (!d) return "Unavailable destination";
  return d.City && normalize(d.City)!==normalize(d.DestinationName) ? `${d.City} · ${d.DestinationName}` : d.DestinationName;
}
export function targetMatches(db, key, record) {
  const p = typeof record === "object" ? record : currentDest(db,record);
  if (!p) return false;
  const k=slotKey(key);
  if(k.startsWith("city:")) return normalize(p.City)===normalize(k.slice(5));
  const id=Number(k.slice(5));
  return Number(p.DestinationID)===id || Number(destinationFor(db,p)?.DestinationID)===id;
}
export function targetForPlace(db,p) {
  if (!p) return null;
  const parent=destinationFor(db,p);
  if (p.City && (!parent || normalize(parent.City)!==normalize(p.City))) return cityKey(p.City);
  return parent ? destKey(parent.DestinationID) : p.City ? cityKey(p.City) : null;
}
export function targetOptions(db) {
  const mains=(db.destination || []).filter(d=>isDestination(d) && d.Status!=="Archived");
  const cities=[...new Set([...(db.negros_occidental_lgu||[]).filter(l=>l.IsActive!==false).map(l=>l.CityMunicipality),...(db.destination||[]).filter(d=>d.Status!=="Archived").map(d=>d.City)].filter(Boolean))];
  const keys=[...mains.map(d=>destKey(d.DestinationID)),...cities.filter(city=>!mains.some(d=>normalize(d.DestinationName)===normalize(city))).map(cityKey)];
  return keys.map(key=>{
    const c=targetCatalog(db,[key]);
    return {key,label:targetLabel(db,key),coverage:c.activities.length+c.meals.length+c.stays.length>0};
  }).sort((a,b)=>a.label.localeCompare(b.label));
}
export function targetCatalog(db, keys) {
  const c=travelerCatalog(db).plannable;
  const accepts=r=>keys.some(k=>targetMatches(db,k,r.DestinationID));
  return {activities:c.activities.filter(accepts),meals:c.meals.filter(accepts),stays:c.stays.filter(accepts),transports:c.transports};
}
const itemPlace=(db,i)=>{
  const type=i.ActivityID!=null?["activity","ActivityID"]:i.MealID!=null?["meal_option","MealID"]:i.AccommodationID!=null?["accommodation","AccommodationID"]:null;
  const r=type&&(db[type[0]]||[]).find(x=>x[type[1]]===i[type[1]]);
  return r&&currentDest(db,r.DestinationID);
};
export function targetsForDay(db,it,date) {
  const saved=normalizeTargets(db,it.TripPreferences?.DayDestinations?.[date],{historical:true});
  if(saved.length) return saved;
  const base=validTarget(db,destKey(it.DestinationID),{historical:true});
  // Legacy trips had a region-wide catalog; retain cities of any existing visits.
  const keys=base?[base]:[];
  for(const i of (db.itinerary_item||[]).filter(i=>i.ItineraryID===it.ItineraryID&&i.ItemDate===date)){
    const p=itemPlace(db,i), target=targetForPlace(db,p);
    if(target&&!keys.some(k=>targetMatches(db,k,p))) keys.push(target);
  }
  return normalizeTargets(db,keys,{historical:true});
}
// Destination estimates must not borrow the lowest fare from an unrelated town.
export function estimateCatalog(db,key){
  const c=targetCatalog(db,[key]);
  return {...c,transports:c.transports.filter(r=>r.TransportLevel!=="Inter-City"&&targetMatches(db,key,r.DestinationID))};
}
export function dayCatalog(db,it,date) { return targetCatalog(db,targetsForDay(db,it,date)); }
export function normalizeDayPlan(db,map,dates,fallback) {
  const base=validTarget(db,fallback,{historical:true});
  return Object.fromEntries(dates.map(d=>{
    const selected=normalizeTargets(db,map?.[d]);
    return [d,selected.length?selected:base?[base]:[]];
  }));
}
export function tripTargetKeys(db,it) {
  if(!it)return [];
  const keys=[];
  const d=new Date(it.StartDate+"T00:00:00Z"), end=new Date(it.EndDate+"T00:00:00Z");
  for(;Number.isFinite(+d)&&d<=end;d.setUTCDate(d.getUTCDate()+1)) keys.push(...targetsForDay(db,it,d.toISOString().slice(0,10)));
  // Include actual places even when a user edits city targets without rebuilding.
  for(const i of (db.itinerary_item||[]).filter(i=>i.ItineraryID===it.ItineraryID)){
    const p=itemPlace(db,i), key=targetForPlace(db,p);
    if(key&&!keys.some(k=>targetMatches(db,k,p))) keys.push(key);
  }
  return normalizeTargets(db,keys,{historical:true});
}
export const tripTargetLabels=(db,it)=>[...new Set(tripTargetKeys(db,it).map(k=>targetLabel(db,k)))];
export function tripTargetRegions(db,it){
  const keys=tripTargetKeys(db,it), regions=[];
  for(const d of db.destination||[]) if(d.Region&&keys.some(k=>targetMatches(db,k,d))) regions.push(d.Region);
  return [...new Set(regions)];
}
export function tripTargetCities(db,it){
  const keys=tripTargetKeys(db,it), cities=[];
  for(const k of keys){if(k.startsWith("city:")) cities.push(k.slice(5)); else {const d=currentDest(db,k.slice(5));if(d?.City)cities.push(d.City);}}
  for(const d of db.destination||[]) if(d.City&&keys.some(k=>targetMatches(db,k,d))) cities.push(d.City);
  return [...new Set(cities)];
}
export function rememberPlace(db,it,date,placeId){
  const keys=targetsForDay(db,it,date), p=currentDest(db,placeId), k=targetForPlace(db,p);
  if(!k||keys.some(x=>targetMatches(db,x,p)))return;
  it.TripPreferences={...(it.TripPreferences||{}),DayDestinations:{...(it.TripPreferences?.DayDestinations||{}),[date]:[...keys,k]}};
}
