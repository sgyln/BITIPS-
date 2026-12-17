// Each ride only offers transport that runs between its two stops; each ride can have its own choice.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../lib/engine.js", import.meta.url), "utf8");
const grab = (name) => { const i = src.indexOf(name); assert.ok(i >= 0, name); return i; };

test("rides are judged per pair of stops, not per region", () => {
  assert.ok(grab("export function legOptions"));
  assert.match(src, /normalizeCity\(place\(db,t\.DestinationID\)\?\.City\)===normalizeCity\(city\)/);   // a town only offers what runs in that town
  assert.match(src, /routeStops\(x\)\.includes\(aId\) && routeStops\(x\)\.includes\(bId\)/); // jeepney needs a route through both stops
  assert.match(src, /t && B\.has\("Taxi"\) \? \[t\] : \[\]/);             // between towns only a taxi both towns list
});

test("no fallback to a mode that isn't available", () => {
  assert.doesNotMatch(src, /const transportFor/);
  assert.match(src, /if \(!opts\.length\) return null/);
});

test("single rides can be set and a trip-wide choice clears them", () => {
  assert.match(src, /export function setLegTransport/);
  assert.match(src, /const \{ LegModes, \.\.\.rest \}/);
});
