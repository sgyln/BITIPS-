"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Shell from "@/components/Shell";
import MapView from "@/components/MapView";
import PoiModal from "@/components/PoiModal";
import CatalogItemModal from "@/components/CatalogItemModal";
import QueuedBar from "@/components/QueuedBar";
import { Ends, Icon, Img, Modal, Thumb, onActivate } from "@/components/ui";
import { Chips, DURATIONS, EmptyResults, FEATURES, FilterBar, PRICE_OPTS, RATING_OPTS, SearchBox, Select, TagFilter, matchDuration, matchPrice, priceLabel, sortBy } from "@/components/Filters";
import PlaceExtras, { ratingLine } from "@/components/PlaceExtras";
import { ATTRIBUTES, hasAll, reviewStats } from "@/lib/attributes";
import { useApp } from "@/components/Providers";
import { BD } from "@/lib/consts";
import { activeActivities, catalog, destinationEstimate, destinationOf, fD, fT, isMain, place } from "@/lib/engine";
import { priceText } from "@/lib/pricing";
import { targetMatches,destKey } from "@/lib/day-destinations";
import { travelerCatalog } from "@/lib/catalog";
import { cleanDescription } from "@/lib/catalog";
import useStartPlan from "@/components/useStartPlan";

export default function DestinationDetailPage() {
  const { id } = useParams();
  const destId = Number(id);
  const { db, fmt, picks, setPicks, toast } = useApp();
  const start = useStartPlan();

  const [tab, setTabRaw] = useState("Overview");
  const [fq, setFq] = useState(""), [fType, setFType] = useState("All"), [fPrice, setFPrice] = useState("All"), [fSort, setFSort] = useState("rec"), [fExtra, setFExtra] = useState("All");
  const [tags, setTags] = useState([]), [confirmedOnly, setConfirmedOnly] = useState(false), [minStars, setMinStars] = useState("All"), [selTr, setSelTr] = useState(null);
  const resetF = () => { setFq(""); setFType("All"); setFPrice("All"); setFExtra("All"); setTags([]); setMinStars("All"); setConfirmedOnly(false); };
  const setTab = (t) => { setTabRaw(t); resetF(); setFSort("rec"); };
  const [selPoi, setSelPoi] = useState(null);
  const [selItem, setSelItem] = useState(null);

  const dest = db ? place(db, destId) : null;

  const data = useMemo(() => {
    if (!db || !dest) return null;

    // A single place (a church, a beach) belongs to a destination. Plans start from that destination.
    const main = destinationOf(db, dest) || dest;
    const c=travelerCatalog(db),matches=row=>targetMatches(db,destKey(main.DestinationID),row.DestinationID);
    const regionCat={activities:c.activities.filter(matches),stays:c.stays.filter(matches),meals:c.meals.filter(matches),transports:c.transports.filter(t=>matches(t)||[t.OriginCity,t.DestinationCity].includes(main.City))};
    const directActs = activeActivities(db).filter((a) => a.DestinationID === dest.DestinationID);
    // A place shows only its own activities, never the whole region's (QA review 3.3).
    const acts = isMain(dest) ? regionCat.activities : directActs;
    const stays = regionCat.stays;
    const meals = regionCat.meals;
    const transports = regionCat.transports;
    const bench = destinationEstimate(db, dest);
    const nearby = db.destination.filter((d) => d.Status !== "Archived" && targetMatches(db,destKey(main.DestinationID),d) && d.Latitude != null);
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
  // Feature tags and real traveler ratings, the same as on Browse.
  const ok = (kind, row, id) => hasAll(db, kind, row, tags, { confirmedOnly }) && (minStars === "All" || (reviewStats(db, kind, id).avg || 0) >= Number(minStars));
  const avgOf = (kind, id) => reviewStats(db, kind, id).avg || 0;
  const fActs = sortBy(acts.filter((a) => (fType === "All" || a.ActivityType === fType) && matchPrice(fPrice, a.ActivityCost) && matchDuration(fExtra, a.Duration) && ok("activity", a, a.ActivityID) && txt(a.ActivityName, a.Description, place(db, a.DestinationID)?.DestinationName)), fSort, (a) => a.ActivityCost, (a) => a.ActivityName, (a) => avgOf("activity", a.ActivityID));
  const fStays = sortBy(stays.filter((x) => (fType === "All" || x.AccommodationType === fType) && matchPrice(fPrice, x.PricePerNight) && ok("lodging", x, x.AccommodationID) && txt(x.AccommodationName, x.Address, place(db, x.DestinationID)?.DestinationName)), fSort, (x) => x.PricePerNight, (x) => x.AccommodationName, (x) => avgOf("lodging", x.AccommodationID));
  const fMeals = sortBy(meals.filter((x) => (fType === "All" || x.MealType === fType) && matchPrice(fPrice, x.Price) && (fExtra === "All" || x.Cuisine === fExtra) && ok("meal", x, x.MealID) && txt(x.MealName, x.Description, x.Cuisine)), fSort, (x) => x.Price, (x) => x.MealName, (x) => avgOf("meal", x.MealID));
  const fTrans = sortBy(transports.filter((x) => (fType === "All" || x.TransportType === fType) && (minStars === "All" || avgOf("transport", x.TransportID) >= Number(minStars)) && txt(x.TransportType, x.RouteDescription, x.ProviderName)), fSort, (x) => x.Fare, (x) => x.TransportType, (x) => avgOf("transport", x.TransportID));
  const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort();
  const cnt = (arr, key) => (t) => [t, t, t === "All" ? arr.length : arr.filter((x) => x[key] === t).length];
  const FCFG = {
    Activities: { ph: "Search activities...", types: ["All", ...uniq(acts.map((a) => a.ActivityType))].map(cnt(acts, "ActivityType")), extra: DURATIONS, extraLabel: "Length", n: fActs.length, noun: ["activity", "activities"], features: FEATURES.Activities },
    Stays: { ph: "Search stays or addresses...", types: ["All", ...uniq(stays.map((x) => x.AccommodationType))].map(cnt(stays, "AccommodationType")), n: fStays.length, noun: "stay", features: FEATURES.Stays },
    Dining: { ph: "Search dishes or cuisine...", types: ["All", ...uniq(meals.map((x) => x.MealType))].map(cnt(meals, "MealType")), extra: [["All", "Any cuisine"], ...uniq(meals.map((x) => x.Cuisine)).map((c) => [c, c])], extraLabel: "Cuisine", n: fMeals.length, noun: "option", features: FEATURES.Dining },
    Transport: { ph: "Search routes or providers...", types: ["All", ...uniq(transports.map((x) => x.TransportType))].map(cnt(transports, "TransportType")), n: fTrans.length, noun: "option", noPrice: true },
  }[tab];
  const fPills = FCFG ? [
    fq && { key: "q", label: `“${fq.trim()}”`, clear: () => setFq("") },
    fType !== "All" && { key: "t", label: fType, clear: () => setFType("All") },
    fPrice !== "All" && { key: "p", label: priceLabel(fPrice, fmt), clear: () => setFPrice("All") },
    fExtra !== "All" && FCFG.extra && { key: "e", label: FCFG.extra.find(([v]) => v === fExtra)?.[1], clear: () => setFExtra("All") },
    minStars !== "All" && { key: "s", label: RATING_OPTS.find(([v]) => v === minStars)?.[1], clear: () => setMinStars("All") },
    ...tags.map((c) => ({ key: `t:${c}`, label: ATTRIBUTES[c]?.label || c, clear: () => setTags(tags.filter((x) => x !== c)) })),
  ].filter(Boolean) : [];
  const cleanDesc = cleanDescription(dest);
  const mapStops = nearby.map((d) => ({ id: d.DestinationID, lat: d.Latitude, lng: d.Longitude, name: d.DestinationName }));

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

  const tabs = [
    ["Overview", "Overview"],
    ["Activities", "Things to do"],
    ["Stays", "Stays"],
    ["Dining", "Food"],
    ["Transport", "Getting around"],
  ];

  return (
    <Shell active="Browse">
      <main className="flex-1 overflow-auto">
        {/* Hero */}
        <div className="relative bg-tx text-white">
          {dest.ImageURL ? (
            <Img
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
          {dest.ImageURL && dest.ImageCredit && <a className="absolute bottom-1.5 right-3 z-10 text-[11px] text-white/80 hover:text-white underline" href={dest.ImageSourceURL || undefined} target="_blank" rel="noopener noreferrer">Photo: {dest.ImageCredit}</a>}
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
                {dest.Status === "Limited" ? "Limited catalog coverage" : "Pilot Coverage"}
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
                {main.Status !== "Archived" && <button
                  onClick={() => start(main.DestinationID)}
                  className="h-11 px-6 rounded-full bg-hi text-tx font-semibold text-sm hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  Plan a trip here →
                </button>}
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="max-w-[1120px] mx-auto px-4 md:px-10 py-6 flex flex-col gap-6">
          <p className="text-tx2 text-sm">
            {bench
              ? <>Estimated trip cost: <b className="text-tx">{fmt(bench.total)}</b> for {bench.days} days and {bench.travelers} travelers, as a guide from the stays, meals and rides listed here.</>
              : !isMain(dest)
                ? <>This is a place to visit{main !== dest ? <> in <Link href={`/destinations/${main.DestinationID}`} className="text-br font-semibold">{main.DestinationName}</Link></> : null}. {acts.length ? `Entry and activity prices are listed below.` : "No priced activities are listed here yet."}</>
                : "Map browsing only for now."}
            {dest.Accessibility === "Boat" ? " Reached by boat." : ""}
          </p>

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
            <FilterBar
              search={<SearchBox value={fq} onChange={setFq} placeholder={FCFG.ph} />}
              quick={FCFG.types.length > 2 && <Chips small options={FCFG.types.map(([v, l]) => [v, v === "All" ? "All types" : l])} value={fType} onChange={setFType} />}
              advancedCount={[FCFG.noPrice ? "All" : fPrice, FCFG.extra ? fExtra : "All", minStars].filter((x) => x !== "All").length + tags.length + (fSort !== "rec" ? 1 : 0)}
              pills={fPills.filter((p) => p.key !== "q" && p.key !== "t")} onClearAll={resetF}
            >
              {!FCFG.noPrice && <Select label="Price" value={fPrice} onChange={setFPrice} options={PRICE_OPTS(fmt)} />}
              {FCFG.extra && <Select label={FCFG.extraLabel} value={fExtra} onChange={setFExtra} options={FCFG.extra} />}
              <Select label="Traveler rating" value={minStars} onChange={setMinStars} options={RATING_OPTS} />
              <Select label="Sort" value={fSort} onChange={setFSort} options={[["rec", "Recommended"], ["rating", "Traveler rating"], ["low", "Price: low to high"], ["high", "Price: high to low"], ["az", "Name: A to Z"]]} />
              {FCFG.features && <TagFilter groups={FCFG.features} value={tags} onChange={setTags} confirmedOnly={confirmedOnly} onConfirmedOnly={setConfirmedOnly} />}
            </FilterBar>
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
                  <div className="text-sm mt-2">{ratingLine(db, "destination", dest.DestinationID)}</div>
                  <PlaceExtras kind="destination" item={dest} id={dest.DestinationID} place={dest} />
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
                          onKeyDown={onActivate(() => setSelPoi(a))}
                          className="flex items-center gap-3 p-2.5 rounded-2xl border border-bd hover:bg-bg2/60 transition-colors cursor-pointer"
                        >
                          <Thumb src={a.ImageURL || place(db, a.DestinationID)?.ImageURL} icon={a.ActivityType} size={48} />
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold truncate">{a.ActivityName}</div>
                            <div className="lab text-tx2">
                              {a.ActivityType} · {priceText(a, "activity", fmt, db.system_rule)} · {a.Duration ? fD(a.Duration) : "Flexible"}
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
                      onKeyDown={onActivate(() => setSelPoi(a))}
                      className="card-hover overflow-hidden flex flex-col cursor-pointer text-left"
                    >
                      <div className="h-[150px] w-full overflow-hidden">
                        {a.ImageURL || pl?.ImageURL ? (
                          <Img src={[a.ImageURL, pl?.ImageURL, dest.ImageURL]} alt={a.ActivityName} icon={a.ActivityType} className="h-full w-full object-cover fx-img-zoom" />
                        ) : (
                          <div className="h-full bg-bg2 grid place-items-center fx-img-zoom">
                            <Icon t={a.ActivityType} size={48} />
                          </div>
                        )}
                      </div>
                      <div className="p-4 flex-1 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="badge bg-af text-br">{a.ActivityType}</span>
                        </div>
                        <div className="font-semibold text-base leading-snug">{a.ActivityName}</div>
                        {a.Description && <p className="text-tx2 text-xs line-clamp-2">{a.Description}</p>}
                        <div className="mt-auto pt-2 border-t border-bd flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-sm">{priceText(a, "activity", fmt, db.system_rule)}</div>
                            <div className="lab text-tx2">{a.OpeningTime ? `${fT(a.OpeningTime)} · ` : ""}{a.Duration ? fD(a.Duration) : "Flexible"}</div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => toggleQueue(e, a)}
                            className={`btn-sm ${queued ? "!bg-tx !text-white !border-tx" : ""}`}
                          >
                            {queued ? "✓ Added" : "+ Add to trip"}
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
                        <Img src={[s.ImageURL, pl?.ImageURL, dest.ImageURL]} alt={s.AccommodationName} icon="Stay" className="h-[150px] w-full object-cover" />
                      ) : (
                        <div className="h-[150px] bg-bg2 grid place-items-center">
                          <Icon t="Stay" size={48} />
                        </div>
                      )}
                      <div className="p-4 flex-1 flex flex-col gap-2 w-full">
                        <div className="flex items-center justify-between gap-2">
                          <span className="badge bg-af text-br">{s.AccommodationType}</span>
                        </div>
                        <div className="font-semibold text-base leading-snug">{s.AccommodationName}</div>
                        <div className="lab text-tx2 truncate">{[pl?.DestinationName, s.Address].filter(Boolean).join(" · ")}</div>
                        <div className="mt-auto pt-2 border-t border-bd flex items-center justify-between w-full">
                          <span className="font-semibold text-sm">{priceText(s, "lodging", fmt, db.system_rule)}</span>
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
                        <Img src={[m.ImageURL, pl?.ImageURL, dest.ImageURL]} alt={m.MealName} icon="Culinary" className="h-[150px] w-full object-cover" />
                      ) : (
                        <div className="h-[150px] bg-bg2 grid place-items-center">
                          <Icon t="Culinary" size={48} />
                        </div>
                      )}
                      <div className="p-4 flex-1 flex flex-col gap-2 w-full">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="badge bg-ev text-ok">{m.MealType}</span>
                        </div>
                        <div className="font-semibold text-base leading-snug">{m.MealName}</div>
                        {m.Description && <p className="text-tx2 text-xs line-clamp-2">{m.Description}</p>}
                        <div className="mt-auto pt-2 border-t border-bd flex items-center justify-between w-full">
                          <span className="font-semibold text-sm">{priceText(m, "meal", fmt, db.system_rule)}</span>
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
                  <button type="button" key={t.TransportID} onClick={() => setSelTr(t)} className="box card-hover text-left flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold">{t.TransportType}</div>
                      <div className="lab text-tx2">{t.RouteDescription || place(db, t.DestinationID)?.DestinationName || dest.Region}</div>
                      <div className="lab text-tx2">{ratingLine(db, "transport", t.TransportID)} · Details →</div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold text-br">{priceText(t, "transport", fmt, db.system_rule)}</div>
                    </div>
                  </button>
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
      {selTr && <Modal onClose={() => setSelTr(null)}>
        <span className="badge bg-af text-br">{selTr.TransportType}</span>
        <h2 className="text-[22px] font-semibold mt-1">{selTr.RouteDescription || `${selTr.TransportType} in ${dest.Region}`}</h2>
        <dl className="mt-2 text-sm">{[["Operator", selTr.ProviderName || "Not listed yet"], ["Fare", priceText(selTr, "transport", fmt, db.system_rule)], ["Travel time", selTr.EstimatedDuration ? fD(selTr.EstimatedDuration) : "Not listed yet"]].map(([k, v]) => <div key={k} className="row"><dt className="text-tx2">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>
        <PlaceExtras kind="transport" item={selTr} id={selTr.TransportID} place={place(db, selTr.DestinationID)} />
        <Ends><button className="btn" onClick={() => setSelTr(null)}>Close</button></Ends>
      </Modal>}
      {selItem && <CatalogItemModal kind={selItem.kind} item={selItem.item} onClose={() => setSelItem(null)} />}
    </Shell>
  );
}
