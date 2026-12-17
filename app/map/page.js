"use client";
import { useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import MapView from "@/components/MapView";
import DestinationModal from "@/components/DestinationModal";
import { Thumb, onActivate } from "@/components/ui";
import { Chips, FilterBar, SearchBox, Select } from "@/components/Filters";
import { useApp } from "@/components/Providers";
import { travelerCatalog,destinationFor } from "@/lib/catalog";
import { targetMatches,destKey } from "@/lib/day-destinations";
import { hasCoordinates,isMain } from "@/lib/engine";

export default function MapPage() {
  const { db } = useApp();
  const [q, setQ] = useState("");
  const [region, setRegion] = useState("All");
  const [kind, setKind] = useState("All"), [cover, setCover] = useState("All"), [access, setAccess] = useState("All");
  const [sel, setSel] = useState(null);
  const [focus, setFocus] = useState(null);
  const [focusedId, setFocusedId] = useState(null);

  if (!db) return null;

  const catalog=travelerCatalog(db),all=[...catalog.destinations,...catalog.places];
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
    cover !== "All" && { key: "c", label: cover === "Full" ? "Full guide" : "Limited catalog", clear: () => setCover("All") },
    access !== "All" && { key: "a", label: `${access} access`, clear: () => setAccess("All") },
  ].filter(Boolean);
  const hasXY=hasCoordinates;
  const preview = focusedId && list.find((d) => d.DestinationID === focusedId);
  // Picking a place scopes the map to that place and its own area, so unrelated pins don't crowd the view.
  const main=preview&&destinationFor(db,preview);
  const scoped=preview?list.filter(d=>d.DestinationID===preview.DestinationID||(main&&targetMatches(db,destKey(main.DestinationID),d))):list;
  const noXY = list.filter((d) => !hasXY(d)).length;
  const stops = scoped.filter(hasXY).map((d) => ({ id: d.DestinationID, lat: Number(d.Latitude), lng: Number(d.Longitude), name: d.DestinationName }));
  const chosen = sel && all.find((d) => d.DestinationID === sel);

  const selectCard = (d) => {
    setFocusedId(d.DestinationID);
    if (hasXY(d)) setFocus([Number(d.Latitude), Number(d.Longitude)]);
  };

  return (
    <Shell active="Map">
      <div className="flex-1 flex flex-col min-h-0 overflow-auto">
        <div className="px-4 md:px-8 py-4 border-b border-bd bg-card">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Map</h1>
              <p className="text-tx2">Tap a pin or a card to preview a place.</p>
            </div>
            <Link href="/search" className="btn-sm">List view</Link>
          </div>
          <div className="mt-3 max-w-[720px]">
            <FilterBar
              search={<SearchBox value={q} onChange={setQ} placeholder="Search destinations..." />}
              quick={<Chips small options={[["All", "Everything", nKind("All")], ["Main", "Main destinations", nKind("Main")], ["Spots", "Spots & attractions", nKind("Spots")]]} value={kind} onChange={setKind} />}
              advancedCount={[region, access, cover].filter((x) => x !== "All").length}
              pills={pills.filter((p) => p.key !== "q" && p.key !== "k")} onClearAll={reset}
            >
              <Select label="Region" value={region} onChange={setRegion} options={regions.map((r) => [r, r === "All" ? "All regions" : r])} />
              <Select label="Access" value={access} onChange={setAccess} options={[["All", "Any access"], ["Road", "Road access"], ["Boat", "Boat access"]]} />
              <Select label="Coverage" value={cover} onChange={setCover} options={[["All", "Any coverage"], ["Full", `Full guide (${nCover("Full")})`], ["Limited", `Limited catalog (${nCover("Limited")})`]]} />
            </FilterBar>
          </div>
        </div>

        <div className="flex-1 flex flex-col lg:flex-row-reverse min-h-0">
          <div className="relative h-[360px] shrink-0 lg:h-auto lg:flex-1">
            <MapView
              stops={stops}
              numbered={false}
              focus={focus}
              onSelect={(x) => {
                const d = list.find((y) => y.DestinationID === x.id);
                if (d) selectCard(d);
              }}
              className="w-full h-full"
            />
            {preview && (
              <div className="absolute top-16 left-3 z-[500] flex items-center gap-2 bg-white border border-bd rounded-full pl-3 pr-1 py-1 shadow text-[13px]">
                <span>Showing {main?.DestinationName || preview.City || preview.DestinationName} area · {stops.length} {stops.length === 1 ? "place" : "places"}</span>
                <button type="button" className="btn-sm !h-7" onClick={() => { setFocusedId(null); setFocus(null); }}>Show all</button>
              </div>
            )}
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
                  onKeyDown={onActivate(() => selectCard(d))}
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
            {noXY > 0 && <div className="lab text-tx2">{noXY} {noXY === 1 ? "place has" : "places have"} no map location yet, so {noXY === 1 ? "it is" : "they are"} listed here but not pinned.</div>}
            {!list.length && <div className="note">No destinations match. <button className="text-br font-medium hover:underline" onClick={reset}>Clear filters</button></div>}
          </div>
        </div>
      </div>
      {chosen && <DestinationModal d={chosen} onClose={() => setSel(null)} />}
    </Shell>
  );
}
