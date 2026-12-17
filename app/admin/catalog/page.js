"use client";
import { useState } from "react";
import AdminShell from "@/components/AdminShell";
import { Ends, Field, Img, Modal, Thumb } from "@/components/ui";
import { ActiveFilters, Chips, SearchBox, Select } from "@/components/Filters";
import { useApp } from "@/components/Providers";
import { insert } from "@/lib/db";
import MapView from "@/components/MapView";
import { IMAGE_BUCKET, supabase } from "@/lib/supabase";
import { dedupe, hasPrice, isLodging, isMain, place } from "@/lib/engine";
import { KIND, KIND_OF_TABLE, cleanDescription, notPlannableReason, travelerCatalog } from "@/lib/catalog";
import { PRICING_UNITS, UNITS_FOR, priceText, pricingOf } from "@/lib/pricing";
import { ATTRIBUTES, ATTRIBUTE_GROUPS, STORED_CODES } from "@/lib/attributes";

// Yes / No / Not specified, for dietary flags where "not known" must stay different from "no".
const TRI = [["", "Not specified"], ["true", "Yes"], ["false", "No"]];
const CONTACT = ["ContactNumber", "Contact number (e.g. +63 34 433 0000)", "text"];
const TARGET = { destination: "destination", activity: "activity", accommodation: "lodging", meal_option: "meal", transport_option: "transport" };
const NEXT_TAG = { "": "Unverified", Unverified: "Verified", Verified: "" };

// Every listing says what its price is charged for (QA review 6.2), so the planner never has to guess.
const unitFields = (kind) => [["PricingUnit", "Price is charged", UNITS_FOR[kind].map((u) => [u, PRICING_UNITS[u].label])], ["UnitCapacity", kind === "lodging" ? "Guests per room" : "People per group or vehicle (blank if not needed)", "number"]];
const T = ["Heritage", "Culinary", "Nature", "Coastal"], DS = ["Admin-Maintained", "Estimated"], AV = ["Available", "Limited", "Unavailable", "Archived"];
// Process 2.0: generic CRUD for the five catalog tables; "Archive" is a soft delete (status label).
const ENT = {
  destination: { label: "Destinations & POIs", pk: "DestinationID", name: "DestinationName", status: "Status", cols: ["DestinationName", "Region", "City", "Status"], fields: [["DestinationName", "Name", "text", 1], ["Region", "Region (itinerary cluster)", "text", 1], ["City", "City", "text"], ["Description", "Description", "text"], ["Latitude", "Latitude", "number", 1], ["Longitude", "Longitude", "number", 1], ["Accessibility", "Access", ["Road", "Boat"]], ["Status", "Status", ["Active", "Limited", "Archived"]], ["ImageURL", "Image", "image"], ["ImageCredit", "Photo credit (e.g. Wikimedia Commons, or who took it)", "text"], ["ImageSourceURL", "Photo source page (https://, where its licence is shown)", "text"], ["LinkURL", "Link (https:// website or page, shown as a clickable link)", "text"], CONTACT, ["DestinationKind", "Kind", [[KIND.DESTINATION, "Destination (a city or area people plan trips to)"], [KIND.PLACE, "Place (one spot inside a destination)"]]], ["ParentDestinationID", "Inside destination (places only)", "parent"]] },
  activity: { label: "Activities", pk: "ActivityID", name: "ActivityName", status: "AvailabilityStatus", cols: ["ActivityName", "ActivityType", "ActivityCost", "AvailabilityStatus"], fields: [["DestinationID", "Location", "place", 1], ["ActivityName", "Name", "text", 1], ["ActivityType", "Type", T], ["Description", "Description", "text"], ["Duration", "Duration (minutes)", "number", 1], ["ActivityCost", "Price (PHP, 0 if free)", "number", 1], ...unitFields("activity"), ["OpeningTime", "Opening time", "time", 1], ["ClosingTime", "Closing time", "time", 1], ["AvailabilityStatus", "Availability", AV], ["DataStatus", "Data status", DS], ["ImageURL", "Image", "image"], ["ImageCredit", "Photo credit (e.g. Wikimedia Commons, or who took it)", "text"], ["ImageSourceURL", "Photo source page (https://, where its licence is shown)", "text"], ["LinkURL", "Link (https:// website or page, shown as a clickable link)", "text"], CONTACT] },
  accommodation: { label: "Accommodations", pk: "AccommodationID", name: "AccommodationName", status: "AvailabilityStatus", cols: ["AccommodationName", "AccommodationType", "PricePerNight", "AvailabilityStatus"], fields: [["DestinationID", "Location", "place", 1], ["AccommodationName", "Name", "text", 1], ["AccommodationType", "Type", ["Budget Inn", "Hotel", "Resort"]], ["Address", "Address", "text"], ["ContactNumber", "Contact number", "text"], ["PricePerNight", "Price per night (PHP)", "number", 1], ...unitFields("lodging"), ["Rating", "Old star rating (not shown; travelers see real reviews)", "number"], ["AvailabilityStatus", "Availability", AV], ["DataStatus", "Data status", DS], ["ImageURL", "Image", "image"], ["ImageCredit", "Photo credit (e.g. Wikimedia Commons, or who took it)", "text"], ["ImageSourceURL", "Photo source page (https://, where its licence is shown)", "text"], ["LinkURL", "Link (https:// website or page, shown as a clickable link)", "text"]] },
  meal_option: { label: "Meals", pk: "MealID", name: "MealName", status: "AvailabilityStatus", cols: ["MealName", "MealType", "Price", "AvailabilityStatus"], fields: [["DestinationID", "Location", "place", 1], ["MealName", "Name", "text", 1], ["MealType", "Meal type", ["Breakfast", "Lunch", "Dinner"]], ["Cuisine", "Cuisine", ["Local Cuisine", "Street Food", "Café", "Hotel Dining"]], ["Description", "Description", "text"], ["Price", "Price (PHP, 0 if free)", "number", 1], ...unitFields("meal"), ["VeganOptions", "Vegan options", TRI], ["VegetarianOptions", "Vegetarian options", TRI], ["IsFullyVegan", "Fully vegan menu", TRI], ["HalalVerified", "Halal", TRI], ["SeafoodOptions", "Seafood", TRI], ["AvailabilityStatus", "Availability", AV], ["DataStatus", "Data status", DS], ["ImageURL", "Image", "image"], ["ImageCredit", "Photo credit (e.g. Wikimedia Commons, or who took it)", "text"], ["ImageSourceURL", "Photo source page (https://, where its licence is shown)", "text"], ["LinkURL", "Link (https:// website or page, shown as a clickable link)", "text"], CONTACT] },
  transport_option: { label: "Transport fares", pk: "TransportID", name: "TransportType", status: "AvailabilityStatus", cols: ["TransportType", "RouteDescription", "Fare", "AvailabilityStatus"], fields: [["DestinationID", "Main destination", "main", 1], ["TransportType", "Type", ["Jeepney", "Tricycle", "Taxi", "Car", "Walk", "Ceres Bus", "Van", "Boat"]], ["ProviderName", "Provider", "text"], ["TransportLevel","Service level",["Local","Inter-City"]], ["OriginCity","Origin city (inter-city)","text"], ["DestinationCity","Destination city (inter-city)","text"], ["EstimatedDuration","Duration in minutes","number"], ["BoardingLocation","Boarding location","text"], ["DropoffLocation","Drop-off location","text"], ["ScheduleInfo","Schedule","text"], ["BookingInfo","Booking details","text"], CONTACT, ["RouteDescription", "Route name (e.g. Mandalagan – Libertad)", "text"], ["RouteStops", "Places this jeepney route passes", "stops"], ["Fare", "Fare (PHP)", "number", 1], ...unitFields("transport"), ["AvailabilityStatus", "Availability", AV], ["DataStatus", "Data status", DS]] },
};
const optVal = (o) => (Array.isArray(o) ? o[0] : o), optLabel = (o) => (Array.isArray(o) ? o[1] : o);
const blank = (e) => Object.fromEntries(ENT[e].fields.map(([k, , t]) => [k, Array.isArray(t) ? optVal(t[0]) : t === "check" ? false : ""]));

export default function CatalogPage() {
  const { db, user, save: persist, toast } = useApp(), [tab, setTab] = useState("destination"), [form, setForm] = useState(null), [err, setErr] = useState({}), [q, setQ] = useState("");
  const [del, setDel] = useState(null), [busy, setBusy] = useState(false), [fail, setFail] = useState("");
  const [fStatus, setFStatus] = useState("All"), [fRegion, setFRegion] = useState("All"), [fData, setFData] = useState("All");
  const E = ENT[tab];
  const regionOfRow = (r) => (tab === "destination" ? r.Region : place(db, r.DestinationID)?.Region);
  const baseRows = db[tab].filter((r) => (!q || JSON.stringify(r).toLowerCase().includes(q.toLowerCase())) && (fRegion === "All" || regionOfRow(r) === fRegion) && (fData === "All" || (r.DataStatus || "—") === fData));
  const rows = baseRows.filter((r) => fStatus === "All" || r[E.status] === fStatus);
  const statusOpts = [...new Set(db[tab].map((r) => r[E.status]).filter(Boolean))];
  const regionOpts = [...new Set(db.destination.map((d) => d.Region).filter(Boolean))].sort();
  const resetF = () => { setQ(""); setFStatus("All"); setFRegion("All"); setFData("All"); };
  const fPills = [
    q && { key: "q", label: `“${q}”`, clear: () => setQ("") },
    fStatus !== "All" && { key: "s", label: fStatus, clear: () => setFStatus("All") },
    fRegion !== "All" && { key: "r", label: fRegion, clear: () => setFRegion("All") },
    fData !== "All" && { key: "d", label: fData, clear: () => setFData("All") },
  ].filter(Boolean);
  const places = db.destination.filter((d) => d.Status !== "Archived"), mains = places.filter(isMain);
  const kindOf = KIND_OF_TABLE[tab]; // undefined on the destination tab
  // Older rows have no DestinationKind or PricingUnit yet: show what the app currently reads them as.
  const filled = (r) => {
    if (tab === "destination") return { ...r, DestinationKind: r.DestinationKind || (isMain(r) ? KIND.DESTINATION : KIND.PLACE), Description: cleanDescription(r), ParentDestinationID: r.ParentDestinationID ?? "" };
    const p = pricingOf(r, kindOf, db.system_rule);
    return { ...r, PricingUnit: r.PricingUnit || p.unit, UnitCapacity: r.UnitCapacity ?? (p.unit === "PerRoomPerNight" || p.unit === "PerVehicle" || p.unit === "PerGroup" ? p.capacity ?? "" : "") };
  };
  const triOut = (r) => Object.fromEntries(E.fields.filter(([, , t]) => t === TRI).map(([k]) => [k, r[k] === true ? "true" : r[k] === false ? "false" : ""]));
  const tagsOf = (id) => Object.fromEntries((db.listing_attribute || []).filter((a) => a.TargetType === TARGET[tab] && Number(a.TargetID) === Number(id)).map((a) => [a.AttributeCode, a.VerificationStatus]));
  const open = (r) => { setErr({}); setFail(""); setForm(r ? { id: r[E.pk], v: { ...blank(tab), ...filled(r), ...triOut(r) }, tags: tagsOf(r[E.pk]) } : { id: null, v: blank(tab), tags: {} }); };
  const save = async () => {
    const x = {}, v = form.v;
    E.fields.forEach(([k, l, t, req]) => { const val = v[k]; if (req && (val === "" || val == null)) x[k] = "Required"; if (t === "number" && val !== "" && (!Number.isFinite(+val) || +val < 0) && k !== "Latitude" && k !== "Longitude") x[k] = "Must be 0 or more"; });
    if (tab === "destination") { if (v.Latitude !== "" && (!Number.isFinite(+v.Latitude)||Math.abs(+v.Latitude)>90)) x.Latitude = "−90 to 90"; if (v.Longitude !== "" && (!Number.isFinite(+v.Longitude)||Math.abs(+v.Longitude)>180)) x.Longitude = "−180 to 180"; }
    if(tab==="transport_option"&&v.TransportLevel==="Inter-City"){if(!v.OriginCity?.trim())x.OriginCity="Required for inter-city service";if(!v.DestinationCity?.trim())x.DestinationCity="Required for inter-city service";if(v.OriginCity?.trim().toLowerCase()===v.DestinationCity?.trim().toLowerCase())x.DestinationCity="Choose a different city";}
    for(const k of ["Duration","EstimatedDuration","UnitCapacity"])if(v[k]!=null&&v[k]!==""&&(!Number.isInteger(+v[k])||+v[k]<=0))x[k]="Enter a positive whole number";
    if (tab === "activity" && v.OpeningTime && v.ClosingTime && v.ClosingTime <= v.OpeningTime) x.ClosingTime = "Must be after opening time";
    if (v.ImageURL && !/^https:\/\//.test(v.ImageURL)) x.ImageURL = "Use an https:// address";
    if (v.ImageSourceURL && !/^https:\/\//.test(v.ImageSourceURL)) x.ImageSourceURL = "Use an https:// address";
    if (v.LinkURL && !/^https:\/\//.test(v.LinkURL.trim())) x.LinkURL = "Use an https:// address";
    if (tab === "accommodation" && v.Rating !== "" && v.Rating != null && +v.Rating > 5) x.Rating = "Max 5";
    if (v.ContactNumber && !/^[0-9+() ./-]{4,40}$/.test(String(v.ContactNumber).trim())) x.ContactNumber = "Use digits, spaces and + ( ) - . / only";
    if (tab === "destination" && v.DestinationKind === KIND.PLACE && !v.ParentDestinationID) x.ParentDestinationID = "Pick the destination this place is in";
    if (tab === "destination" && form.id && v.DestinationKind === KIND.PLACE && db.destination.some((d) => d.ParentDestinationID === form.id)) x.DestinationKind = "Other places are filed under this destination. Move them first.";
    if (kindOf) {
      const priceKey = { activity: "ActivityCost", lodging: "PricePerNight", meal: "Price", transport: "Fare" }[kindOf];
      if (v.PricingUnit === "Free" && v[priceKey] !== "" && +v[priceKey] !== 0) x[priceKey] = "A free listing has a price of 0";
      if (v.UnitCapacity !== "" && v.UnitCapacity != null && !(+v.UnitCapacity >= 1)) x.UnitCapacity = "Must be 1 or more";
      if (v.PricingUnit === "PerGroup" && !(+v.UnitCapacity >= 1)) x.UnitCapacity = "Say how many people one group price covers";
    }
    setErr(x); if (Object.keys(x).length) return;
    setBusy(true); setFail("");
    const error = await persist((d) => {
      const row = { ...v };
      E.fields.forEach(([k, , t]) => { if (t === "number" && row[k] !== "") row[k] = +row[k]; if (t === "number" && row[k] === "") row[k] = null; if (t === "place" || t === "main") row[k] = +row[k]; if (t === "parent") row[k] = row[k] === "" || row[k] == null ? null : +row[k]; if (t === "stops") row[k] = row[k] || null; if (k === "LinkURL" || k === "ContactNumber") row[k] = String(row[k] || "").trim() || null; if (t === TRI) row[k] = row[k] === "true" ? true : row[k] === "false" ? false : null; });
      // The kind is its own field now. The old "(main destination)" note in the description is dropped.
      if (tab === "destination") { row.Description = cleanDescription(row) || null; if (row.DestinationKind === KIND.DESTINATION) row.ParentDestinationID = null; row.Country = row.Country || "Philippines"; }
      // The database records who changed what, including price changes (migration 0010).
      const saved = form.id ? Object.assign(d[tab].find((r) => r[E.pk] === form.id), row) : insert(d, tab, row);
      // Feature tags: unconfirmed ones come from datasets, confirmed ones were checked by an admin.
      const id = saved[E.pk], kind = TARGET[tab], have = (d.listing_attribute || []).filter((a) => a.TargetType === kind && Number(a.TargetID) === Number(id));
      if (d.listing_attribute) {
        d.listing_attribute = d.listing_attribute.filter((a) => !(a.TargetType === kind && Number(a.TargetID) === Number(id) && !form.tags[a.AttributeCode]));
        Object.entries(form.tags).forEach(([code, st]) => {
          const cur = have.find((a) => a.AttributeCode === code);
          if (cur) { if (cur.VerificationStatus !== st) Object.assign(d.listing_attribute.find((a) => a.AttributeID === cur.AttributeID), { VerificationStatus: st, Source: st === "Verified" ? "Checked by an administrator" : cur.Source }); }
          else insert(d, "listing_attribute", { TargetType: kind, TargetID: id, AttributeCode: code, VerificationStatus: st, Source: st === "Verified" ? "Checked by an administrator" : "Added by an administrator, not yet checked", CreatedAt: new Date().toISOString() });
        });
      }
    });
    setBusy(false); if (error) return setFail(error);
    setForm(null); toast("Saved");
  };
  const archive = async (r) => { const was = r[E.status]; const to = was === "Archived" ? (tab === "destination" ? "Active" : "Available") : "Archived"; const error = await persist((d) => { d[tab].find((x) => x[E.pk] === r[E.pk])[E.status] = to; }); toast(error || (to === "Archived" ? "Archived (hidden from itineraries)" : "Restored")); };
  const remove = async () => {
    const r = del; setBusy(true); setFail("");
    const error = await persist((d) => {
      if (tab === "destination") ["activity", "accommodation", "meal_option", "transport_option"].forEach((t) => (d[t] = d[t].filter((x) => x.DestinationID !== r.DestinationID)));
      d[tab] = d[tab].filter((x) => x[E.pk] !== r[E.pk]);
    });
    setBusy(false); if (error) return setFail(error);
    setDel(null); toast("Deleted");
  };
  const upload = async (file) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) return setFail("Use a JPG, PNG or WebP image up to 5 MB.");
    setBusy(true); setFail("");
    const path = `${crypto.randomUUID()}.${file.type.split("/")[1]}`;
    const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, file, { contentType: file.type });
    setBusy(false); if (error) return setFail(`Upload failed: ${error.message}`);
    const url = supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
    setForm((f) => f && { ...f, v: { ...f.v, ImageURL: url } });
  };
  const num = (x) => (x === "" || x == null || isNaN(+x) ? null : +x);
  const picked = form && num(form.v.Latitude) != null && num(form.v.Longitude) != null && Math.abs(form.v.Latitude) <= 90 ? [+form.v.Latitude, +form.v.Longitude] : null;
  const fmtPeso = (n) => "₱" + Number(n).toLocaleString("en-PH");
  const show = (r, c) => (c === "ActivityCost" || c === "PricePerNight" || c === "Price" || c === "Fare" ? priceText(r, kindOf, fmtPeso, db.system_rule) : r[c]);
  // What travelers get from this row, with the reason when they don't (QA review 3.4 and 6.2).
  const shownToTravelers = (r) => {
    if (tab === "destination") {
      const why = travelerCatalog(db).hidden.get(`destination:${r.DestinationID}`);
      if (why) return `Hidden: ${why}`;
      return isMain(r) ? "Destination" : `Place in ${place(db, r.ParentDestinationID)?.DestinationName || "no destination yet"}`;
    }
    const why = notPlannableReason(db, r, kindOf);
    return why ? (why === "Unavailable" || why === "Price not listed" ? `Shown, not planned: ${why.toLowerCase()}` : `Hidden: ${why.toLowerCase()}`) : "Shown and planned";
  };
  // Data checks: records the planner skips until an admin fixes them.
  const issues = [];
  const live = (r) => r.AvailabilityStatus !== "Archived";
  db.accommodation.filter(live).forEach((r) => { if (!isLodging(r)) issues.push([r.AccommodationName, "looks like an activity but is filed under Stays"]); if (!hasPrice(r, "lodging")) issues.push([r.AccommodationName, "has no price"]); });
  db.activity.filter(live).forEach((r) => { if (!hasPrice(r, "activity")) issues.push([r.ActivityName, "has no price"]); if (!r.OpeningTime || !r.ClosingTime) issues.push([r.ActivityName, "has no opening hours"]); });
  db.meal_option.filter(live).forEach((r) => { if (!hasPrice(r, "meal")) issues.push([r.MealName, "has no price"]); });
  [["activity", "ActivityName"], ["accommodation", "AccommodationName"], ["meal_option", "MealName"]].forEach(([t, n]) => { const keep = new Set(dedupe(db[t].filter(live), n)); db[t].filter(live).forEach((r) => { if (!keep.has(r)) issues.push([r[n], "looks like a duplicate"]); }); });
  db.destination.filter((d) => d.Status !== "Archived" && (d.Latitude == null || d.Longitude == null)).forEach((d) => issues.push([d.DestinationName, "has no map location"]));

  return (
    <AdminShell active="Catalog">
      <div className="max-w-[1200px] flex flex-col gap-4">
        <div className="flex justify-between items-center flex-wrap gap-3"><div><h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Travel master data</h1><div className="text-tx2">Add, edit or archive catalog records. Changes feed the itinerary generator immediately.</div></div><button className="btn-p" onClick={() => open(null)}>+ Add record</button></div>
        {issues.length > 0 && <details className="note note-w"><summary className="cursor-pointer font-semibold">{issues.length} {issues.length === 1 ? "record needs" : "records need"} a data check. Travelers won&apos;t see {issues.length === 1 ? "it" : "them"} in plans until fixed.</summary><ul className="mt-2 list-disc pl-5 text-sm">{issues.slice(0, 30).map(([n, why], i) => <li key={i}><b>{n}</b> {why}</li>)}</ul></details>}
        <div className="flex gap-2 flex-wrap">{Object.entries(ENT).map(([k, e]) => <button key={k} className={`chip ${tab === k ? "chip-on" : ""}`} onClick={() => { setTab(k); resetF(); }}>{e.label} <span className="opacity-70 font-normal">{db[k].length}</span></button>)}</div>
        <div className="box !p-4 flex flex-col gap-3">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr]">
            <SearchBox value={q} onChange={setQ} placeholder={`Search ${E.label.toLowerCase()}...`} />
            <Select label="Region" value={fRegion} onChange={setFRegion} options={[["All", "All regions"], ...regionOpts.map((r) => [r, r])]} />
            {tab !== "destination" ? <Select label="Data status" value={fData} onChange={setFData} options={[["All", "Any data status"], ...DS.map((d) => [d, d])]} /> : <span />}
          </div>
          <Chips small label="Status" options={[["All", "All", baseRows.length], ...statusOpts.map((x) => [x, x, baseRows.filter((r) => r[E.status] === x).length])]} value={fStatus} onChange={setFStatus} />
          <ActiveFilters pills={fPills} onClearAll={resetF} count={rows.length} noun="record" />
        </div>
        {tab === "destination" && <MapView numbered={false} stops={rows.filter((r) => r.Status !== "Archived").map((r) => ({ id: r.DestinationID, lat: r.Latitude, lng: r.Longitude, name: r.DestinationName }))} onSelect={(s) => open(db.destination.find((d) => d.DestinationID === s.id))} className="h-[320px] rounded-[20px] overflow-hidden border border-bd shrink-0" />}
        <div className="box !p-0 overflow-auto shrink-0"><table className="w-full"><thead><tr>{tab !== "transport_option" && <th className="th">Photo</th>}{E.cols.map((c) => <th key={c} className="th">{c.replace(/([A-Z])/g, " $1").trim()}</th>)}{tab !== "destination" && <th className="th">Location</th>}<th className="th">Travelers see</th><th className="th" /></tr></thead>
          <tbody>{rows.map((r) => <tr key={r[E.pk]} className={r[E.status] === "Archived" ? "opacity-50" : ""}>{tab !== "transport_option" && <td className="td"><Thumb src={[r.ImageURL, place(db, r.DestinationID)?.ImageURL]} alt="" size={40} icon={tab === "accommodation" ? "Stay" : tab === "meal_option" ? "Culinary" : "Map"} /></td>}{E.cols.map((c) => <td key={c} className="td">{show(r, c)}</td>)}{tab !== "destination" && <td className="td">{place(db, r.DestinationID)?.DestinationName}</td>}<td className="td">{shownToTravelers(r)}</td><td className="td whitespace-nowrap text-right"><button className="btn-sm mr-2" onClick={() => open(r)}>Edit</button><button className="btn-sm" onClick={() => archive(r)}>{r[E.status] === "Archived" ? "Restore" : "Archive"}</button><button className="btn-sm ml-2 text-df" onClick={() => { setFail(""); setDel(r); }}>Delete</button></td></tr>)}</tbody></table>
          {!rows.length && <div className="p-5 text-tx2">{db[tab].length ? <>No records match these filters. <button className="text-br font-medium hover:underline" onClick={resetF}>Clear filters</button></> : "No records yet."}</div>}</div>
      </div>
      {form && <Modal onClose={() => setForm(null)} wide><h2 className="text-[22px] font-semibold">{form.id ? "Edit" : "Add"} {E.label.toLowerCase()}</h2>
        <div className="grid sm:grid-cols-2 gap-x-3">{E.fields.map(([k, l, t]) => <div key={k} className={t === "check" || t === "image" || t === "stops" ? "sm:col-span-2" : ""}>{t === "check" ? <label className="flex gap-2 items-center mt-4"><input type="checkbox" checked={!!form.v[k]} onChange={(e) => setForm({ ...form, v: { ...form.v, [k]: e.target.checked } })} />{l}</label> :
          t === "stops" ? <Field label={l}><div className="flex flex-wrap gap-2">{!form.v.DestinationID && <div className="lab text-tx2">Pick the main destination first.</div>}{form.v.DestinationID && places.filter((p) => p.Region === place(db, +form.v.DestinationID)?.Region && !isMain(p)).map((p) => { const cur = String(form.v[k] || "").split(",").filter(Boolean), id = String(p.DestinationID), on = cur.includes(id); return <button type="button" key={id} className={`chip ${on ? "chip-on" : ""}`} onClick={() => setForm({ ...form, v: { ...form.v, [k]: (on ? cur.filter((x) => x !== id) : [...cur, id]).join(",") } })}>{p.DestinationName}</button>; })}</div></Field> :
          t === "image" ? <div><Field label="Image: upload a file (JPG, PNG, WebP, max 5 MB)"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => upload(e.target.files[0])} /></Field><Field label="or paste an image address" error={err[k]}><input className="input" value={form.v[k] ?? ""} placeholder="https://" onChange={(e) => setForm({ ...form, v: { ...form.v, [k]: e.target.value } })} /></Field>{form.v[k] && <div className="flex gap-3 items-end mt-2"><Img src={form.v[k]} alt="Preview" className="h-24 w-32 rounded-xl object-cover" /><button type="button" className="btn-sm" onClick={() => setForm({ ...form, v: { ...form.v, [k]: "" } })}>Remove image</button></div>}</div> :
          <Field label={l} error={err[k]}>{Array.isArray(t) ? <select className="input" value={form.v[k]} onChange={(e) => setForm({ ...form, v: { ...form.v, [k]: e.target.value } })}>{t.map((o) => <option key={optVal(o)} value={optVal(o)}>{optLabel(o)}</option>)}</select>
            : t === "parent" ? <select className="input" disabled={form.v.DestinationKind !== KIND.PLACE} value={form.v.DestinationKind === KIND.PLACE ? form.v[k] ?? "" : ""} onChange={(e) => setForm({ ...form, v: { ...form.v, [k]: e.target.value } })}><option value="">{form.v.DestinationKind === KIND.PLACE ? "Select…" : "Not needed for a destination"}</option>{mains.filter((d) => d.DestinationID !== form.id).map((d) => <option key={d.DestinationID} value={d.DestinationID}>{d.DestinationName}</option>)}</select>
            : t === "place" || t === "main" ? <select className="input" value={form.v[k]} onChange={(e) => setForm({ ...form, v: { ...form.v, [k]: e.target.value } })}><option value="">Select…</option>{(t === "main" ? mains : places).map((d) => <option key={d.DestinationID} value={d.DestinationID}>{d.DestinationName}</option>)}</select>
            : <input className={`input ${err[k] ? "border-df" : ""}`} type={t === "number" ? "number" : t === "time" ? "time" : "text"} step={t === "number" ? "any" : undefined} value={form.v[k] ?? ""} onChange={(e) => setForm({ ...form, v: { ...form.v, [k]: e.target.value } })} />}</Field>}</div>)}</div>
        <div className="mt-4"><b>Features</b><p className="lab text-tx2">Tap once for unconfirmed, twice for confirmed, three times to remove. Travelers see unconfirmed tags marked as unconfirmed, and can filter to confirmed ones only. Price level, category and dietary tags come from the fields above.</p>
          {ATTRIBUTE_GROUPS.map((g) => [g, STORED_CODES.filter((c) => ATTRIBUTES[c].group === g && !["heritage", "culinary", "nature", "coastal"].includes(c) && !(tab === "meal_option" && g === "Dietary"))]).filter(([, l]) => l.length).map(([g, l]) => <div key={g} className="mt-2"><div className="lab text-tx2">{g}</div><div className="flex flex-wrap gap-1.5 mt-1">{l.map((c) => { const st = form.tags[c] || ""; return <button type="button" key={c} onClick={() => { const n = NEXT_TAG[st], t = { ...form.tags }; if (n) t[c] = n; else delete t[c]; setForm({ ...form, tags: t }); }} className={`chip ${st === "Verified" ? "chip-on" : st ? "border-dashed" : ""}`}>{ATTRIBUTES[c].label}{st ? ` · ${st === "Verified" ? "confirmed" : "unconfirmed"}` : ""}</button>; })}</div></div>)}
        </div>
        {tab === "destination" && <><div className="lab text-tx2 mt-4 mb-1">Click the map (or drag the ✓ pin) to set coordinates.</div><MapView picked={picked} center={picked} onPick={(p) => setForm((f) => ({ ...f, v: { ...f.v, Latitude: p.lat, Longitude: p.lng } }))} className="h-[300px] rounded-2xl overflow-hidden border border-bd" /></>}
        {fail && <div className="note note-w" role="alert">{fail}</div>}
        <Ends><button className="btn" onClick={() => setForm(null)}>Cancel</button><button className="btn-p" disabled={busy} onClick={save}>{busy ? "Please wait…" : "Save"}</button></Ends></Modal>}
      {del && <Modal onClose={() => setDel(null)}><h2 className="text-[22px] font-semibold">Delete permanently?</h2><p className="text-tx2">{del[E.name]} will be removed{tab === "destination" ? ", together with its activities, stays, meals and fares" : ""}. Records used by saved itineraries can only be archived.</p>{fail && <div className="note note-w" role="alert">{fail}</div>}<Ends><button className="btn" onClick={() => setDel(null)}>Cancel</button><button className="btn-p" disabled={busy} onClick={remove}>Delete</button></Ends></Modal>}
    </AdminShell>
  );
}
