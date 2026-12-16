"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Shell from "@/components/Shell";
import PoiModal from "@/components/PoiModal";
import QueuedBar from "@/components/QueuedBar";
import { Icon, Thumb } from "@/components/ui";
import { useApp } from "@/components/Providers";
import { activeActivities, benchmark, mainDestinations, place } from "@/lib/engine";
import useStartPlan, { PLAN_MODES } from "@/components/useStartPlan";

const BG = [
  "linear-gradient(135deg,#8a6a4a,#d1b383)",
  "linear-gradient(135deg,#7f8f5a,#d6c58b)",
  "linear-gradient(135deg,#4f7a5a,#a9c9a0)",
];

const QUICK_CATS = [
  { label: "Destinations", tab: "Destinations", c: "All" },
  { label: "Heritage", tab: "Activities", c: "Heritage" },
  { label: "Culinary", tab: "Activities", c: "Culinary" },
  { label: "Nature", tab: "Activities", c: "Nature" },
  { label: "Coastal", tab: "Activities", c: "Coastal" },
  { label: "Stays", tab: "Stays", c: "All" },
];

export default function ExplorePage() {
  const r = useRouter();
  const start = useStartPlan();
  const { db, setSearch, fmt } = useApp();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [selPoi, setSelPoi] = useState(null);
  const boxRef = useRef(null);

  useEffect(() => {
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (!db) return null;

  const s = q.trim().toLowerCase();
  const mains = mainDestinations(db);
  const allDests = db.destination.filter((d) => d.Status !== "Archived");
  const allActs = activeActivities(db);

  const destMatches = (s
    ? allDests.filter((d) =>
        `${d.DestinationName} ${d.City} ${d.Region}`.toLowerCase().includes(s)
      )
    : mains
  ).slice(0, 5);

  const actMatches = s
    ? allActs
        .filter((a) =>
          `${a.ActivityName} ${a.ActivityType} ${place(db, a.DestinationID)?.DestinationName || ""}`
            .toLowerCase()
            .includes(s)
        )
        .slice(0, 4)
    : [];

  const feat = mains.filter((d) => d.Status === "Active").slice(0, 6);
  const popularActs = allActs.slice(0, 6);

  const runSearch = () => {
    const trimmed = q.trim();
    if (!trimmed) {
      setSearch({ q: "", c: "All", tab: "All" });
      r.push("/search");
      return;
    }
    setOpen(false);
    setSearch({ q: trimmed, c: "All", tab: "All" });
    r.push("/search");
  };

  const browseCategory = (tab, c) => {
    setSearch({ q: "", c, tab });
    r.push("/search");
  };

  return (
    <Shell active="Explore">
      <main className="flex-1 overflow-auto">
        {/* Hero */}
        <div
          className="fx-hero-glow px-5 pt-10 md:px-16 md:pt-14 pb-12 text-white"
          style={{
            background:
              "radial-gradient(circle at 80% 20%,rgba(255,255,255,.08),transparent 40%),linear-gradient(135deg,#4a3526,#2a1f17 60%,#5a4130)",
          }}
        >
          <h1 className="text-[32px] leading-10 md:text-[44px] md:leading-[52px] tracking-[-1px] font-semibold max-w-[660px] mb-6">
            Plan Your Complete Trip Within Your Budget
          </h1>

          <div ref={boxRef} className="relative max-w-[640px]">
            <div className="flex items-center gap-2.5 bg-white rounded-full py-1.5 pl-[22px] pr-1.5 text-tx shadow-lg">
              <input
                className="flex-1 min-w-0 outline-none bg-transparent"
                placeholder="Search destinations, activities, or cities..."
                value={q}
                autoComplete="off"
                onFocus={() => setOpen(true)}
                onChange={(e) => {
                  setQ(e.target.value);
                  setOpen(true);
                }}
                onKeyDown={(e) => e.key === "Enter" && runSearch()}
              />
              {q && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQ("")}
                  className="text-tx2 hover:text-tx px-1.5"
                >
                  ✕
                </button>
              )}
              <button className="btn-p h-11" onClick={runSearch}>
                Search
              </button>
            </div>

            {/* Live Search Dropdown */}
            {open && (destMatches.length > 0 || actMatches.length > 0) && (
              <div className="absolute left-0 right-0 z-40 bg-white text-tx rounded-2xl mt-2 p-2 shadow-xl border border-bd max-h-[360px] overflow-auto">
                {destMatches.length > 0 && (
                  <div>
                    <div className="lab text-tx2 px-3 py-1 uppercase">
                      {s ? "Destinations" : "Popular Destinations"}
                    </div>
                    {destMatches.map((d) => (
                      <Link
                        key={d.DestinationID}
                        href={`/destinations/${d.DestinationID}`}
                        onClick={() => setOpen(false)}
                        className="px-3 py-2 rounded-xl hover:bg-bg2 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Thumb src={d.ImageURL} alt={d.DestinationName} size={36} />
                          <div className="min-w-0">
                            <div className="font-medium truncate">{d.DestinationName}</div>
                            <div className="lab text-tx2 truncate">{[d.City, d.Region].filter(Boolean).join(" · ")}</div>
                          </div>
                        </div>
                        <span className="lab text-br whitespace-nowrap">
                          {d.Status === "Limited" ? "Map only" : "View guide →"}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}

                {actMatches.length > 0 && (
                  <div className="mt-1 pt-1 border-t border-bd">
                    <div className="lab text-tx2 px-3 py-1 uppercase">Activities</div>
                    {actMatches.map((a) => (
                      <button
                        key={a.ActivityID}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          setSelPoi(a);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-bg2 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">{a.ActivityName}</div>
                          <div className="lab text-tx2 truncate">
                            {a.ActivityType} · {place(db, a.DestinationID)?.DestinationName}
                          </div>
                        </div>
                        <span className="lab text-br whitespace-nowrap">
                          {a.ActivityCost ? fmt(a.ActivityCost) : "Free"} →
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-1 pt-1 border-t border-bd">
                  <button
                    type="button"
                    onClick={runSearch}
                    className="w-full text-center py-2 rounded-xl text-br font-medium text-xs hover:bg-bg2 transition-colors"
                  >
                    Browse all catalog results{s ? ` for “${q.trim()}”` : ""} →
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quick Category Chips */}
          <div className="flex gap-2 items-center mt-5 flex-wrap">
            {QUICK_CATS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => browseCategory(item.tab, item.c)}
                className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-medium backdrop-blur-sm transition-colors"
              >
                {item.label}
              </button>
            ))}
            <Link
              href="/map"
              className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition-colors"
            >
              Interactive Map →
            </Link>
          </div>
        </div>

        {/* Featured Destinations */}
        <div className="px-5 md:px-16 py-8 max-w-[1280px] mx-auto flex flex-col gap-10">
          {/* Three ways to start, so nobody has to browse before they can plan */}
          <section>
            <h2 className="text-[22px] font-semibold">How do you want to plan?</h2>
            <p className="text-tx2 text-sm mb-4">Pick the way that suits you. You can still change anything after the itinerary is built.</p>
            <div className="grid gap-4 md:grid-cols-3">
              {PLAN_MODES.map(([mode, title, desc], i) => (
                <button key={mode} type="button" onClick={() => (mode === "ExploreAndGenerate" ? browseCategory("Activities", "All") : start(feat[0]?.DestinationID, mode))} className={`card-hover p-5 text-left flex flex-col gap-2 ${i === 0 ? "!border-tx/40" : ""}`}>
                  <span className="flex items-center gap-2"><span className="w-7 h-7 rounded-full bg-bg2 grid place-items-center font-semibold text-xs">{i + 1}</span>{i === 0 && <span className="badge bg-hi text-tx">Quickest</span>}</span>
                  <b className="text-base">{title}</b>
                  <span className="text-tx2 text-sm flex-1">{desc}</span>
                  <span className="text-br font-medium text-sm">{mode === "ExploreAndGenerate" ? "Start browsing →" : "Start →"}</span>
                </button>
              ))}
            </div>
          </section>

          <section>
            <div className="flex items-end justify-between gap-4 mb-4 flex-wrap">
              <div>
                <h2 className="text-[22px] font-semibold">Featured destinations</h2>
                <p className="text-tx2 text-sm">Click any destination to explore activities, stays, and local costs</p>
              </div>
              <Link href="/search" onClick={() => setSearch({ q: "", c: "All", tab: "Destinations" })} className="text-br font-medium text-sm hover:underline">
                Browse all destinations →
              </Link>
            </div>
            <div className="grid gap-6 grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))]">
              {feat.map((d, i) => {
                const b = benchmark(db, d.Region);
                return (
                  <div
                    key={d.DestinationID}
                    onClick={() => r.push(`/destinations/${d.DestinationID}`)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && r.push(`/destinations/${d.DestinationID}`)}
                    className="card-hover overflow-hidden text-left cursor-pointer flex flex-col"
                  >
                    <div className="h-[175px] w-full overflow-hidden">
                      {d.ImageURL ? (
                        <img src={d.ImageURL} alt={d.DestinationName} className="h-full w-full object-cover fx-img-zoom" />
                      ) : (
                        <div className="h-full grid place-items-center fx-img-zoom" style={{ background: BG[i % 3] }}>
                          <Icon t={["Heritage", "Heritage", "Nature"][i % 3]} size={72} color="rgba(255,255,255,.85)" />
                        </div>
                      )}
                    </div>
                    <div className="p-4 flex-1 flex flex-col gap-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <b className="text-base">{d.DestinationName}</b>
                        {b.rating > 0 && <span className="text-hi font-medium text-sm shrink-0">★ {b.rating.toFixed(1)}</span>}
                      </div>
                      <span className="text-tx2 text-xs">
                        {[d.City, d.Region].filter(Boolean).join(" · ")}
                      </span>
                      <span className="text-tx2 text-sm">
                        Avg. {fmt(b.avg)} / 3 days
                      </span>
                      <div className="mt-auto pt-3 border-t border-bd flex items-center justify-between gap-2">
                        <span className="text-br font-medium text-xs">Explore details →</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            start(d.DestinationID);
                          }}
                          className="btn-sm"
                        >
                          Plan trip
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Popular Activities */}
          {popularActs.length > 0 && (
            <section>
              <div className="flex items-end justify-between gap-4 mb-4 flex-wrap">
                <div>
                  <h2 className="text-[22px] font-semibold">Popular things to do</h2>
                  <p className="text-tx2 text-sm">Click any activity to view hours, pricing, and add it to your itinerary</p>
                </div>
                <Link href="/search" onClick={() => setSearch({ q: "", c: "All", tab: "Activities" })} className="text-br font-medium text-sm hover:underline">
                  Browse all activities →
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {popularActs.map((a) => {
                  const pl = place(db, a.DestinationID);
                  return (
                    <button
                      key={a.ActivityID}
                      type="button"
                      onClick={() => setSelPoi(a)}
                      className="card-hover p-3.5 flex items-center gap-3.5 text-left"
                    >
                      <Thumb src={a.ImageURL || pl?.ImageURL} icon={a.ActivityType} size={56} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="badge bg-af text-br">{a.ActivityType}</span>
                        </div>
                        <div className="font-semibold truncate">{a.ActivityName}</div>
                        <div className="lab text-tx2 truncate">
                          {a.ActivityCost ? fmt(a.ActivityCost) : "Free"} · {pl?.DestinationName}
                        </div>
                      </div>
                      <span className="text-br font-medium text-xs shrink-0">Info →</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
        <QueuedBar />
      </main>

      {selPoi && <PoiModal a={selPoi} onClose={() => setSelPoi(null)} />}
    </Shell>
  );
}
