"use client";
import { useState } from "react";
import Shell from "@/components/Shell";
import MapView from "@/components/MapView";
import DestinationModal from "@/components/DestinationModal";
import { Thumb } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { isMain } from "@/lib/engine";

export default function MapPage() {
  const { db } = useApp();
  const [q, setQ] = useState(""), [region, setRegion] = useState("All"), [sel, setSel] = useState(null), [focus, setFocus] = useState(null);
  const all = db.destination.filter((d) => d.Status !== "Archived");
  const regions = ["All", ...[...new Set(all.map((d) => d.Region))].sort()];
  const s = q.trim().toLowerCase();
  const list = all.filter((d) => (region === "All" || d.Region === region) && (!s || `${d.DestinationName} ${d.City} ${d.Region} ${d.Description}`.toLowerCase().includes(s)));
  const stops = list.map((d) => ({ id: d.DestinationID, lat: d.Latitude, lng: d.Longitude, name: d.DestinationName }));
  const chosen = sel && all.find((d) => d.DestinationID === sel);
  return (
    <Shell active="Explore">
      <div className="flex-1 flex flex-col min-h-0 overflow-auto">
        <div className="px-4 md:px-8 py-4"><h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Destinations &amp; map</h1><p className="text-tx2">Search and filter saved destinations. Select a pin or a card for details.</p>
          <div className="flex gap-2 flex-wrap mt-3"><input className="input !h-10 !max-w-[320px]" placeholder="Search destinations" value={q} onChange={(e) => setQ(e.target.value)} /><select className="input !h-10 !w-[200px]" aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value)}>{regions.map((r) => <option key={r} value={r}>{r === "All" ? "All regions" : r}</option>)}</select><span className="self-center text-tx2">{list.length} destination{list.length === 1 ? "" : "s"}</span></div></div>
        <div className="flex-1 flex flex-col lg:flex-row-reverse min-h-0">
          <MapView stops={stops} numbered={false} focus={focus} onSelect={(x) => setSel(x.id)} className="h-[360px] shrink-0 lg:h-auto lg:flex-1" />
          <div className="lg:w-[360px] lg:overflow-auto p-4 flex flex-col gap-2">
            {list.map((d) => (
              <div key={d.DestinationID} className="flex items-center gap-3 bg-white border border-bd rounded-2xl p-2.5">
                <Thumb src={d.ImageURL} alt={d.DestinationName} />
                <button className="flex-1 min-w-0 text-left" onClick={() => setFocus([d.Latitude, d.Longitude])}><div className="font-semibold truncate">{d.DestinationName}</div><div className="lab text-tx2">{d.City || d.Region}{isMain(d) ? " · main destination" : ""}</div></button>
                <button className="text-br font-medium whitespace-nowrap" onClick={() => setSel(d.DestinationID)}>Details</button>
              </div>))}
            {!list.length && <div className="note">No destinations match.</div>}
          </div>
        </div>
      </div>
      {chosen && <DestinationModal d={chosen} onClose={() => setSel(null)} />}
    </Shell>
  );
}
