"use client";
import { useApp } from "@/components/Providers";
import { destinationFor } from "@/lib/catalog";
import { mainDestinations, place } from "@/lib/engine";
import useStartPlan from "@/components/useStartPlan";

export default function QueuedBar({ defaultDestId }) {
  const { db, picks, setPicks, toast } = useApp();
  const start = useStartPlan();
  if (!picks.length) return null;

  const firstAct = db.activity.find((a) => a.ActivityID === picks[0]);
  const firstPlace = firstAct ? place(db, firstAct.DestinationID) : null;
  const targetMain =
    destinationFor(db,firstPlace)?.DestinationID ||
    defaultDestId ||
    mainDestinations(db).find((d) => d.Status === "Active")?.DestinationID;

  return (
    <div className="sticky bottom-3 z-30 mx-auto max-w-[1120px] px-4 md:px-8 pointer-events-none fx-frame-enter">
      <div className="pointer-events-auto fx-glass-dark text-white rounded-2xl px-4 py-3 shadow-lg border border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-full bg-hi text-tx font-semibold grid place-items-center text-xs shrink-0">
            {picks.length}
          </span>
          <div className="min-w-0">
            <div className="font-semibold text-sm truncate">
              {picks.length} place{picks.length === 1 ? "" : "s"} saved for your trip
            </div>
            <div className="text-xs text-white/70 truncate">
              {firstPlace ? `Starting around ${firstPlace.City || firstPlace.Region}` : "Ready to include in your itinerary"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPicks([]);
              toast("Saved places cleared");
            }}
            className="px-3 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => start(targetMain, "Trip")}
            className="px-4 py-2 rounded-full bg-hi text-tx font-semibold text-xs hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            Plan my trip →
          </button>
        </div>
      </div>
    </div>
  );
}
