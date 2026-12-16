"use client";
import { useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import MapView from "@/components/MapView";
import DestinationModal from "@/components/DestinationModal";
import { Thumb } from "@/components/ui";
import { ActiveFilters, Chips, SearchBox, Select } from "@/components/Filters";
import { useApp } from "@/components/Providers";
import { isMain } from "@/lib/engine";

export default function MapPage() {
  const { db } = useApp();
  const [q, setQ] = useState("");
  const [region, setRegion] = useState("All");
  const [kind, setKind] = useState("All"), [cover, setCover] = useState("All"), [access, setAccess] = useState("All");
  const [sel, setSel] = useState(null);
  const [focus, setFocus] = useState(null);
  const [focusedId, setFocusedId] = useState(null);

  if (!db) return null;

  const all = db.destination.filter((d) => d.Status !== "Archived");
  const regions = ["All", ...[...new Set(all.map((d) => d.Region).filter(Boolean))].sort()];
  const s = q.trim().toLowerCase();
  const byOthers = (d, skip) =>
    (region === "All" || d.Region === region) &&
    (!s || `${d.DestinationName} ${d.City} ${d.Region} ${d.Description}`.toLowerCase().includes(s)) &&
    (skip === "kind" || kind === "All" || (kind === "Main" ? isMain(d) : !isMain(d))) &&
    (skip === "cover" || cover === "All" || (cover === "Full" ? d.Status !== "Limited" : d.Status === "Limited")) &&
    (access === "All" || (d.Accessibility || "Road") === access);
  const list = all.filter((d) => byOthers(d));
  const nKind = (k) => all.filter((d) => byOthers(d, "kind") && (k === "All" || (k === "Main" ? isMain(d) : !isMain(d)))).length;
  const nCover = (k) => all.filter((d) => byOthers(d, "cover") && (k === "All" || (k === "Full" ? d.Status !== "Limited" : d.Status === "Limited"))).length;
  const reset = () => { setQ(""); setRegion("All"); setKind("All"); setCover("All"); setAccess("All"); };
  const pills = [
    q && { key: "q", label: `“${q.trim()}”`, clear: () => setQ("") },
    region !== "All" && { key: "r", label: region, clear: () => setRegion("All") },
    kind !== "All" && { key: "k", label: kind === "Main" ? "Main destinations" : "Spots & attractions", clear: () => setKind("All") },
    cover !== "All" && { key: "c", label: cover === "Full" ? "Full guide" : "Map only", clear: () => setCover("All") },
    access !== "All" && { key: "a", label: `${access} access`, clear: () => setAccess("All") },
  ].filter(Boolean);
  const stops = list.map((d) => ({ id: d.DestinationID, lat: d.Latitude, lng: d.Longitude, name: d.DestinationName }));
  const chosen = sel && all.find((d) => d.DestinationID === sel);
  const preview = focusedId && list.find((d) => d.DestinationID === focusedId);

  const selectCard = (d) => {
    setFocusedId(d.DestinationID);
    if (d.Latitude != null && d.Longitude != null) {
      setFocus([d.Latitude, d.Longitude]);
    }
  };

  return (
    <Shell active="Map">
      <div className="flex-1 flex flex-col min-h-0 overflow-auto">
        <div className="px-4 md:px-8 py-4 border-b border-bd bg-card">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Destinations &amp; map</h1>
              <p className="text-tx2">Select any pin or destination card to preview details or open its full guide.</p>
            </div>
            <Link href="/search" className="btn">Browse full catalog →</Link>
          </div>
          <div className="grid gap-2 mt-3 sm:grid-cols-[minmax(0,320px)_200px_200px]">
            <SearchBox value={q} onChange={setQ} placeholder="Search destinations..." />
            <Select label="Region" value={region} onChange={setRegion} options={regions.map((r) => [r, r === "All" ? "All regions" : r])} />
            <Select label="Access" value={access} onChange={setAccess} options={[["All", "Any access"], ["Road", "Road access"], ["Boat", "Boat access"]]} />
          </div>
          <div className="flex gap-x-5 gap-y-2 flex-wrap mt-3">
            <Chips small label="Show" options={[["All", "Everything", nKind("All")], ["Main", "Main destinations", nKind("Main")], ["Spots", "Spots & attractions", nKind("Spots")]]} value={kind} onChange={setKind} />
            <Chips small label="Coverage" options={[["All", "Any", nCover("All")], ["Full", "Full guide", nCover("Full")], ["Limited", "Map only", nCover("Limited")]]} value={cover} onChange={setCover} />
          </div>
          <div className="mt-2"><ActiveFilters pills={pills} onClearAll={reset} count={list.length} noun="destination" /></div>
        </div>

        <div className="flex-1 flex flex-col lg:flex-row-reverse min-h-0">
          <div className="relative h-[360px] shrink-0 lg:h-auto lg:flex-1">
            <MapView
              stops={stops}
              numbered={false}
              focus={focus}
              onSelect={(x) => {
                setFocusedId(x.id);
                setSel(x.id);
              }}
              className="w-full h-full"
            />
            {preview && !chosen && (
              <div className="fx-glass fx-frame-enter absolute bottom-4 left-4 right-4 sm:right-auto sm:w-[340px] z-[500] border border-bd rounded-2xl p-3.5 shadow-lg flex items-center gap-3">
                <Thumb src={preview.ImageURL} alt={preview.DestinationName} size={52} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{preview.DestinationName}</div>
                  <div className="lab text-tx2 truncate">{[preview.City, preview.Region].filter(Boolean).join(" · ")}</div>
                  <div className="flex items-center gap-3 mt-1">
                    <button
                      type="button"
                      onClick={() => setSel(preview.DestinationID)}
                      className="text-br font-medium text-xs hover:underline"
                    >
                      Quick view
                    </button>
                    <Link
                      href={`/destinations/${preview.DestinationID}`}
                      className="text-tx font-semibold text-xs hover:underline"
                    >
                      Full guide →
                    </Link>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss preview"
                  onClick={() => setFocusedId(null)}
                  className="text-tx2 hover:text-tx self-start text-sm"
                >
                  ✕
                </button>
              </div>
            )}
          </div>

          <div className="lg:w-[380px] lg:overflow-auto p-4 flex flex-col gap-2.5 bg-bg">
            {list.map((d) => {
              const isFocused = focusedId === d.DestinationID;
              return (
                <div
                  key={d.DestinationID}
                  onClick={() => selectCard(d)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && selectCard(d)}
                  className={`flex items-center gap-3 bg-white border rounded-2xl p-2.5 cursor-pointer transition-all ${
                    isFocused ? "border-tx shadow-sm" : "border-bd hover:border-tx/30"
                  }`}
                >
                  <Thumb src={d.ImageURL} alt={d.DestinationName} />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{d.DestinationName}</div>
                    <div className="lab text-tx2 truncate">
                      {d.City || d.Region}
                      {isMain(d) ? " · main destination" : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSel(d.DestinationID);
                      }}
                      className="btn-sm"
                    >
                      Info
                    </button>
                  </div>
                </div>
              );
            })}
            {!list.length && <div className="note">No destinations match. <button className="text-br font-medium hover:underline" onClick={reset}>Clear filters</button></div>}
          </div>
        </div>
      </div>
      {chosen && <DestinationModal d={chosen} onClose={() => setSel(null)} />}
    </Shell>
  );
}
