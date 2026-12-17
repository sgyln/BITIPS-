// Keep the chosen planning method separate from navigation and store raw currency
// input until it can be validated and committed as a number.
import { MAX_BUDGET } from "./consts.js";

const METHODS = ["Trip", "Profile", "Manual"];
export const isPlanPath = mode => METHODS.includes(mode);
export const pathOf = mode => isPlanPath(mode) ? mode : "Trip";
export const planningEntry = mode => ({ path: pathOf(mode), methodChosen: isPlanPath(mode) });

const CORE_STEPS = [["where","Where & when"],["locations","Daily destinations"],["who","Who's going"],["budget","Budget"]];
export function planSteps(form, preferenceSteps = []) {
  return [
    ...(!form.methodChosen ? [["how","How to plan"]] : []),
    ...CORE_STEPS,
    ...(form.path==="Trip" ? [["scope","Trip or days"],...preferenceSteps,...(form.scope==="days"?[["days","Day by day"]]:[])] : []),
    ...(form.path==="Profile" ? [["saved","Your preferences"]] : []),
    ["review","Review"],
  ];
}
export function initialPlanStep(form, preferenceSteps = []) {
  return Math.max(0,planSteps(form,preferenceSteps).findIndex(([key])=>key===form.resumeAt));
}

export const budgetInput = value => value == null ? "" : String(value);
export const budgetNumber = value => String(value ?? "").trim() === "" ? NaN : Number(value);
export function budgetError(value) {
  const budget=budgetNumber(value);
  if(!Number.isFinite(budget)||budget<1000)return "Enter a number of at least 1,000 PHP";
  if(budget>MAX_BUDGET)return "Enter at most 10,000,000 PHP";
  return "";
}
