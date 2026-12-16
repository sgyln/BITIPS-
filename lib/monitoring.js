// Phase 8: Itinerary Monitoring & Sequential Trip Execution

const RESOLVED_STATUSES = new Set(["Completed", "Skipped", "Cancelled"]);

/**
 * Advances an itinerary item's status with sequential progression rules.
 * - A skipped or cancelled item cannot be marked Completed directly without resetting.
 * - Sequential items require prior scheduled stops on the same day to be resolved first.
 */
export function advanceItemStatus(dayItems = [], targetItemId, nextStatus, reason = null) {
  const ordered = [...dayItems].sort((a, b) => (a.SequenceNumber || 0) - (b.SequenceNumber || 0));
  const idx = ordered.findIndex((i) => i.ItineraryItemID === targetItemId);
  if (idx === -1) return { ok: false, error: "Itinerary item not found." };

  const target = ordered[idx];
  if (target.ItemStatus === "Skipped" && nextStatus === "Completed") {
    return { ok: false, error: "A skipped activity cannot be marked as completed." };
  }
  if (target.ItemStatus === "Cancelled" && nextStatus === "Completed") {
    return { ok: false, error: "A cancelled activity cannot be marked as completed." };
  }

  if (nextStatus === "Completed" || nextStatus === "In progress") {
    const unresolvedPrior = ordered.slice(0, idx).find((i) => !RESOLVED_STATUSES.has(i.ItemStatus));
    if (unresolvedPrior) {
      return {
        ok: false,
        error: `Resolve prior item (#${unresolvedPrior.SequenceNumber}) before starting or completing this item.`,
      };
    }
  }

  target.ItemStatus = nextStatus;
  if (nextStatus === "Completed") target.CompletedAt = new Date().toISOString();
  if (nextStatus === "Skipped" && reason) target.SkippedReason = reason;
  return { ok: true, item: target };
}

/**
 * Reviews are only allowed/prompted after an activity or visit is Completed,
 * never required for Skipped or Cancelled items.
 */
export function canReviewItem(item) {
  return Boolean(item && item.ItemStatus === "Completed");
}

/**
 * Checks whether all scheduled items for a day are resolved
 * (Completed, Skipped, or Cancelled) so end-of-day feedback can be prompted.
 */
export function isDayResolved(dayItems = []) {
  if (!dayItems.length) return false;
  return dayItems.every((i) => RESOLVED_STATUSES.has(i.ItemStatus));
}
