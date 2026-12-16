// Phase 7: Automatic Feedback Processing & Listing Verification

/**
 * Automatically categorizes submitted feedback, updates personal preference
 * signals (without generalizing a single bad provider to an entire category),
 * creates listing verification requests for inaccuracies (without auto-publishing),
 * and immediately escalates safety complaints to Critical priority.
 */
export function processFeedback(feedback, userPref = {}) {
  const actions = [];
  let verificationRequest = null;
  const updatedSignals = {
    strengthenedTags: [],
    penalizedListings: [],
  };

  const isSafety = Boolean(feedback.IsSafetyIssue || feedback.FeedbackScope === "SafetyComplaint");
  const isInaccuracy = feedback.FeedbackScope === "InaccuracyReport";
  const priority = isSafety ? "Critical" : feedback.PriorityLevel || "Normal";

  actions.push({
    ActionType: "Categorized",
    ActionDetails: `Categorized as ${feedback.FeedbackScope} (${feedback.FeedbackCategory || "General"}) with priority ${priority}.`,
    ProcessedAutomatically: true,
  });

  // 1. Immediate safety escalation on the very first report
  if (isSafety) {
    actions.push({
      ActionType: "SafetyEscalation",
      ActionDetails: `Escalated safety complaint for ${feedback.TargetType || "listing"} #${feedback.TargetID ?? "N/A"} to Critical priority.`,
      ProcessedAutomatically: true,
    });
  }

  // 2. Public listing inaccuracy -> create verification request (never mutate public catalog directly)
  if (isInaccuracy && feedback.TargetType && feedback.TargetID != null) {
    verificationRequest = {
      FeedbackID: feedback.FeedbackID ?? null,
      TargetType: feedback.TargetType,
      TargetID: feedback.TargetID,
      ReportedField: feedback.ReportedField || "General",
      ReportedIssue: feedback.Message,
      Status: "Pending",
      PriorityLevel: priority,
    };
    actions.push({
      ActionType: "VerificationRequest",
      ActionDetails: `Created pending verification request for ${feedback.TargetType} #${feedback.TargetID}. Public catalog unchanged until verified.`,
      ProcessedAutomatically: true,
    });
  }

  // 2b. A report with no linked listing is still kept for an administrator, never dropped silently.
  if (isInaccuracy && !(feedback.TargetType && feedback.TargetID != null)) {
    actions.push({
      ActionType: "ManualReview",
      ActionDetails: "Inaccuracy report has no linked listing. Queued for administrator review.",
      ProcessedAutomatically: true,
    });
  }

  // 3. Personal preference signal update (distinguishing specific establishment vs category)
  if (feedback.Rating != null && !isInaccuracy && !isSafety) {
    if (feedback.Rating >= 4 && feedback.ActivityType) {
      updatedSignals.strengthenedTags.push(feedback.ActivityType);
      actions.push({
        ActionType: "PreferenceUpdate",
        ActionDetails: `Strengthened personal affinity for ${feedback.ActivityType} based on ${feedback.Rating}/5 rating.`,
        ProcessedAutomatically: true,
      });
    } else if (feedback.Rating <= 2 && feedback.TargetID != null) {
      // Penalize only the specific establishment/listing, NOT the entire activity/food category
      updatedSignals.penalizedListings.push({ targetType: feedback.TargetType, targetId: feedback.TargetID });
      actions.push({
        ActionType: "PreferenceUpdate",
        ActionDetails: `Lowered ranking for specific ${feedback.TargetType || "listing"} #${feedback.TargetID}; category preference preserved.`,
        ProcessedAutomatically: true,
      });
    }
  }

  return {
    priority,
    actions,
    verificationRequest,
    updatedSignals,
    userPrefSnapshot: { ...userPref },
  };
}
