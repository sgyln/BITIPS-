// Process 9.0: schedule + route overview + expense breakdown -> PDF (+ PDF_REPORT record).
import { dateRange, fT, pesoPdf, viewTrip, fD } from "@/lib/engine";

export async function buildItineraryPdf(db, itId, size = "a4") {
  const { jsPDF } = await import("jspdf"), v = viewTrip(db, itId), d = new jsPDF({ unit: "pt", format: size.toLowerCase() });
  const H = d.internal.pageSize.getHeight(), rate = v.budget.ExchangeRate || 1, cur = v.budget.DisplayCurrency;
  let y = 56;
  const ln = (t, z = 11, b = false, g = 16, x = 56) => { if (y > H - 56) { d.addPage(); y = 56; } d.setFont("helvetica", b ? "bold" : "normal"); d.setFontSize(z); for(const line of d.splitTextToSize(String(t),d.internal.pageSize.getWidth()-x-50)){if(y>H-56){d.addPage();y=56;}d.text(line,x,y);y+=g;} };
  const T = v.totals;
  ln(v.it.ItineraryName, 22, true, 28);
  ln(`${dateRange(v.it.StartDate, v.it.EndDate)} | ${v.it.NumberOfTravelers} traveler${v.it.NumberOfTravelers === 1 ? "" : "s"} | ${v.destinations.join(" > ")} | Origin: ${v.it.Origin}`, 10, false, 24);
  v.days.forEach((day, i) => {
    ln(`Day ${i + 1} - ${day.date}: ${day.targetLabels.join(" > ")}`, 14, true, 20);
    day.routeStops.forEach((s,k) => {
      const g = day.legs.find((l) => l.to === k);
      if (g) ln(g.same ? "   > Same location (no fare)" : `   > ${g.mode||"Mode not chosen"}: ${g.km==null?"distance unverified":g.km.toFixed(1)+" km"}, ${g.mins==null?"duration unverified":"~"+fD(g.mins)}, ${g.known?pesoPdf(g.cost):"fare not included"}${g.partial?" (terminal fare only)":""}`, 9, false, 14, 70);
      ln(`${k+1}. ${s.role === "start" ? "Depart lodging" : s.role === "previous" ? "Previous day stop" : s.role === "return" ? "Arrive lodging" : fT(s.item.StartTime)}  ${s.name}`, 11, false, 16, 70);
    });
    if (day.stay) ln(`Lodging: ${day.stay.row.AccommodationName} - ${pesoPdf(day.stay.item.EstimatedCost)}`, 10, false, 16, 70);
    y += 8;
  });
  ln("Route overview", 14, true, 20);
  v.days.forEach((day) => day.legs.forEach((g) => ln(`${day.date}: ${g.from+1} -> ${g.to+1}: ${g.km == null ? "route unavailable" : g.km + " km, ~" + g.mins + " min"}`, 10, false, 14, 70)));
  if (T.unknownLegs || T.unknownItems) ln("Totals exclude unknown fares, last-mile costs and unpriced listings.", 10, true);
  y += 8; ln("Expense breakdown", 14, true, 20);
  [["Transportation", T.transport], ["Lodging", T.lodging], ["Meals", T.meals], ["Activities", T.activities], ["Total (estimated)", T.sum], ["Budget", v.budget.TotalBudget], ["Set aside for extras", T.contingency]].forEach(([a, b]) => ln(`${a}: ${pesoPdf(b)}`, 11, a === "Total (estimated)", 16, 70));
  ln(T.deficit > 0 ? `Over budget by ${pesoPdf(T.deficit)}` : `Within budget (${pesoPdf(-T.deficit)} remaining)`, 11, true, 16, 70);
  if (cur !== "PHP") ln(`Display currency ${cur} at snapshot rate ${rate} (amounts above are PHP).`, 9, false, 16, 70);
  return { doc: d, name: (v.it.ItineraryName.replace(/[^\w\- ]/g, "").trim().replace(/\s+/g, "-") || "itinerary") + ".pdf" };
}
