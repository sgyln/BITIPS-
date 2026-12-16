"use client";
import { useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import MapView from "@/components/MapView";
import DestinationModal from "@/components/DestinationModal";
import { Thumb } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { isMain } from "@/lib/engine";

export default function MapPage() {
  const { db } = useApp();
  const [q, setQ] = useState("");
  const [region, setRegion] = useState("All");
  const [sel, setSel] = useState(null);
  const [focus, setFocus] = useState(null);
  const [focusedId, setFocusedId] = useState(null);

  if (!db) return null;

  const all = db.destination.filter((d) => d.Status !== "Archived");
  const regions = ["All", ...[...new Set(all.map((d) => d.Region).filter(Boolean))].sort()];
  const s = q.trim().toLowerCase();
  const list = all.filter(
    (d) =>
      (region === "All" || d.Region === region) &&
      (!s || `${d.DestinationName} ${d.City} ${d.Region} ${d.Description}`.toLowerCase().includes(s))
  );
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
          <div className="flex gap-2 flex-wrap mt-3">
            <input
              className="input !h-10 !max-w-[320px]"
              placeholder="Search destinations..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select
              className="input !h-10 !w-[200px]"
              aria-label="Region"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
            >
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r === "All" ? "All regions" : r}
                </option>
              ))}
            </select>
            <span className="self-center text-tx2 text-xs">
              {list.length} destination{list.length === 1 ? "" : "s"}
            </span>
          </div>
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
            {!list.length && <div className="note">No destinations match.</div>}
          </div>
        </div>
      </div>
      {chosen && <DestinationModal d={chosen} onClose={() => setSel(null)} />}
    </Shell>
  );
}
