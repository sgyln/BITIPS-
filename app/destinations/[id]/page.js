"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Shell from "@/components/Shell";
import MapView from "@/components/MapView";
import PoiModal from "@/components/PoiModal";
import CatalogItemModal from "@/components/CatalogItemModal";
import QueuedBar from "@/components/QueuedBar";
import ExtLink from "@/components/ExtLink";
import { Icon, Thumb } from "@/components/ui";
import { ActiveFilters, Chips, DURATIONS, EmptyResults, PRICE_OPTS, SearchBox, Select, matchDuration, matchPrice, priceLabel, sortBy } from "@/components/Filters";
import { useApp } from "@/components/Providers";
import { BD } from "@/lib/consts";
import { activeActivities, benchmark, catalog, fD, fT, isMain, mainDestinations, place } from "@/lib/engine";
import useStartPlan from "@/components/useStartPlan";

export default function DestinationDetailPage() {
  const { id } = useParams();
  const destId = Number(id);
  const { db, fmt, picks, setPicks, toast } = useApp();
  const start = useStartPlan();

  const [tab, setTabRaw] = useState("Overview");
  const [fq, setFq] = useState(""), [fType, setFType] = useState("All"), [fPrice, setFPrice] = useState("All"), [fSort, setFSort] = useState("rec"), [fExtra, setFExtra] = useState("All");
  const resetF = () => { setFq(""); setFType("All"); setFPrice("All"); setFExtra("All"); };
  const setTab = (t) => { setTabRaw(t); resetF(); setFSort("rec"); };
  const [selPoi, setSelPoi] = useState(null);
  const [selItem, setSelItem] = useState(null);

  const dest = db ? place(db, destId) : null;

  const data = useMemo(() => {
    if (!db || !dest) return null;
    const regionCat = catalog(db, dest.Region);
    const main = mainDestinations(db).find((d) => d.Region === dest.Region) || dest;
    const directActs = activeActivities(db).filter((a) => a.DestinationID === dest.DestinationID);
    const acts = isMain(dest) || !directActs.length ? regionCat.activities : directActs;
    const stays = regionCat.stays;
    const meals = regionCat.meals;
    const transports = regionCat.transports;
    const bench = benchmark(db, dest.Region);
    const nearby = db.destination.filter((d) => d.Status !== "Archived" && d.Region === dest.Region && d.Latitude != null);
    return { main, acts, stays, meals, transports, bench, nearby };
  }, [db, dest]);

  if (!db) return null;
  if (!dest || dest.Status === "Archived") {
    return (
      <Shell active="Browse">
        <main className="flex-1 p-6 md:p-10 max-w-[900px] mx-auto">
          <div className="box text-center py-12">
            <h1 className="text-[22px] font-semibold">Destination not found</h1>
            <p className="text-tx2 mt-2">This destination may have been archived or removed.</p>
            <Link href="/search" className="btn-p inline-flex items-center mt-5">Browse catalog →</Link>
          </div>
        </main>
      </Shell>
    );
  }

  const { main, acts, stays, meals, transports, bench, nearby } = data;
  const fs = fq.trim().toLowerCase();
  const txt = (...parts) => !fs || parts.join(" ").toLowerCase().includes(fs);
  const fActs = sortBy(acts.filter((a) => (fType === "All" || a.ActivityType === fType) && matchPrice(fPrice, a.ActivityCost) && matchDuration(fExtra, a.Duration) && txt(a.ActivityName, a.Description, place(db, a.DestinationID)?.DestinationName)), fSort, (a) => a.ActivityCost, (a) => a.ActivityName);
  const fStays = sortBy(stays.filter((x) => (fType === "All" || x.AccommodationType === fType) && matchPrice(fPrice, x.PricePerNight) && (fExtra === "All" || (x.Rating || 0) >= Number(fExtra)) && txt(x.AccommodationName, x.Address, place(db, x.DestinationID)?.DestinationName)), fSort, (x) => x.PricePerNight, (x) => x.AccommodationName, (x) => x.Rating);
  const fMeals = sortBy(meals.filter((x) => (fType === "All" || x.MealType === fType) && matchPrice(fPrice, x.Price) && (fExtra === "All" || x.Cuisine === fExtra) && txt(x.MealName, x.Description, x.Cuisine)), fSort, (x) => x.Price, (x) => x.MealName);
  const fTrans = sortBy(transports.filter((x) => (fType === "All" || x.TransportType === fType) && txt(x.TransportType, x.RouteDescription, x.ProviderName)), fSort, (x) => x.Fare, (x) => x.TransportType);
  const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort();
  const cnt = (arr, key) => (t) => [t, t, t === "All" ? arr.length : arr.filter((x) => x[key] === t).length];
  const FCFG = {
    Activities: { ph: "Search activities...", types: ["All", ...uniq(acts.map((a) => a.ActivityType))].map(cnt(acts, "ActivityType")), extra: DURATIONS, extraLabel: "Length", n: fActs.length, noun: ["activity", "activities"] },
    Stays: { ph: "Search stays or addresses...", types: ["All", ...uniq(stays.map((x) => x.AccommodationType))].map(cnt(stays, "AccommodationType")), extra: [["All", "Any rating"], ["3", "3★ and up"], ["4", "4★ and up"], ["4.5", "4.5★ and up"]], extraLabel: "Rating", n: fStays.length, noun: "stay", rating: true },
    Dining: { ph: "Search dishes or cuisine...", types: ["All", ...uniq(meals.map((x) => x.MealType))].map(cnt(meals, "MealType")), extra: [["All", "Any cuisine"], ...uniq(meals.map((x) => x.Cuisine)).map((c) => [c, c])], extraLabel: "Cuisine", n: fMeals.length, noun: "option" },
    Transport: { ph: "Search routes or providers...", types: ["All", ...uniq(transports.map((x) => x.TransportType))].map(cnt(transports, "TransportType")), n: fTrans.length, noun: "option", noPrice: true },
  }[tab];
  const fPills = FCFG ? [
    fq && { key: "q", label: `“${fq.trim()}”`, clear: () => setFq("") },
    fType !== "All" && { key: "t", label: fType, clear: () => setFType("All") },
    fPrice !== "All" && { key: "p", label: priceLabel(fPrice, fmt), clear: () => setFPrice("All") },
    fExtra !== "All" && FCFG.extra && { key: "e", label: FCFG.extra.find(([v]) => v === fExtra)?.[1], clear: () => setFExtra("All") },
  ].filter(Boolean) : [];
  const cleanDesc = (dest.Description || "").replace(/\s*\(main destination\)$/, "");
  const mapStops = nearby.map((d) => ({ id: d.DestinationID, lat: d.Latitude, lng: d.Longitude, name: d.DestinationName }));

  const toggleQueue = (e, a) => {
    e.stopPropagation();
    if (picks.includes(a.ActivityID)) {
      setPicks(picks.filter((x) => x !== a.ActivityID));
      toast(`Removed ${a.ActivityName} from queue`);
    } else {
      setPicks([...picks, a.ActivityID]);
      toast(`Queued ${a.ActivityName} for your trip`);
    }
  };

  const tabs = [
    ["Overview", "Overview"],
    ["Activities", `Activities (${acts.length})`],
    ["Stays", `Stays (${stays.length})`],
    ["Dining", `Dining (${meals.length})`],
    ["Transport", `Getting Around (${transports.length})`],
  ];

  return (
    <Shell active="Browse">
      <main className="flex-1 overflow-auto">
        {/* Hero */}
        <div className="relative bg-tx text-white">
          {dest.ImageURL ? (
            <img
              src={dest.ImageURL}
              alt={dest.DestinationName}
              className="w-full h-[240px] md:h-[300px] object-cover opacity-55"
            />
          ) : (
            <div
              className="w-full h-[240px] md:h-[300px]"
              style={{ background: "linear-gradient(135deg,#4a3526,#2a1f17 60%,#5a4130)" }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/20" />
          <div className="absolute inset-0 flex flex-col justify-between p-5 md:p-10 max-w-[1120px] mx-auto">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 text-xs text-white/85">
                <Link href="/" className="hover:underline">Explore</Link>
                <span>/</span>
                <Link href="/search" className="hover:underline">Browse</Link>
                <span>/</span>
                <span className="text-white font-medium truncate">{dest.DestinationName}</span>
              </div>
              <span className="badge bg-white/20 text-white backdrop-blur-sm">
                {dest.Status === "Limited" ? "Map browsing only" : "Pilot Coverage"}
              </span>
            </div>

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <div className="lab text-white/80 uppercase">
                  {[dest.City, dest.Region, dest.Country].filter(Boolean).join(" · ")}
                </div>
                <h1 className="text-[28px] md:text-[38px] leading-tight font-semibold tracking-[-0.5px] mt-1">
                  {dest.DestinationName}
                </h1>
              </div>
              <div className="flex items-center gap-2.5 flex-wrap">
                {dest.LinkURL && (
                  <a
                    href={dest.LinkURL}
                    target="_blank"
                    rel="noreferrer"
                    className="h-11 px-5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white font-semibold text-sm inline-flex items-center transition-colors"
                  >
                    Official page ↗
                  </a>
                )}
                <button
                  onClick={() => start(main.DestinationID)}
                  className="h-11 px-6 rounded-full bg-hi text-tx font-semibold text-sm hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  Plan a trip here →
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="max-w-[1120px] mx-auto px-4 md:px-10 py-6 flex flex-col gap-6">
          {/* Quick Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="box !p-4">
              <div className="lab text-tx2">3-Day Benchmark</div>
              <div className="text-lg font-semibold mt-0.5">{bench.avg ? fmt(bench.avg) : "Map only"}</div>
            </div>
            <div className="box !p-4">
              <div className="lab text-tx2">Avg. Stay Rating</div>
              <div className="text-lg font-semibold mt-0.5 text-hi">
                {bench.rating ? `★ ${bench.rating.toFixed(1)}` : "—"}
              </div>
            </div>
            <div className="box !p-4">
              <div className="lab text-tx2">Accessibility</div>
              <div className="text-lg font-semibold mt-0.5">{dest.Accessibility || "Road"}</div>
            </div>
            <div className="box !p-4">
              <div className="lab text-tx2">Available Options</div>
              <div className="text-lg font-semibold mt-0.5">
                {acts.length} spots · {stays.length} stays
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-2 flex-wrap border-b border-bd pb-3">
            {tabs.map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`chip ${tab === k ? "chip-on" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>

          {FCFG && (
            <div className="box !p-4 flex flex-col gap-3 fx-frame-enter">
              <div className={`grid gap-2.5 sm:grid-cols-2 ${FCFG.noPrice ? "lg:grid-cols-[2fr_1fr]" : "lg:grid-cols-[1.6fr_1fr_1fr_1fr]"}`}>
                <SearchBox value={fq} onChange={setFq} placeholder={FCFG.ph} />
                {!FCFG.noPrice && <Select label="Price" value={fPrice} onChange={setFPrice} options={PRICE_OPTS(fmt)} />}
                {FCFG.extra && <Select label={FCFG.extraLabel} value={fExtra} onChange={setFExtra} options={FCFG.extra} />}
                <Select label="Sort" value={fSort} onChange={setFSort} options={[["rec", "Recommended"], ["low", "Price: low to high"], ["high", "Price: high to low"], ["az", "Name: A to Z"], ...(FCFG.rating ? [["rating", "Highest rated"]] : [])]} />
              </div>
              {FCFG.types.length > 2 && <Chips small options={FCFG.types} value={fType} onChange={setFType} />}
              <ActiveFilters pills={fPills} onClearAll={resetF} count={FCFG.n} noun={FCFG.noun} />
            </div>
          )}

          {/* Overview Tab */}
          {tab === "Overview" && (
            <div key="Overview" className="fx-frame-enter grid lg:grid-cols-[1.2fr_1fr] gap-6 items-start">
              <div className="flex flex-col gap-4">
                <div className="box">
                  <h2 className="text-lg font-semibold mb-2">About {dest.DestinationName}</h2>
                  <p className="text-tx2 leading-relaxed">
                    {cleanDesc || "Discover curated activities, local dining, and budget-friendly stays in this destination."}
                  </p>
                  {dest.LinkURL && (
                    <div className="mt-3">
                      <ExtLink url={dest.LinkURL}>Visit destination website</ExtLink>
                    </div>
                  )}
                </div>

                {acts.length > 0 && (
                  <div className="box">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="text-lg font-semibold">Top things to do</h2>
                      <button onClick={() => setTab("Activities")} className="text-br font-medium text-sm hover:underline">
                        View all ({acts.length}) →
                      </button>
                    </div>
                    <div className="flex flex-col gap-2.5">
                      {acts.slice(0, 4).map((a) => (
                        <div
                          key={a.ActivityID}
                          onClick={() => setSelPoi(a)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => e.key === "Enter" && setSelPoi(a)}
                          className="flex items-center gap-3 p-2.5 rounded-2xl border border-bd hover:bg-bg2/60 transition-colors cursor-pointer"
                        >
                          <Thumb src={a.ImageURL || place(db, a.DestinationID)?.ImageURL} icon={a.ActivityType} size={48} />
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold truncate">{a.ActivityName}</div>
                            <div className="lab text-tx2">
                              {a.ActivityType} · {a.ActivityCost ? fmt(a.ActivityCost) : "Free"} · {a.Duration ? fD(a.Duration) : "Flexible"}
                            </div>
                          </div>
                          <span className="text-br font-medium text-xs whitespace-nowrap">Details →</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="box !p-3 overflow-hidden">
                <div className="px-2 pt-1 pb-2.5 flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold">Location &amp; nearby spots</h2>
                    <div className="lab text-tx2">{nearby.length} mapped point{nearby.length === 1 ? "" : "s"} in {dest.Region}</div>
                  </div>
                  <Link href="/map" className="text-br text-xs font-medium hover:underline">Full map →</Link>
                </div>
                {mapStops.length > 0 ? (
                  <MapView
                    stops={mapStops}
                    numbered={false}
                    focus={dest.Latitude != null ? [dest.Latitude, dest.Longitude] : null}
                    className="h-[320px] rounded-2xl overflow-hidden"
                  />
                ) : (
                  <div className="h-[220px] rounded-2xl bg-bg2 grid place-items-center text-tx2">
                    No map coordinates set for this region.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Activities Tab */}
          {tab === "Activities" && (
            fActs.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {fActs.map((a) => {
                  const queued = picks.includes(a.ActivityID);
                  const pl = place(db, a.DestinationID);
                  return (
                    <div
                      key={a.ActivityID}
                      onClick={() => setSelPoi(a)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && setSelPoi(a)}
                      className="card-hover overflow-hidden flex flex-col cursor-pointer text-left"
                    >
                      <div className="h-[150px] w-full overflow-hidden">
                        {a.ImageURL || pl?.ImageURL ? (
                          <img src={a.ImageURL || pl.ImageURL} alt={a.ActivityName} className="h-full w-full object-cover fx-img-zoom" />
                        ) : (
                          <div className="h-full bg-bg2 grid place-items-center fx-img-zoom">
                            <Icon t={a.ActivityType} size={48} />
                          </div>
                        )}
                      </div>
                      <div className="p-4 flex-1 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="badge bg-af text-br">{a.ActivityType}</span>
                          {a.DataStatus && <span className={`badge ${BD[a.DataStatus]}`}>{a.DataStatus}</span>}
                        </div>
                        <div className="font-semibold text-base leading-snug">{a.ActivityName}</div>
                        {a.Description && <p className="text-tx2 text-xs line-clamp-2">{a.Description}</p>}
                        <div className="mt-auto pt-2 border-t border-bd flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-sm">{a.ActivityCost ? fmt(a.ActivityCost) : "Free"}</div>
                            <div className="lab text-tx2">{a.OpeningTime ? `${fT(a.OpeningTime)} · ` : ""}{a.Duration ? fD(a.Duration) : "Flexible"}</div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => toggleQueue(e, a)}
                            className={`btn-sm ${queued ? "!bg-tx !text-white !border-tx" : ""}`}
                          >
                            {queued ? "✓ Queued" : "+ Queue"}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              acts.length ? <EmptyResults onReset={resetF} /> : <div className="note">No activities cataloged for {dest.DestinationName} yet.</div>
            )
          )}

          {/* Stays Tab */}
          {tab === "Stays" && (
            fStays.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {fStays.map((s) => {
                  const pl = place(db, s.DestinationID);
                  return (
                    <button
                      key={s.AccommodationID}
                      type="button"
                      onClick={() => setSelItem({ kind: "stay", item: s })}
                      className="card-hover overflow-hidden flex flex-col text-left"
                    >
                      {s.ImageURL || pl?.ImageURL ? (
                        <img src={s.ImageURL || pl.ImageURL} alt={s.AccommodationName} className="h-[150px] w-full object-cover" />
                      ) : (
                        <div className="h-[150px] bg-bg2 grid place-items-center">
                          <Icon t="Stay" size={48} />
                        </div>
                      )}
                      <div className="p-4 flex-1 flex flex-col gap-2 w-full">
                        <div className="flex items-center justify-between gap-2">
                          <span className="badge bg-af text-br">{s.AccommodationType}</span>
                          {s.Rating != null && <span className="badge bg-ebg text-efg">★ {Number(s.Rating).toFixed(1)}</span>}
                        </div>
                        <div className="font-semibold text-base leading-snug">{s.AccommodationName}</div>
                        <div className="lab text-tx2 truncate">{[pl?.DestinationName, s.Address].filter(Boolean).join(" · ")}</div>
                        <div className="mt-auto pt-2 border-t border-bd flex items-center justify-between w-full">
                          <span className="font-semibold text-sm">{fmt(s.PricePerNight)} / night</span>
                          <span className="text-br font-medium text-xs">View details →</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              stays.length ? <EmptyResults onReset={resetF} /> : <div className="note">No stays cataloged for {dest.Region} yet.</div>
            )
          )}

          {/* Dining Tab */}
          {tab === "Dining" && (
            fMeals.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {fMeals.map((m) => {
                  const pl = place(db, m.DestinationID);
                  return (
                    <button
                      key={m.MealID}
                      type="button"
                      onClick={() => setSelItem({ kind: "meal", item: m })}
                      className="card-hover overflow-hidden flex flex-col text-left"
                    >
                      {m.ImageURL || pl?.ImageURL ? (
                        <img src={m.ImageURL || pl.ImageURL} alt={m.MealName} className="h-[150px] w-full object-cover" />
                      ) : (
                        <div className="h-[150px] bg-bg2 grid place-items-center">
                          <Icon t="Culinary" size={48} />
                        </div>
                      )}
                      <div className="p-4 flex-1 flex flex-col gap-2 w-full">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="badge bg-ev text-ok">{m.MealType}</span>
                          {m.Cuisine && <span className="badge bg-bg2 text-tx2">{m.Cuisine}</span>}
                        </div>
                        <div className="font-semibold text-base leading-snug">{m.MealName}</div>
                        {m.Description && <p className="text-tx2 text-xs line-clamp-2">{m.Description}</p>}
                        <div className="mt-auto pt-2 border-t border-bd flex items-center justify-between w-full">
                          <span className="font-semibold text-sm">{m.Price ? fmt(m.Price) : "Free"}</span>
                          <span className="text-br font-medium text-xs">View details →</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              meals.length ? <EmptyResults onReset={resetF} /> : <div className="note">No dining options cataloged for {dest.Region} yet.</div>
            )
          )}

          {/* Transport Tab */}
          {tab === "Transport" && (
            fTrans.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {fTrans.map((t) => (
                  <div key={t.TransportID} className="box flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold">{t.TransportType}</div>
                      <div className="lab text-tx2">{t.RouteDescription || place(db, t.DestinationID)?.DestinationName || dest.Region}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold text-br">{fmt(t.Fare)}</div>
                      <div className="lab text-tx2">Base fare</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              transports.length ? <EmptyResults onReset={resetF} /> : <div className="note">No local transport options cataloged for {dest.Region} yet.</div>
            )
          )}
        </div>
        <QueuedBar defaultDestId={main.DestinationID} />
      </main>

      {selPoi && <PoiModal a={selPoi} onClose={() => setSelPoi(null)} />}
      {selItem && <CatalogItemModal kind={selItem.kind} item={selItem.item} onClose={() => setSelItem(null)} />}
    </Shell>
  );
}
