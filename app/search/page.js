"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import PoiModal from "@/components/PoiModal";
import CatalogItemModal from "@/components/CatalogItemModal";
import QueuedBar from "@/components/QueuedBar";
import { Ends, Icon, Img, Modal, Thumb, onActivate } from "@/components/ui";
import { Chips, DURATIONS, FEATURES, FilterBar, PRICE_OPTS, RATING_OPTS, SearchBox, Select, TagFilter, matchDuration, priceLabel } from "@/components/Filters";
import PlaceExtras, { ratingLine } from "@/components/PlaceExtras";
import { ATTRIBUTES, hasAll, reviewStats } from "@/lib/attributes";
import { useApp } from "@/components/Providers";
import { destinationEstimate, destinationOf, fD, isMain, place } from "@/lib/engine";
import { pricingOf, priceText } from "@/lib/pricing";
import { cleanDescription, travelerCatalog } from "@/lib/catalog";

const ACT_TYPES = ["All", "Heritage", "Culinary", "Nature", "Coastal"];
const STAY_TYPES = ["All", "Budget Inn", "Hotel", "Resort"];
const MEAL_TYPES = ["All", "Breakfast", "Lunch", "Dinner", "Snack"];
const KIND = { Destinations: "destination", Activities: "activity", Stays: "lodging", Dining: "meal" };

export default function BrowsePage() {
  const r = useRouter();
  const { db, search, setSearch, fmt, picks, setPicks, toast } = useApp();
  const [region, setRegion] = useState("All");
  const [priceCap, setPriceCap] = useState("All");
  const [sortBy, setSortBy] = useState("rec");
  const [extra, setExtra] = useState("All"); // tab-specific: activity length, transport type, or cuisine
  const [tags, setTags] = useState([]), [confirmedOnly, setConfirmedOnly] = useState(false), [minStars, setMinStars] = useState("All");
  const [selTr, setSelTr] = useState(null);
  const [selPoi, setSelPoi] = useState(null);
  const [selItem, setSelItem] = useState(null);

  const tab = search.tab || "All";
  const subCat = search.c || "All";
  const q = (search.q || "").trim().toLowerCase();

  const setTab = (nextTab) => { setSearch({ ...search, tab: nextTab, c: "All" }); setExtra("All"); setTags([]); };
  const setSubCat = (c) => setSearch({ ...search, c });
  const setQuery = (val) => setSearch({ ...search, q: val });

  const regions = useMemo(() => {
    if (!db) return ["All"];
    const set = new Set(db.destination.filter((d) => d.Status !== "Archived").map((d) => d.Region).filter(Boolean));
    return ["All", ...[...set].sort()];
  }, [db]);

  const filtered = useMemo(() => {
    if (!db) return { dests: [], acts: [], stays: [], meals: [], trans: [] };
    // Feature tags and review ratings only filter on a tab that lists one kind of thing.
    const feat = (kind, row) => !tags.length || !KIND[tab] || KIND[tab] !== kind || hasAll(db, kind, row, tags, { confirmedOnly });
    const stars = (kind, id) => minStars === "All" || (reviewStats(db, kind, id).avg || 0) >= Number(minStars);

    const matchRegion = (destId) => region === "All" || place(db, destId)?.Region === region;
    // Every screen reads the same traveler catalog, so Browse shows what Explore, destination pages and
    // the planner show (QA review 3.4). A missing price is "not listed", never "free".
    const cat = travelerCatalog(db);
    const priceIn = (row, kind) => pricingOf(row, kind, db.system_rule).price;
    const matchPrice = (p) => {
      if (priceCap === "All") return true;
      if (priceCap === "Free") return p === 0;
      return p !== null && p <= Number(priceCap);
    };

    const dests = [...cat.destinations, ...cat.places]
      .filter((d) => {
        if (region !== "All" && d.Region !== region) return false;
        if (q && !`${d.DestinationName} ${d.City} ${d.Region} ${d.Description}`.toLowerCase().includes(q)) return false;
        return feat("destination", d) && stars("destination", d.DestinationID);
      });

    const acts = cat.activities
      .filter((a) => {
        if (!matchRegion(a.DestinationID)) return false;
        if (!matchPrice(priceIn(a, "activity"))) return false;
        if (tab === "Activities" && !matchDuration(extra, a.Duration)) return false;
        if (subCat !== "All" && ACT_TYPES.includes(subCat) && a.ActivityType !== subCat) return false;
        const pl = place(db, a.DestinationID);
        if (q && !`${a.ActivityName} ${a.ActivityType} ${a.Description} ${pl?.DestinationName} ${pl?.Region}`.toLowerCase().includes(q)) return false;
        return feat("activity", a) && stars("activity", a.ActivityID);
      });

    const stays = cat.stays
      .filter((s) => {
        if (s.AvailabilityStatus === "Unavailable") return false;
        const pl = place(db, s.DestinationID);
        if (!matchRegion(s.DestinationID)) return false;
        if (!matchPrice(priceIn(s, "lodging"))) return false;
        if (subCat !== "All" && STAY_TYPES.includes(subCat) && s.AccommodationType !== subCat) return false;
        if (q && !`${s.AccommodationName} ${s.AccommodationType} ${s.Address} ${pl.DestinationName} ${pl.Region}`.toLowerCase().includes(q)) return false;
        return feat("lodging", s) && stars("lodging", s.AccommodationID);
      });

    const meals = cat.meals
      .filter((m) => {
        if (m.AvailabilityStatus === "Unavailable") return false;
        const pl = place(db, m.DestinationID);
        if (!matchRegion(m.DestinationID)) return false;
        if (!matchPrice(priceIn(m, "meal"))) return false;
        if (tab === "Dining" && extra !== "All" && m.Cuisine !== extra) return false;
        if (subCat !== "All" && MEAL_TYPES.includes(subCat) && m.MealType !== subCat) return false;
        if (q && !`${m.MealName} ${m.MealType} ${m.Cuisine} ${m.Description} ${pl.DestinationName} ${pl.Region}`.toLowerCase().includes(q)) return false;
        return feat("meal", m) && stars("meal", m.MealID);
      });

    const trans = cat.transports
      .filter((t) => {
        if (t.AvailabilityStatus === "Unavailable") return false;
        const pl = place(db, t.DestinationID);
        if (!matchRegion(t.DestinationID)) return false;
        if (!matchPrice(priceIn(t, "transport"))) return false;
        if (tab === "Transport" && subCat !== "All" && t.TransportType !== subCat) return false;
        if (q && !`${t.TransportType} ${t.ProviderName} ${t.RouteDescription} ${pl?.DestinationName} ${pl?.Region}`.toLowerCase().includes(q)) return false;
        return stars("transport", t.TransportID);
      });

    const sortPrice = (arr, getPrice, getName, kind, pk) => {
      if (sortBy === "rating") return [...arr].sort((a, b) => (reviewStats(db, kind, b[pk]).avg || 0) - (reviewStats(db, kind, a[pk]).avg || 0) || reviewStats(db, kind, b[pk]).count - reviewStats(db, kind, a[pk]).count);
      const val = (x, dflt) => { const v = getPrice(x); return v === null || v === undefined ? dflt : v; };
      if (sortBy === "low") return [...arr].sort((a, b) => val(a, Infinity) - val(b, Infinity));
      if (sortBy === "high") return [...arr].sort((a, b) => val(b, -1) - val(a, -1));
      if (sortBy === "az") return [...arr].sort((a, b) => getName(a).localeCompare(getName(b)));
      return arr;
    };

    return {
      dests: sortBy === "az" ? [...dests].sort((a, b) => a.DestinationName.localeCompare(b.DestinationName)) : sortBy === "rating" ? sortPrice(dests, () => null, (d) => d.DestinationName, "destination", "DestinationID") : dests,
      acts: sortPrice(acts, (a) => priceIn(a, "activity"), (a) => a.ActivityName, "activity", "ActivityID"),
      stays: sortPrice(stays, (s) => priceIn(s, "lodging"), (s) => s.AccommodationName, "lodging", "AccommodationID"),
      meals: sortPrice(meals, (m) => priceIn(m, "meal"), (m) => m.MealName, "meal", "MealID"),
      trans: sortPrice(trans, (t) => priceIn(t, "transport"), (t) => `${t.TransportType} ${t.RouteDescription || ""}`, "transport", "TransportID"),
    };
  }, [db, q, region, priceCap, subCat, sortBy, tab, extra, tags, confirmedOnly, minStars]);

  if (!db) return null;

  const { dests, acts, stays, meals, trans } = filtered;
  const totalCount =
    tab === "Destinations"
      ? dests.length
      : tab === "Activities"
      ? acts.length
      : tab === "Stays"
      ? stays.length
      : tab === "Dining"
      ? meals.length
      : tab === "Transport"
      ? trans.length
      : dests.length + acts.length + stays.length + meals.length;

  const subChips =
    tab === "Activities"
      ? ACT_TYPES
      : tab === "Stays"
      ? STAY_TYPES
      : tab === "Dining"
      ? MEAL_TYPES
      : tab === "Transport"
      ? ["All", ...new Set(trans.concat(travelerCatalog(db).transports).map((t) => t.TransportType))]
      : [];

  const cuisines = [...new Set((db.meal_option || []).map((m) => m.Cuisine).filter(Boolean))].sort();
  const EXTRA = {
    Activities: ["Length", DURATIONS],
    Dining: ["Cuisine", [["All", "Any cuisine"], ...cuisines.map((c) => [c, c])]],
  }[tab];
  const pills = [
    search.q && { key: "q", label: `“${search.q.trim()}”`, clear: () => setQuery("") },
    region !== "All" && { key: "r", label: region, clear: () => setRegion("All") },
    priceCap !== "All" && { key: "p", label: priceLabel(priceCap, fmt), clear: () => setPriceCap("All") },
    subCat !== "All" && { key: "c", label: subCat, clear: () => setSubCat("All") },
    EXTRA && extra !== "All" && { key: "e", label: EXTRA[1].find(([v]) => v === extra)?.[1], clear: () => setExtra("All") },
    minStars !== "All" && { key: "s", label: RATING_OPTS.find(([v]) => v === minStars)?.[1], clear: () => setMinStars("All") },
    ...tags.map((c) => ({ key: `t:${c}`, label: ATTRIBUTES[c]?.label || c, clear: () => setTags(tags.filter((x) => x !== c)) })),
    confirmedOnly && tags.length > 0 && { key: "co", label: "Confirmed only", clear: () => setConfirmedOnly(false) },
  ].filter(Boolean);
  const hasFilters = pills.length > 0;
  const clearAll = () => {
    setSearch({ q: "", c: "All", tab });
    setRegion("All");
    setPriceCap("All");
    setExtra("All");
    setTags([]);
    setMinStars("All");
    setConfirmedOnly(false);
  };
  // On "All", each section previews a few results and links to its own tab, instead of one endless page.
  const PREVIEW = 3;
  const cap = (arr) => (tab === "All" ? arr.slice(0, PREVIEW) : arr);
  const SeeAll = ({ k, n }) => tab === "All" && n > PREVIEW ? <button type="button" onClick={() => setTab(k)} className="self-start text-br font-medium text-sm hover:underline">See all {n} {k.toLowerCase()} →</button> : null;

  const toggleQueue = (e, a) => {
    e.stopPropagation();
    if (picks.includes(a.ActivityID)) {
      setPicks(picks.filter((x) => x !== a.ActivityID));
      toast(`Removed ${a.ActivityName} from your trip list`);
    } else {
      setPicks([...picks, a.ActivityID]);
      toast(`${a.ActivityName} added. It will be included when you plan.`);
    }
  };

  const showDests = tab === "All" || tab === "Destinations";
  const showActs = tab === "All" || tab === "Activities";
  const showStays = tab === "All" || tab === "Stays";
  const showMeals = tab === "All" || tab === "Dining";
  const showTrans = tab === "Transport";

  return (
    <Shell active="Browse">
      <main className="flex-1 overflow-auto p-4 md:p-8">
        <div className="max-w-[1160px] mx-auto flex flex-col gap-5">
          {/* Header */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h1 className="text-[28px] leading-9 font-semibold tracking-[-.5px]">Browse</h1>
            <Link href="/map" className="btn-sm flex items-center gap-2">
              <Icon t="Map" size={16} /> Map
            </Link>
          </div>

          {/* What to browse: one clear choice first */}
          <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-bd -mx-1 px-1">
            {[["All", "Everything"], ["Destinations", "Places"], ["Activities", "Things to do"], ["Stays", "Stays"], ["Dining", "Food"], ["Transport", "Getting around"]].map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)}
                className={`px-3.5 py-2.5 -mb-px border-b-2 font-semibold whitespace-nowrap transition-colors ${tab === k ? "border-tx text-tx" : "border-transparent text-tx2 hover:text-tx"}`}>
                {label}
              </button>
            ))}
          </div>

          <FilterBar
            search={<SearchBox value={search.q} onChange={setQuery} placeholder={tab === "All" ? "Search places, activities, stays, food..." : `Search ${({ Destinations: "places", Activities: "things to do", Stays: "stays", Dining: "food", Transport: "rides and routes" })[tab]}...`} />}
            quick={subChips.length > 0 && <Chips small options={subChips.map((c) => [c, c === "All" ? "All types" : c])} value={subCat} onChange={setSubCat} />}
            advancedCount={[region, priceCap, EXTRA ? extra : "All", minStars].filter((x) => x !== "All").length + tags.length + (sortBy !== "rec" ? 1 : 0)}
            pills={pills.filter((p) => p.key !== "q" && p.key !== "c")} onClearAll={clearAll}
            count={totalCount} noun="result"
          >
            <Select label="Region" value={region} onChange={setRegion} options={regions.map((rg) => [rg, rg === "All" ? "All regions" : rg])} />
            <Select label="Price" value={priceCap} onChange={setPriceCap} options={PRICE_OPTS(fmt)} />
            {EXTRA && <Select label={EXTRA[0]} value={extra} onChange={setExtra} options={EXTRA[1]} />}
            <Select label="Traveler rating" value={minStars} onChange={setMinStars} options={RATING_OPTS} />
            <Select label="Sort" value={sortBy} onChange={setSortBy} options={[["rec", "Recommended"], ["rating", "Traveler rating"], ["low", "Price: low to high"], ["high", "Price: high to low"], ["az", "Name: A to Z"]]} />
            {FEATURES[tab] ? <TagFilter groups={FEATURES[tab]} value={tags} onChange={setTags} confirmedOnly={confirmedOnly} onConfirmedOnly={setConfirmedOnly} /> : tab === "All" && <p className="sm:col-span-2 lg:col-span-4 lab text-tx2">Pick Places, Things to do, Stays or Food above to filter by features like dietary options, amenities or pet friendly.</p>}
          </FilterBar>

          {/* Destinations Section */}
          {showDests && dests.length > 0 && (
            <section className="flex flex-col gap-3">
              {tab === "All" && <h2 className="text-lg font-semibold">Destinations ({dests.length})</h2>}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {cap(dests).map((d) => {
                  // Only a destination (a city or area) gets a trip estimate. A single place shows
                  // where it is instead (QA review 3.3).
                  const est = destinationEstimate(db, d);
                  const home = !isMain(d) && destinationOf(db, d);
                  return (
                    <button
                      key={d.DestinationID}
                      type="button"
                      onClick={() => r.push(`/destinations/${d.DestinationID}`)}
                      className="card-hover overflow-hidden flex flex-col text-left"
                    >
                      <div className="h-[140px] w-full overflow-hidden">
                        {d.ImageURL ? (
                          <Img src={d.ImageURL} alt={d.DestinationName} icon="Nature" className="h-full w-full object-cover fx-img-zoom" />
                        ) : (
                          <div className="h-full bg-bg2 grid place-items-center fx-img-zoom">
                            <Icon t="Map" size={44} />
                          </div>
                        )}
                      </div>
                      <div className="p-4 flex-1 flex flex-col gap-1.5 w-full">
                        <div className="flex items-center justify-between gap-2">
                          <span className="lab text-tx2 truncate">{[d.City, d.Region].filter(Boolean).join(" · ")}</span>
                          <span className="flex gap-1">
                            <span className="badge bg-af text-br">{isMain(d) ? "Destination" : "Place"}</span>
                            {d.Status === "Limited" && <span className="badge bg-ebg text-efg">Limited catalog</span>}
                          </span>
                        </div>
                        <div className="font-semibold text-base">{d.DestinationName}</div>
                        <p className="text-tx2 text-xs line-clamp-2">
                          {cleanDescription(d) || "Explore activities, stays, and local dining."}
                        </p>
                        <div className="mt-auto pt-2 border-t border-bd flex items-center justify-between w-full">
                          <span className="text-xs text-tx2">
                            {est ? `Est. ${fmt(est.total)} · ${est.days} days, ${est.travelers} travelers` : home && home !== d ? `Place in ${home.DestinationName}` : d.Accessibility || "Road access"}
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
                      onKeyDown={onActivate(() => setSelPoi(a))}
                      className="card-hover p-4 flex items-center gap-3.5 cursor-pointer text-left"
                    >
                      <Thumb src={a.ImageURL || pl?.ImageURL} icon={a.ActivityType} size={58} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                          <span className="badge bg-af text-br">{a.ActivityType}</span>
                        </div>
                        <div className="font-semibold truncate">{a.ActivityName}</div>
                        <div className="lab text-tx2 truncate">
                          {priceText(a, "activity", fmt, db.system_rule)} · {a.Duration ? fD(a.Duration) : "Flexible"} · {pl?.DestinationName}
                        </div>
                        <div className="lab text-tx2">{ratingLine(db, "activity", a.ActivityID)}</div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => toggleQueue(e, a)}
                          className={`btn-sm ${queued ? "!bg-tx !text-white !border-tx" : ""}`}
                        >
                          {queued ? "✓ Added" : "+ Add to trip"}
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
                        </div>
                        <div className="font-semibold truncate">{s.AccommodationName}</div>
                        <div className="lab text-tx2 truncate">
                          {priceText(s, "lodging", fmt, db.system_rule)} · {[pl?.DestinationName, s.Address].filter(Boolean).join(" · ")}
                        </div>
                        <div className="lab text-tx2">{ratingLine(db, "lodging", s.AccommodationID)}</div>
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
                        </div>
                        <div className="font-semibold truncate">{m.MealName}</div>
                        <div className="lab text-tx2 truncate">
                          {priceText(m, "meal", fmt, db.system_rule)} · {pl?.DestinationName}
                        </div>
                        <div className="lab text-tx2">{ratingLine(db, "meal", m.MealID)}</div>
                      </div>
                      <span className="text-br font-medium text-xs whitespace-nowrap">Details →</span>
                    </button>
                  );
                })}
              </div>
              <SeeAll k="Dining" n={meals.length} />
            </section>
          )}

          {/* Transport Section */}
          {showTrans && trans.length > 0 && (
            <section className="grid gap-3 md:grid-cols-2">
              {trans.map((t) => { const pl = place(db, t.DestinationID); return (
                <button key={t.TransportID} type="button" onClick={() => setSelTr(t)} className="card-hover p-4 flex items-center gap-3.5 text-left">
                  <div className="w-[58px] h-[58px] rounded-xl bg-bg2 grid place-items-center shrink-0 font-semibold text-xs">{t.TransportType}</div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{t.RouteDescription || `${t.TransportType} in ${pl?.DestinationName}`}</div>
                    <div className="lab text-tx2 truncate">{priceText(t, "transport", fmt, db.system_rule)}{t.EstimatedDuration ? ` · ${fD(t.EstimatedDuration)}` : ""} · {pl?.DestinationName}</div>
                    <div className="lab text-tx2">{ratingLine(db, "transport", t.TransportID)}</div>
                  </div>
                  <span className="text-br font-medium text-xs whitespace-nowrap">Details →</span>
                </button>); })}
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
      {selTr && <Modal onClose={() => setSelTr(null)}>
        <span className="badge bg-af text-br">{selTr.TransportType}</span>
        <h2 className="text-[22px] font-semibold mt-1">{selTr.RouteDescription || `${selTr.TransportType} in ${place(db, selTr.DestinationID)?.DestinationName}`}</h2>
        <dl className="mt-2 text-sm">{[["Where", place(db, selTr.DestinationID)?.DestinationName], ["Operator", selTr.ProviderName || "Not listed yet"], ["Fare", priceText(selTr, "transport", fmt, db.system_rule)], ["Travel time", selTr.EstimatedDuration ? fD(selTr.EstimatedDuration) : "Not listed yet"]].map(([k, v]) => <div key={k} className="row"><dt className="text-tx2">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>
        <PlaceExtras kind="transport" item={selTr} id={selTr.TransportID} place={place(db, selTr.DestinationID)} />
        <Ends><button className="btn" onClick={() => setSelTr(null)}>Close</button></Ends>
      </Modal>}
    </Shell>
  );
}
