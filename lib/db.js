// Data layer: loads the rows Row Level Security allows into memory, and turns in-memory edits into one atomic database write.
import { supabase } from "@/lib/supabase";

// Parent tables first: inserts/updates run in this order, deletes in reverse.
export const CORE_KEYS = ["user", "user_preference", "destination", "activity", "accommodation", "meal_option", "transport_option", "itinerary", "itinerary_item", "trip_budget", "expense", "availability", "booking", "transaction", "route", "pdf_report", "audit_log"];
export const EXT_KEYS = ["negros_occidental_lgu", "trip_day_preference", "trip_traveler", "traveler_preference", "traveler_invitation", "budget_category", "budget_threshold", "itinerary_feedback", "listing_verification_request", "feedback_action", "listing_attribute", "listing_review"];
export const KEYS = [...CORE_KEYS, ...EXT_KEYS];
export const PK = {
  user: "UserID", user_preference: "PreferenceID", audit_log: "AuditLogID", destination: "DestinationID", activity: "ActivityID", accommodation: "AccommodationID", meal_option: "MealID", transport_option: "TransportID", itinerary: "ItineraryID", itinerary_item: "ItineraryItemID", trip_budget: "BudgetID", expense: "ExpenseID", availability: "AvailabilityID", booking: "BookingID", transaction: "TransactionID", route: "RouteID", pdf_report: "ReportID",
  negros_occidental_lgu: "LguID", trip_day_preference: "DayPreferenceID", trip_traveler: "TravelerID", traveler_preference: "TravelerPreferenceID", traveler_invitation: "InvitationID", budget_category: "BudgetCategoryID", budget_threshold: "ThresholdID", itinerary_feedback: "FeedbackID", listing_verification_request: "VerificationRequestID", feedback_action: "ActionID", listing_attribute: "AttributeID", listing_review: "ReviewID",
};
const TABLE = (k) => (k === "user" ? "profiles" : k);
const TIMES = ["OpeningTime", "ClosingTime", "StartTime", "EndTime"];
export const now = () => new Date().toISOString();

// Time-ordered ids that stay below Number.MAX_SAFE_INTEGER and are unlikely to collide between users.
let last = 0;
const newId = () => (last = Math.max(last + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000)));

export function insert(db, t, row) {
  const r = { [PK[t]]: newId(), ...row };
  db[t].push(r);
  return r;
}
// itineraryId links the record to a trip so the traveler's trip history can show it.
export function audit(db, uid, type, desc, status = "Success", itineraryId = null) {
  insert(db, "audit_log", { UserID: uid, ActionType: type, ActionDescription: String(desc).slice(0, 500), ActionDateTime: now(), IPAddress: null, ActivityStatus: status, ...(itineraryId ? { ItineraryID: itineraryId } : {}) });
}

async function fetchAll(k, optional = false) {
  const out = [], size = 1000, newest = k === "audit_log";
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase.from(TABLE(k)).select("*").order(PK[k], { ascending: !newest }).range(from, from + size - 1);
    if (error) {
      if (optional && (error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message || ""))) return [];
      throw error;
    }
    out.push(...data);
    if (data.length < size || (newest && out.length >= 2000)) break;
  }
  out.forEach((r) => TIMES.forEach((c) => { if (r[c]) r[c] = r[c].slice(0, 5); }));
  return newest ? out.reverse() : out;
}
export async function loadDb() {
  const rows = await Promise.all([...CORE_KEYS.map((k) => fetchAll(k, false)), ...EXT_KEYS.map((k) => fetchAll(k, true))]);
  const db = Object.fromEntries(KEYS.map((k, i) => [k, rows[i]]));
  const { data, error } = await supabase.from("system_rule").select("rules").eq("id", 1).single();
  // Suspended accounts cannot read the rules; the caller signs them out.
  if (error && error.code !== "PGRST116") throw error;
  db.system_rule = data?.rules || null;
  return db;
}

export function diff(before, after, me) {
  const writes = [], deletes = [];
  KEYS.forEach((k) => {
    const pk = PK[k], t = TABLE(k), old = new Map(before[k].map((r) => [r[pk], r]));
    after[k].forEach((r) => {
      const o = old.get(r[pk]); old.delete(r[pk]);
      if (!o) { if (k === "availability") r.UserID = me; writes.push({ t, op: "insert", row: r }); }
      else if (JSON.stringify(o) !== JSON.stringify(r)) writes.push({ t, op: "update", id: r[pk], row: r });
    });
    deletes.unshift(...[...old.keys()].map((id) => ({ t, op: "delete", id })));
  });
  if (JSON.stringify(before.system_rule) !== JSON.stringify(after.system_rule)) writes.push({ t: "system_rule", op: "update", id: 1, row: { rules: after.system_rule } });
  return [...writes, ...deletes];
}
export const friendly = (e) => {
  if (!e) return null;
  if (e.code === "23503") return "This record is used by saved itineraries or other records. Archive it instead.";
  if (e.code === "23505") return "That record already exists.";
  if (e.code === "23514" || e.code === "22001" || e.code === "22P02") return "Some values are invalid. Check the form and try again.";
  if (e.code === "42501") return "You don't have permission to do that.";
  if (/fetch|network/i.test(e.message || "")) return "Can't reach the server. Check your connection.";
  return e.message || "Something went wrong.";
};
