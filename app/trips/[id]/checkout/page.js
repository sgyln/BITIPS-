"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import { Field } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { friendly } from "@/lib/db";
import { supabase } from "@/lib/supabase";
import { IDF, dateRange, hasPrice, itemsOf, kindOf, nameOf, rowOf, viewTrip } from "@/lib/engine";
import { queryProvider } from "@/lib/provider";

// Sandbox checkout. The database function pay_itinerary re-prices the trip from the catalog, accepts only
// tok_test_ tokens and records the booking, transaction and expenses. No money moves.
const METHODS = [["GCash", "Mock GCash"], ["Maya", "Mock Maya"], ["Card", "Test card"]];

export default function CheckoutPage() {
  const { id } = useParams(), itId = Number(id), r = useRouter();
  const { db, user, flush, reload, toast, failPayment, failProvider } = useApp();
  const [method, setMethod] = useState("GCash"), [token, setToken] = useState("tok_test_demo"), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const inFlight = useRef(false); // blocks double clicks before React re-renders
  const v = viewTrip(db, itId);

  if (!v || v.it.UserID !== user.UserID || v.it.Status === "Deleted") {
    return <Shell active="Trips" title="Checkout"><main className="p-8"><div className="box max-w-[520px]"><h1 className="text-[22px] font-semibold">Trip not found</h1><p className="text-tx2 mt-1">It may have been deleted.</p><Link href="/trips" className="btn-p inline-flex items-center mt-4">Back to My Trips</Link></div></main></Shell>;
  }
  if (v.it.Status === "Booked") {
    return <Shell active="Trips" title="Checkout"><main className="p-8"><div className="box max-w-[520px]"><h1 className="text-[22px] font-semibold">This trip is already booked</h1><p className="text-tx2 mt-1">You can view the receipt any time.</p><Link href={`/trips/${itId}/receipt`} className="btn-p inline-flex items-center mt-4">View receipt</Link></div></main></Shell>;
  }

  const total = v.totals.sum;
  // Items with no confirmed price can't be charged correctly, so they must be swapped or removed first.
  const items = itemsOf(db, itId).map((i) => ({ i, k: kindOf(i), row: rowOf(db, i) }));
  const unpriced = items.filter((x) => x.k !== "transport" && (!x.row || !hasPrice(x.row, x.k)));
  const nm = (x) => (x.row ? nameOf(x.row, x.k) : "A removed listing");
  // Last-minute provider check: anything that became Unavailable since planning blocks payment.
  const precheck = async () => {
    const refs = items.filter((x) => x.row && x.k !== "transport" && x.k !== "meal").map((x) => ({ type: x.k, id: x.i[IDF[x.k]], date: x.i.ItemDate }));
    if (!refs.length) return null;
    const q = await queryProvider(refs, { outage: failProvider?.current });
    if (!q.live) return null; // provider down: the server still re-prices from the catalog
    const gone = q.results.filter((x) => x.status === "Unavailable").map((x) => items.find((y) => y.k === x.type && y.i[IDF[y.k]] === x.id && y.i.ItemDate === x.date)).filter(Boolean);
    return gone.length ? `${[...new Set(gone.map(nm))].join(", ")} ${gone.length === 1 ? "is" : "are"} no longer available. Swap ${gone.length === 1 ? "it" : "them"} on your trip, then come back to book.` : null;
  };
  const pay = async (e) => {
    e.preventDefault();
    if (inFlight.current) return;
    if (unpriced.length) { setErr(`${unpriced.map(nm).join(", ")} ${unpriced.length === 1 ? "has" : "have"} no confirmed price. Swap or remove ${unpriced.length === 1 ? "it" : "them"} before booking.`); return; }
    if (!token.trim()) { setErr("Enter a sandbox test token (it starts with tok_test_)."); return; }
    inFlight.current = true; setBusy(true); setErr("");
    try {
      const blocked = await precheck();
      if (blocked) { setErr(blocked); return; }
      await flush(); // make sure every pending itinerary edit is saved before the server prices the trip
      const tok = failPayment.current ? `${token.trim()}_declined` : token.trim();
      const { data, error } = await supabase.rpc("pay_itinerary", { p_itinerary: itId, p_method: method, p_token: tok });
      if (error) { setErr(friendly(error)); return; }
      await reload();
      if (data?.status === "Success") { toast(data.message || "Simulated approval. No funds moved."); r.push(`/trips/${itId}/receipt`); }
      else setErr(`${data?.message || "Simulated decline. No funds moved."} You can try again.`);
    } catch (x) {
      setErr(friendly(x) || "Couldn't reach the payment service. Check your connection and try again.");
    } finally {
      inFlight.current = false; setBusy(false);
    }
  };

  return (
    <Shell active="Trips" title="Checkout">
      <main className="flex-1 overflow-auto p-4 md:p-8">
        <div className="max-w-[520px] mx-auto">
          <Link href={`/trips/${itId}`} className="text-br text-sm font-medium hover:underline">← Back to trip</Link>
          <h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px] mt-2">Book your trip</h1>
          <p className="text-tx2">{v.it.ItineraryName} · {v.dest.DestinationName} · {dateRange(v.it.StartDate, v.it.EndDate)}</p>

          <form onSubmit={pay} noValidate className="box mt-5">
            <div className="flex justify-between items-baseline"><span className="text-tx2">Total</span><b className="text-2xl">{v.fmt(total)}</b></div>
            {unpriced.length > 0 && <p className="note note-w">{unpriced.map(nm).join(", ")} {unpriced.length === 1 ? "has" : "have"} no confirmed price yet. <Link href={`/trips/${itId}`} className="underline">Swap or remove {unpriced.length === 1 ? "it" : "them"}</Link> to book.</p>}
            {v.totals.deficit > 0 && <p className="note note-w">This is {v.fmt(v.totals.deficit)} over your budget. You can still book, or go back and adjust the plan.</p>}

            <fieldset className="mt-4">
              <legend className="lab text-tx2 mb-1.5">Payment method</legend>
              <div role="radiogroup" className="grid grid-cols-3 gap-2">
                {METHODS.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={method === k} onClick={() => setMethod(k)} className={`rounded-xl border p-3 font-semibold ${method === k ? "border-tx bg-bg2" : "border-fd hover:border-tx/40"}`}>{l}</button>)}
              </div>
            </fieldset>
            <Field label="Sandbox test token" error={err && !token.trim() ? err : null}>
              <input className="input font-mono" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" spellCheck={false} />
            </Field>
            <p className="lab text-tx2 mt-1">Test tokens start with tok_test_. End one with _declined to simulate a failed payment.</p>

            {err && token.trim() && <div role="alert" className="note note-w">{err}</div>}
            <button className="btn-p w-full mt-5" disabled={busy}>{busy ? "Processing…" : `Pay ${v.fmt(total)} (simulated)`}</button>
            <p className="lab text-tx2 text-center mt-3">Simulation only. No money moves and nothing is actually booked.</p>
          </form>
        </div>
      </main>
    </Shell>
  );
}
