"use client";
import { useMemo, useState } from "react";
import { cityKey, targetLabel, targetOptions, validTarget } from "@/lib/day-destinations";

export default function DayDestinations({ db, value, onChange, label = "Destinations (in visit order)" }) {
  const options=useMemo(()=>targetOptions(db),[db]), [pick,setPick]=useState(""),[custom,setCustom]=useState("");
  const add=key=>{const k=validTarget(db,key); if(k&&!value.some(x=>x.toLowerCase()===k.toLowerCase()))onChange([...value,k]);setPick("");setCustom("");};
  const move=(i,delta)=>{const next=[...value], other=i+delta;if(other<0||other>=next.length)return;[next[i],next[other]]=[next[other],next[i]];onChange(next);};
  return <div className="flex flex-col gap-2">
    <div className="lab font-medium">{label}</div>
    {value.map((k,i)=><div key={k} className="rounded-xl border border-bd p-2 flex gap-2 items-center">
      <span className="badge bg-bg2">{i+1}</span><div className="flex-1 min-w-0"><b className="text-sm">{targetLabel(db,k)}</b>{!options.some(o=>o.key===k&&o.coverage)&&<span className="block lab text-tx2">No automatic catalog coverage yet</span>}</div>
      <button type="button" className="btn-sm !px-2" aria-label={`Move ${targetLabel(db,k)} earlier`} disabled={!i} onClick={()=>move(i,-1)}>↑</button>
      <button type="button" className="btn-sm !px-2" aria-label={`Move ${targetLabel(db,k)} later`} disabled={i===value.length-1} onClick={()=>move(i,1)}>↓</button>
      <button type="button" className="btn-sm !px-2" aria-label={`Remove ${targetLabel(db,k)}`} onClick={()=>onChange(value.filter(x=>x!==k))}>✕</button>
    </div>)}
    <div className="flex gap-2"><select aria-label="Add city or destination" className="input flex-1 min-w-0" value={pick} onChange={e=>setPick(e.target.value)}><option value="">Select any city or destination…</option>{options.filter(o=>!value.includes(o.key)).map(o=><option key={o.key} value={o.key}>{o.label}{!o.coverage?" (no listings yet)":""}</option>)}<option value="custom">Other / enter city</option></select>
    {pick!=="custom"&&<button type="button" className="btn-sm" disabled={!pick} onClick={()=>add(pick)}>Add</button>}</div>
    {pick==="custom"&&<div className="flex gap-2"><input aria-label="Other city or destination" maxLength={100} className="input flex-1 min-w-0" value={custom} onChange={e=>setCustom(e.target.value)} placeholder="Enter city or destination"/><button type="button" className="btn-sm" disabled={!custom.trim()} onClick={()=>add(cityKey(custom))}>Add</button></div>}
  </div>;
}
