"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import PoiModal from "@/components/PoiModal";
import CatalogItemModal from "@/components/CatalogItemModal";
import QueuedBar from "@/components/QueuedBar";
import { Icon, Thumb } from "@/components/ui";
import { ActiveFilters, DURATIONS, PRICE_OPTS, SearchBox, Select, matchDuration, priceLabel } from "@/components/Filters";
import { useApp } from "@/components/Providers";
import { BD } from "@/lib/consts";
import { activeActivities, benchmark, fD, place } from "@/lib/engine";

const ACT_TYPES = ["All", "Heritage", "Culinary", "Nature", "Coastal"];
const STAY_TYPES = ["All", "Budget Inn", "Hotel", "Resort"];
const MEAL_TYPES = ["All", "Breakfast", "Lunch", "Dinner", "Snack"];

export default function BrowsePage() {
  const r = useRouter();
  const { db, search, setSearch, fmt, picks, setPicks, toast } = useApp();
  const [region, setRegion] = useState("All");
  const [priceCap, setPriceCap] = useState("All");
  const [sortBy, setSortBy] = useState("rec");
  const [extra, setExtra] = useState("All"); // tab-specific: activity length, stay rating, or cuisine
  const [selPoi, setSelPoi] = useState(null);
  const [selItem, setSelItem] = useState(null);

  const tab = search.tab || "All";
  const subCat = search.c || "All";
  const q = (search.q || "").trim().toLowerCase();

  const setTab = (nextTab) => { setSearch({ ...search, tab: nextTab, c: "All" }); setExtra("All"); };
  const setSubCat = (c) => setSearch({ ...search, c });
  const setQuery = (val) => setSearch({ ...search, q: val });

  const regions = useMemo(() => {
    if (!db) return ["All"];
    const set = new Set(db.destination.filter((d) => d.Status !== "Archived").map((d) => d.Region).filter(Boolean));
    return ["All", ...[...set].sort()];
  }, [db]);

  const filtered = useMemo(() => {
    if (!db) return { dests: [], acts: [], stays: [], meals: [] };

    const matchRegion = (destId) => region === "All" || place(db, destId)?.Region === region;
    const matchPrice = (p) => {
      if (priceCap === "All") return true;
      if (priceCap === "Free") return !p || p === 0;
      return (p || 0) <= Number(priceCap);
    };

    const dests = db.destination
      .filter((d) => {
        if (d.Status === "Archived") return false;
        if (region !== "All" && d.Region !== region) return false;
        if (q && !`${d.DestinationName} ${d.City} ${d.Region} ${d.Description}`.toLowerCase().includes(q)) return false;
        return true;
      });

    const acts = activeActivities(db)
      .filter((a) => {
        if (!matchRegion(a.DestinationID)) return false;
        if (!matchPrice(a.ActivityCost)) return false;
        if (tab === "Activities" && !matchDuration(extra, a.Duration)) return false;
        if (subCat !== "All" && ACT_TYPES.includes(subCat) && a.ActivityType !== subCat) return false;
        const pl = place(db, a.DestinationID);
        if (q && !`${a.ActivityName} ${a.ActivityType} ${a.Description} ${pl?.DestinationName} ${pl?.Region}`.toLowerCase().includes(q)) return false;
        return true;
      });

    const stays = db.accommodation
      .filter((s) => {
        if (s.AvailabilityStatus === "Archived" || s.AvailabilityStatus === "Unavailable") return false;
        const pl = place(db, s.DestinationID);
        if (!pl || pl.Status === "Archived") return false;
        if (!matchRegion(s.DestinationID)) return false;
        if (!matchPrice(s.PricePerNight)) return false;
        if (tab === "Stays" && extra !== "All" && (s.Rating || 0) < Number(extra)) return false;
        if (subCat !== "All" && STAY_TYPES.includes(subCat) && s.AccommodationType !== subCat) return false;
        if (q && !`${s.AccommodationName} ${s.AccommodationType} ${s.Address} ${pl.DestinationName} ${pl.Region}`.toLowerCase().includes(q)) return false;
        return true;
      });

    const meals = db.meal_option
      .filter((m) => {
        if (m.AvailabilityStatus === "Archived" || m.AvailabilityStatus === "Unavailable") return false;
        const pl = place(db, m.DestinationID);
        if (!pl || pl.Status === "Archived") return false;
        if (!matchRegion(m.DestinationID)) return false;
        if (!matchPrice(m.Price)) return false;
        if (tab === "Dining" && extra !== "All" && m.Cuisine !== extra) return false;
        if (subCat !== "All" && MEAL_TYPES.includes(subCat) && m.MealType !== subCat) return false;
        if (q && !`${m.MealName} ${m.MealType} ${m.Cuisine} ${m.Description} ${pl.DestinationName} ${pl.Region}`.toLowerCase().includes(q)) return false;
        return true;
      });

    const sortPrice = (arr, getPrice, getName) => {
      if (sortBy === "low") return [...arr].sort((a, b) => (getPrice(a) || 0) - (getPrice(b) || 0));
      if (sortBy === "high") return [...arr].sort((a, b) => (getPrice(b) || 0) - (getPrice(a) || 0));
      if (sortBy === "az") return [...arr].sort((a, b) => getName(a).localeCompare(getName(b)));
      return arr;
    };

    return {
      dests: sortBy === "az" ? [...dests].sort((a, b) => a.DestinationName.localeCompare(b.DestinationName)) : dests,
      acts: sortPrice(acts, (a) => a.ActivityCost, (a) => a.ActivityName),
      stays: sortPrice(stays, (s) => s.PricePerNight, (s) => s.AccommodationName),
      meals: sortPrice(meals, (m) => m.Price, (m) => m.MealName),
    };
  }, [db, q, region, priceCap, subCat, sortBy, tab, extra]);

  if (!db) return null;

  const { dests, acts, stays, meals } = filtered;
  const totalCount =
    tab === "Destinations"
      ? dests.length
      : tab === "Activities"
      ? acts.length
      : tab === "Stays"
      ? stays.length
      : tab === "Dining"
      ? meals.length
      : dests.length + acts.length + stays.length + meals.length;

  const subChips =
    tab === "Activities"
      ? ACT_TYPES
      : tab === "Stays"
      ? STAY_TYPES
      : tab === "Dining"
      ? MEAL_TYPES
      : [];

  const cuisines = [...new Set((db.meal_option || []).map((m) => m.Cuisine).filter(Boolean))].sort();
  const EXTRA = {
    Activities: ["Length", DURATIONS],
    Stays: ["Rating", [["All", "Any rating"], ["3", "3★ and up"], ["4", "4★ and up"], ["4.5", "4.5★ and up"]]],
    Dining: ["Cuisine", [["All", "Any cuisine"], ...cuisines.map((c) => [c, c])]],
  }[tab];
  const pills = [
    search.q && { key: "q", label: `“${search.q.trim()}”`, clear: () => setQuery("") },
    region !== "All" && { key: "r", label: region, clear: () => setRegion("All") },
    priceCap !== "All" && { key: "p", label: priceLabel(priceCap, fmt), clear: () => setPriceCap("All") },
    subCat !== "All" && { key: "c", label: subCat, clear: () => setSubCat("All") },
    EXTRA && extra !== "All" && { key: "e", label: EXTRA[1].find(([v]) => v === extra)?.[1], clear: () => setExtra("All") },
  ].filter(Boolean);
  const hasFilters = pills.length > 0;
  const clearAll = () => {
    setSearch({ q: "", c: "All", tab });
    setRegion("All");
    setPriceCap("All");
    setExtra("All");
  };
  // On "All", each section previews a few results and links to its own tab, instead of one endless page.
  const PREVIEW = 6;
  const cap = (arr) => (tab === "All" ? arr.slice(0, PREVIEW) : arr);
  const SeeAll = ({ k, n }) => tab === "All" && n > PREVIEW ? <button type="button" onClick={() => setTab(k)} className="self-start text-br font-medium text-sm hover:underline">See all {n} {k.toLowerCase()} →</button> : null;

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

  const showDests = tab === "All" || tab === "Destinations";
  const showActs = tab === "All" || tab === "Activities";
  const showStays = tab === "All" || tab === "Stays";
  const showMeals = tab === "All" || tab === "Dining";

  return (
    <Shell active="Browse">
      <main className="flex-1 overflow-auto p-4 md:p-8">
        <div className="max-w-[1160px] mx-auto flex flex-col gap-5">
          {/* Header */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Browse &amp; Discover</h1>
              <p className="text-tx2">
                {totalCount} result{totalCount === 1 ? "" : "s"}
                {search.q ? ` for “${search.q}”` : ""} · Click any card to view full details
              </p>
            </div>
            <Link href="/map" className="btn flex items-center gap-2">
              <Icon t="Map" size={16} /> View on map
            </Link>
          </div>

          {/* Search + Filters */}
          <div className="box !p-4 flex flex-col gap-3">
            <div className={`grid gap-2.5 sm:grid-cols-2 ${EXTRA ? "lg:grid-cols-[1.6fr_1fr_1fr_1fr_1fr]" : "lg:grid-cols-[1.6fr_1fr_1fr_1fr]"}`}>
              <SearchBox value={search.q} onChange={setQuery} placeholder="Search places, activities, stays, cuisine..." />
              <select className="input !h-11" aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value)}>
                {regions.map((rg) => (
                  <option key={rg} value={rg}>
                    {rg === "All" ? "All regions" : rg}
                  </option>
                ))}
              </select>
              <Select label="Price" value={priceCap} onChange={setPriceCap} options={PRICE_OPTS(fmt)} />
              <select className="input !h-11" aria-label="Sort" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option value="rec">Sort: Recommended</option>
                <option value="low">Price: Low to High</option>
                <option value="high">Price: High to Low</option>
                <option value="az">Name: A to Z</option>
              </select>
              {EXTRA && <Select label={EXTRA[0]} value={extra} onChange={setExtra} options={EXTRA[1]} />}
            </div>

            {/* Entity Tabs */}
            <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
              <div className="flex gap-2 flex-wrap">
                {[
                  ["All", `All (${dests.length + acts.length + stays.length + meals.length})`],
                  ["Destinations", `Destinations (${dests.length})`],
                  ["Activities", `Activities (${acts.length})`],
                  ["Stays", `Stays (${stays.length})`],
                  ["Dining", `Dining (${meals.length})`],
                ].map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTab(k)}
                    className={`chip ${tab === k ? "chip-on" : ""}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

            </div>

            {/* Sub-category chips */}
            {subChips.length > 0 && (
              <div className="flex gap-2 flex-wrap pt-1 border-t border-bd">
                <span className="lab text-tx2 self-center mr-1">Type:</span>
                {subChips.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSubCat(c)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                      subCat === c
                        ? "bg-br text-white border-br"
                        : "bg-bg border-bd text-tx2 hover:text-tx"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>

          {hasFilters && <ActiveFilters pills={pills} onClearAll={clearAll} />}

          {/* Destinations Section */}
          {showDests && dests.length > 0 && (
            <section className="flex flex-col gap-3">
              {tab === "All" && <h2 className="text-lg font-semibold">Destinations ({dests.length})</h2>}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {cap(dests).map((d) => {
                  const bench = benchmark(db, d.Region);
                  return (
                    <button
                      key={d.DestinationID}
                      type="button"
                      onClick={() => r.push(`/destinations/${d.DestinationID}`)}
                      className="card-hover overflow-hidden flex flex-col text-left"
                    >
                      <div className="h-[140px] w-full overflow-hidden">
                        {d.ImageURL ? (
                          <img src={d.ImageURL} alt={d.DestinationName} className="h-full w-full object-cover fx-img-zoom" />
                        ) : (
                          <div className="h-full bg-bg2 grid place-items-center fx-img-zoom">
                            <Icon t="Map" size={44} />
                          </div>
                        )}
                      </div>
                      <div className="p-4 flex-1 flex flex-col gap-1.5 w-full">
                        <div className="flex items-center justify-between gap-2">
                          <span className="lab text-tx2 truncate">{[d.City, d.Region].filter(Boolean).join(" · ")}</span>
                          <span className={`badge ${d.Status === "Limited" ? "bg-ebg text-efg" : "bg-ev text-ok"}`}>
                            {d.Status === "Limited" ? "Map only" : "Active"}
                          </span>
                        </div>
                        <div className="font-semibold text-base">{d.DestinationName}</div>
                        <p className="text-tx2 text-xs line-clamp-2">
                          {(d.Description || "").replace(/\s*\(main destination\)$/, "") || "Explore activities, stays, and local dining."}
                        </p>
                        <div className="mt-auto pt-2 border-t border-bd flex items-center justify-between w-full">
                          <span className="text-xs text-tx2">
                            {bench.avg ? `Avg. ${fmt(bench.avg)} / 3d` : d.Accessibility || "Road access"}
                          </span>
                          <span className="text-br font-medium text-xs">View guide →</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              <SeeAll k="Destinations" n={dests.length} />
            </section>
          )}

          {/* Activities Section */}
          {showActs && acts.length > 0 && (
            <section className="flex flex-col gap-3">
              {tab === "All" && <h2 className="text-lg font-semibold">Activities ({acts.length})</h2>}
              <div className="grid gap-3 md:grid-cols-2">
                {cap(acts).map((a) => {
                  const pl = place(db, a.DestinationID);
                  const queued = picks.includes(a.ActivityID);
                  return (
                    <div
                      key={a.ActivityID}
                      onClick={() => setSelPoi(a)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && setSelPoi(a)}
                      className="card-hover p-4 flex items-center gap-3.5 cursor-pointer text-left"
                    >
                      <Thumb src={a.ImageURL || pl?.ImageURL} icon={a.ActivityType} size={58} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                          <span className="badge bg-af text-br">{a.ActivityType}</span>
                          {a.DataStatus && <span className={`badge ${BD[a.DataStatus]}`}>{a.DataStatus}</span>}
                        </div>
                        <div className="font-semibold truncate">{a.ActivityName}</div>
                        <div className="lab text-tx2 truncate">
                          {a.ActivityCost ? `From ${fmt(a.ActivityCost)}` : "Free"} · {a.Duration ? fD(a.Duration) : "Flexible"} · {pl?.DestinationName}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => toggleQueue(e, a)}
                          className={`btn-sm ${queued ? "!bg-tx !text-white !border-tx" : ""}`}
                        >
                          {queued ? "✓ Queued" : "+ Queue"}
                        </button>
                        <span className="text-br font-medium text-xs">Details →</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <SeeAll k="Activities" n={acts.length} />
            </section>
          )}

          {/* Stays Section */}
          {showStays && stays.length > 0 && (
            <section className="flex flex-col gap-3">
              {tab === "All" && <h2 className="text-lg font-semibold">Stays &amp; Lodging ({stays.length})</h2>}
              <div className="grid gap-3 md:grid-cols-2">
                {cap(stays).map((s) => {
                  const pl = place(db, s.DestinationID);
                  return (
                    <button
                      key={s.AccommodationID}
                      type="button"
                      onClick={() => setSelItem({ kind: "stay", item: s })}
                      className="card-hover p-4 flex items-center gap-3.5 text-left"
                    >
                      <Thumb src={s.ImageURL || pl?.ImageURL} icon="Stay" size={58} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                          <span className="badge bg-af text-br">{s.AccommodationType}</span>
                          {s.Rating != null && <span className="badge bg-ebg text-efg">★ {Number(s.Rating).toFixed(1)}</span>}
                        </div>
                        <div className="font-semibold truncate">{s.AccommodationName}</div>
                        <div className="lab text-tx2 truncate">
                          {fmt(s.PricePerNight)} / night · {[pl?.DestinationName, s.Address].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                      <span className="text-br font-medium text-xs whitespace-nowrap">Details →</span>
                    </button>
                  );
                })}
              </div>
              <SeeAll k="Stays" n={stays.length} />
            </section>
          )}

          {/* Dining Section */}
          {showMeals && meals.length > 0 && (
            <section className="flex flex-col gap-3">
              {tab === "All" && <h2 className="text-lg font-semibold">Dining &amp; Meals ({meals.length})</h2>}
              <div className="grid gap-3 md:grid-cols-2">
                {cap(meals).map((m) => {
                  const pl = place(db, m.DestinationID);
                  return (
                    <button
                      key={m.MealID}
                      type="button"
                      onClick={() => setSelItem({ kind: "meal", item: m })}
                      className="card-hover p-4 flex items-center gap-3.5 text-left"
                    >
                      <Thumb src={m.ImageURL || pl?.ImageURL} icon="Culinary" size={58} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                          <span className="badge bg-ev text-ok">{m.MealType}</span>
                          {m.Cuisine && <span className="badge bg-bg2 text-tx2">{m.Cuisine}</span>}
                        </div>
                        <div className="font-semibold truncate">{m.MealName}</div>
                        <div className="lab text-tx2 truncate">
                          {m.Price ? `From ${fmt(m.Price)}` : "Free"} · {pl?.DestinationName}
                        </div>
                      </div>
                      <span className="text-br font-medium text-xs whitespace-nowrap">Details →</span>
                    </button>
                  );
                })}
              </div>
              <SeeAll k="Dining" n={meals.length} />
            </section>
          )}

          {/* Empty State */}
          {totalCount === 0 && (
            <div className="box text-center py-10">
              <h2 className="text-lg font-semibold">No matching results</h2>
              <p className="text-tx2 mt-1">Try broadening your search, changing the region, or clearing price filters.</p>
              {hasFilters && (
                <button type="button" onClick={clearAll} className="btn-p mt-4">
                  Reset all filters
                </button>
              )}
            </div>
          )}
        </div>
        <QueuedBar />
      </main>

      {selPoi && <PoiModal a={selPoi} onClose={() => setSelPoi(null)} />}
      {selItem && <CatalogItemModal kind={selItem.kind} item={selItem.item} onClose={() => setSelItem(null)} />}
    </Shell>
  );
}
