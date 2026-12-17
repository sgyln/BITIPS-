import test from "node:test";
import assert from "node:assert/strict";
import { planningEntry,planSteps,initialPlanStep,budgetInput,budgetNumber,budgetError } from "../lib/plan-flow.js";
const pref=[["pref:interests","Interests"]];

test("explicit Explore mode and queued Trip path skip the duplicate question",()=>{
  for(const mode of ["Trip","Profile","Manual"]){
    const form=planningEntry(mode);
    assert.equal(form.path,mode);
    assert.equal(form.methodChosen,true);
    const steps=planSteps(form,pref).map(([k])=>k);
    assert.equal(steps[0],"where");
    assert.ok(!steps.includes("how"));
    assert.equal(steps.includes("pref:interests"),mode==="Trip");
    assert.equal(steps.includes("saved"),mode==="Profile");
  }
});
test("new trip without a chosen method prompts once; confirmed selection goes directly to dates",()=>{
  const form=planningEntry(undefined);
  assert.equal(planSteps(form,pref)[0][0],"how");
  assert.equal(planSteps({...form,methodChosen:true},pref)[0][0],"where");
  assert.equal(planSteps({...form,methodChosen:false},pref)[0][0],"how");
});
test("recovery keeps the selected planning method and returns to the relevant step",()=>{
  for(const path of ["Trip","Profile","Manual"]){
    for(const target of ["where","budget","review"]){
      const form={...planningEntry(path),resumeAt:target};
      assert.equal(planSteps(form,pref)[initialPlanStep(form,pref)][0],target);
    }
  }
});
test("budget inputs stay empty while editing and preserve the entered numeric text",()=>{
  assert.equal(budgetInput(""),"");
  assert.equal(budgetInput(null),"");
  assert.equal(budgetInput(9000),"9000");
  assert.equal(budgetInput("9000.25"),"9000.25");
  assert.ok(Number.isNaN(budgetNumber("")));
  assert.equal(budgetNumber("9000.25"),9000.25);
});
test("budget validation rejects blank and out of range; valid amounts become numbers",()=>{
  for(const invalid of ["","0","90","999.99","Infinity","bad","10000001"]){assert.ok(budgetError(invalid),invalid);}
  for(const valid of ["1000","9000","9000.25","10000000"]){assert.equal(budgetError(valid),"");assert.equal(typeof budgetNumber(valid),"number");}
});
