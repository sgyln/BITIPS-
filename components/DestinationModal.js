"use client";
import { Ends, Modal } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { activeActivities, mainDestinations } from "@/lib/engine";
import useStartPlan from "@/components/useStartPlan";
import ExtLink from "@/components/ExtLink";

export default function DestinationModal({ d, onClose }) {
  const { db, fmt } = useApp(), start = useStartPlan();
  const here = activeActivities(db).filter((a) => a.DestinationID === d.DestinationID);
  const main = mainDestinations(db).find((m) => m.Region === d.Region);
  return (
    <Modal onClose={onClose}>
      <h2 className="text-[22px] font-semibold">{d.DestinationName}</h2>
      <div className="lab text-tx2">{[d.City, d.Region, d.Country].filter(Boolean).join(" · ")}</div>
      {d.ImageURL && <img src={d.ImageURL} alt={d.DestinationName} className="w-full h-[220px] object-cover rounded-2xl mt-3" />}
      <p className="mt-3">{(d.Description || "").replace(/\s*\(main destination\)$/, "")}</p>
      {d.LinkURL && <div className="mb-2"><ExtLink url={d.LinkURL}>Visit website / page</ExtLink></div>}
      {[["Access", d.Accessibility], ["Status", d.Status], ["Coordinates", d.Latitude != null ? `${d.Latitude}, ${d.Longitude}` : "Not set"]].map(([a, b]) => <div key={a} className="row"><span className="text-tx2">{a}</span><b className="text-right">{b}</b></div>)}
      {here.length > 0 && <><b className="block mt-3">Activities here</b>{here.map((a) => <div key={a.ActivityID} className="row"><span><ExtLink url={a.LinkURL}>{a.ActivityName}</ExtLink></span><span>{a.ActivityCost ? fmt(a.ActivityCost) : "Free"}</span></div>)}</>}
      <Ends><button className="btn" onClick={onClose}>Close</button>{main && <button className="btn-p" onClick={() => start(main.DestinationID)}>Plan a trip here</button>}</Ends>
    </Modal>
  );
}
