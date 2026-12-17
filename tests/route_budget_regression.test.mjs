import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith("@/") ? new URL("../" + specifier.slice(2) + ".js", import.meta.url).href : specifier, context);
}});
const { routeDay, viewTrip, recalc, setLegTransport, legInfo, generate, computeBudget } = await import("../lib/engine.js");
const { RULES0, travelerLimit } = await import("../lib/consts.js");
function fixture() {
  const date = "2027-01-01", d2 = "2027-01-02";
  const d = (id, name, lat, lng) => ({ DestinationID:id, DestinationName:name, Latitude:lat, Longitude:lng, City:"DSB", Region:"Highlands", Status:"Active", DestinationKind:id===1?"Destination":"Place", ParentDestinationID:id===1?null:1 });
  const item = (id, date, ref, start, end) => ({ ItineraryItemID:id, ItineraryID:1, ItemDate:date, StartTime:start, EndTime:end, SequenceNumber:id, EstimatedCost:"0.00", ItemStatus:"Planned", ...ref });
  return {
    system_rule: structuredClone(RULES0), user_preference:[{UserID:1, PreferredTransportType:"Tricycle", PreferredActivityType:"Nature"}],
    destination:[d(1,"DSB",10.5,123.2),d(2,"Lodge",10.50,123.2),d(3,"Breakfast",10.51,123.2),d(4,"Falls",10.52,123.2),d(5,"Missing",null,123.2)],
    accommodation:[{AccommodationID:1,DestinationID:2,AccommodationName:"Lodge",AccommodationType:"Hotel",PricePerNight:"1000.50", PricingUnit:"PerRoomPerNight", UnitCapacity:2, AvailabilityStatus:"Available"}],
    activity:[{ActivityID:1,DestinationID:4,ActivityName:"Falls",ActivityType:"Nature",ActivityCost:"50.25",PricingUnit:"PerPerson",OpeningTime:"08:00",ClosingTime:"20:00",Duration:30,AvailabilityStatus:"Available"}],
    meal_option:[{MealID:1,DestinationID:3,MealName:"Breakfast",MealType:"Breakfast",Price:"120.50",PricingUnit:"PerPerson",AvailabilityStatus:"Available"}],
    transport_option:[{TransportID:1,DestinationID:1,TransportType:"Tricycle",Fare:"80.00",PricingUnit:"PerVehicle",UnitCapacity:3,AvailabilityStatus:"Available"}],
    itinerary:[{ItineraryID:1,UserID:1,DestinationID:1,StartDate:date,EndDate:d2,NumberOfTravelers:4,Status:"Draft",TripPreferences:{}}],
    itinerary_item:[item(1,date,{AccommodationID:1},"20:30",null),item(2,date,{MealID:1},"08:00","09:00"),item(3,date,{ActivityID:1},"10:00","10:30"),item(4,date,{ActivityID:1},"13:00","13:30"),item(5,d2,{MealID:1},"08:00","09:00")],
    trip_budget:[{ItineraryID:1,TotalBudget:"10000.00",OtherBudget:500,DisplayCurrency:"PHP",ExchangeRate:1}],route:[],audit_log:[],trip_day_preference:[],trip_traveler:[],traveler_preference:[],listing_attribute:[],listing_review:[],
  };
}
test("lodging starts both days and returns once; repeated coordinates have consecutive zero-cost route", () => {
  const db=fixture(); recalc(db,1);
  const [a,b]=viewTrip(db,1).days;
  assert.deepEqual(a.routeStops.map(s=>s.name),["Lodge","Breakfast","Falls","Falls","Lodge"]);
  assert.deepEqual(b.routeStops.map(s=>s.name),["Lodge","Breakfast"]);
  assert.deepEqual(a.legs.map(g=>[g.from,g.to]),[[0,1],[1,2],[2,3],[3,4]]);
  assert.equal(a.legs[2].cost,0); assert.equal(a.legs[2].mins,0);
  assert.equal(db.itinerary_item.filter(i=>i.TransportID).length,4);
  assert.equal(db.route.length,5);
  const sum=computeBudget(db,1);
  assert.equal(sum.transport,640);
  assert.equal(sum.lodging,2001);
  assert.equal(sum.meals,964);
  assert.equal(sum.activities,402);
  assert.equal(sum.sum,4007);
  assert.equal(sum.remaining,5993);
  recalc(db,1); assert.equal(computeBudget(db,1).sum,4007);
});
test("change one visit's transport without changing the same pair next day, adjust time and cost", () => {
  const db=fixture(), [a,b]=viewTrip(db,1).days, first=a.legs[0], next=b.legs[0];
  assert.equal(first.mode,"Tricycle"); assert.ok(first.options.some(o=>o.type==="Walk"));
  assert.equal(setLegTransport(db,1,first.key,"Walk"),null);
  const v=viewTrip(db,1);
  assert.equal(v.days[0].legs[0].mode,"Walk"); assert.ok(v.days[0].legs[0].mins>first.mins);
  assert.equal(v.days[1].legs[0].key,next.key); assert.equal(v.days[1].legs[0].mode,"Tricycle");
  assert.equal(v.totals.transport,480);
  assert.equal(setLegTransport(db,1,v.days[0].legs[1].key,"Car"),null);
  assert.equal(viewTrip(db,1).totals.unknownLegs,1);
  assert.equal(viewTrip(db,1).totals.transport,320);
});
test("unknown coordinates and same-place legs do not fabricate times or fares", () => {
  const db=fixture();
  assert.equal(legInfo(db,2,5).km,null); assert.equal(legInfo(db,2,5).mins,null);
  assert.deepEqual(legInfo(db,2,2),{km:0,mins:0,boat:false,same:true});
  db.destination[3].Accessibility="Boat";
  assert.equal(legInfo(db,2,4).boat,true); assert.equal(legInfo(db,2,4).km,null);
});
test("generator avoids repeating the only activity and uses server-configured max", () => {
  const db=fixture(); db.itinerary=[];db.itinerary_item=[];db.trip_budget=[];db.system_rule.maxTravelers=8;
  const warnings=[], p={destId:1,userId:1,start:"2027-01-01",end:"2027-01-02",trav:6,budget:15000,cur:"PHP",title:"Trip",origin:"Bacolod",warnings};
  const id=generate(db,p); assert.equal(db.itinerary_item.filter(i=>i.ItineraryID===id&&i.ActivityID).length,1);
  assert.ok(warnings.some(w=>/unique activities/.test(w)));
  assert.equal(travelerLimit(db.system_rule),8); assert.throws(()=>generate(db,{...p,trav:9}),/Traveler count/);
});

const {setDayDestinations,addStop,legOptions,previewAdjustments}=await import("../lib/engine.js");
const {targetsForDay,tripTargetLabels,targetCatalog}=await import("../lib/day-destinations.js");
const {travelerCatalog}=await import("../lib/catalog.js");
function crossCity(){
  const db=fixture();
  db.destination.push({DestinationID:6,DestinationName:"Silay",City:"Silay",Region:"North",Latitude:10.57,Longitude:123.2,DestinationKind:"Destination",Status:"Limited"},{DestinationID:7,DestinationName:"Museum",City:"Silay",Region:"North",Latitude:10.58,Longitude:123.2,DestinationKind:"Place",ParentDestinationID:6,Status:"Active"},{DestinationID:8,DestinationName:"Silay Hotel",City:"Silay",Region:"North",Latitude:10.59,Longitude:123.2,DestinationKind:"Place",ParentDestinationID:6,Status:"Active"});
  db.activity.push({...db.activity[0],ActivityID:2,DestinationID:7,ActivityName:"Museum",ActivityCost:10});
  db.meal_option.push({...db.meal_option[0],MealID:2,DestinationID:7,MealName:"Lunch in Silay",MealType:"Lunch"});
  db.accommodation.push({...db.accommodation[0],AccommodationID:2,DestinationID:8,AccommodationName:"Silay Hotel",PricePerNight:500});
  db.transport_option.push({TransportID:2,DestinationID:1,TransportType:"Ceres Bus",TransportLevel:"Inter-City",OriginCity:"DSB",DestinationCity:"Silay",EstimatedDuration:45,Fare:35,PricingUnit:"PerPerson",AvailabilityStatus:"Available"},{...db.transport_option[0],TransportID:3,DestinationID:6});
  return db;
}
test("multiple destinations are saved in order and directed intercity fare is used only on the matching leg",()=>{
  const db=crossCity(),date="2027-01-01";
  assert.equal(setDayDestinations(db,1,date,["dest:1","dest:6"]).ok,true);
  assert.equal(addStop(db,1,date,"activity",2,"17:00"),null);
  const view=viewTrip(db,1),d=view.days[0],g=d.legs.find(g=>g.toId===7);
  assert.deepEqual(d.targets,["dest:1","dest:6"]);assert.equal(g.mode,"Ceres Bus");assert.equal(g.cost,140);assert.ok(g.mins>=45);assert.equal(g.partial,true);
  assert.ok(!legOptions(db,travelerCatalog(db).plannable,7,4).some(r=>r.TransportType==="Ceres Bus"));
  assert.ok(view.destinations.includes("Silay"));assert.ok(d.legs.some(g=>g.fromId===7&&g.toId===2));
});
test("editing one existing day preserves previous and future days and completed visits",()=>{
  const db=crossCity(),date="2027-01-01";db.itinerary_item.find(i=>i.ItineraryItemID===2).ItemStatus="Completed";
  const other=db.itinerary_item.find(i=>i.ItineraryItemID===5);const saved=structuredClone(other);
  const result=setDayDestinations(db,1,date,["dest:6"],{rebuild:true});
  assert.ok(result.ok);const v=viewTrip(db,1);
  assert.deepEqual(v.days[0].targets,["dest:6"]);assert.equal(v.days[0].stops[0].item.ItemStatus,"Completed");
  assert.equal(v.days[0].stay.row.AccommodationID,2);assert.equal(v.days[1].start.row.AccommodationID,2);
  assert.equal(db.itinerary_item.find(i=>i.ItineraryItemID===5).MealID,saved.MealID);
  assert.equal(db.itinerary_item.find(i=>i.ItineraryItemID===5).StartTime,saved.StartTime);
});
test("custom city without catalog stays selectable and never fabricates visits or prices",()=>{
  const db=crossCity();db.itinerary=[];db.itinerary_item=[];db.trip_budget=[];const warnings=[];
  const id=generate(db,{destId:1,userId:1,start:"2027-01-01",end:"2027-01-02",trav:2,budget:10000,cur:"PHP",title:"Custom trip",origin:"Bacolod",dayDestinations:{"2027-01-01":["city:Unlisted City"],"2027-01-02":["dest:6"]},warnings});
  const v=viewTrip(db,id);assert.deepEqual(v.days[0].targetLabels,["Unlisted City"]);assert.equal(v.days[0].stops.length,0);assert.equal(v.days[0].stay,null);
  assert.ok(v.days[1].stops.some(s=>s.pl.City==="Silay"));assert.ok(warnings.some(w=>/no stops could be generated/.test(w)));
});
test("manual meal from a different city automatically adds the destination, without changing other days",()=>{
  const db=crossCity(),date="2027-01-01";
  assert.equal(addStop(db,1,date,"meal",2,"17:00"),null);
  assert.deepEqual(targetsForDay(db,db.itinerary[0],date),["dest:1","dest:6"]);
  assert.deepEqual(targetsForDay(db,db.itinerary[0],"2027-01-02"),["dest:1"]);
});
test("budget previews do not modify the itinerary or budget",()=>{
  const db=crossCity(),before=structuredClone(db),out=previewAdjustments(db,1,[]);
  assert.equal(out.saving,0);assert.deepEqual(db,before);
});
