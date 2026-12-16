"use client";
// Small hand-written SVG charts for the admin analytics. No chart library: each chart is plain SVG with a
// hover/focus tooltip and a "Show as table" view, so no value is reachable by colour or hover alone.
// Colours follow a colour-blind-checked categorical order (fixed, never cycled) and a one-hue blue ramp.
import { useId, useRef, useState } from "react";

export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const BLUE = ["#eef5fe", "#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"];
const INK = "#191614", INK2 = "#6e6862", GRID = "#ece6dd";
const n0 = (x) => (Number.isFinite(x) ? x : 0);
export const peso = (n) => "₱" + Math.round(n0(n)).toLocaleString("en-US");
export const pct = (n, d = 0) => `${(n0(n) * 100).toFixed(d)}%`;

// Keep one item per category: the rest fold into "Other" so colours are never generated past slot 8.
export function foldOther(rows, keep = 6) {
  if (rows.length <= keep + 1) return rows;
  const rest = rows.slice(keep).reduce((s, r) => s + r[1], 0);
  return [...rows.slice(0, keep), ["Other", rest]];
}

function useTip() {
  const box = useRef(null), [tip, setTip] = useState(null);
  const show = (e, lines) => {
    const r = box.current?.getBoundingClientRect(); if (!r) return;
    const t = e.currentTarget.getBoundingClientRect ? e.currentTarget.getBoundingClientRect() : null;
    const x = e.clientX && e.type !== "focus" ? e.clientX - r.left : t ? t.left + t.width / 2 - r.left : 0;
    const y = e.clientY && e.type !== "focus" ? e.clientY - r.top : t ? t.top - r.top : 0;
    setTip({ x: Math.max(60, Math.min(r.width - 60, x)), y: Math.max(28, y), lines });
  };
  const el = tip && <div className="fx-tip" role="status" style={{ left: tip.x, top: tip.y }}>{tip.lines.map((l, i) => <div key={i} className={i === 0 ? "font-semibold text-[13px]" : "opacity-80"}>{l}</div>)}</div>;
  return { box, show, hide: () => setTip(null), el };
}

/** Headline figure with an optional change against the previous period. */
export function Kpi({ label, value, sub, delta, goodWhenUp = true }) {
  const up = delta > 0, flat = !delta || !Number.isFinite(delta);
  const tone = flat ? "text-tx2" : up === goodWhenUp ? "text-ok" : "text-df";
  return (
    <div className="box !p-4 flex flex-col gap-0.5">
      <div className="lab text-tx2">{label}</div>
      <b className="text-[28px] leading-9 tabular-nums">{value}</b>
      <div className="lab flex gap-2 flex-wrap">
        {delta !== undefined && <span className={`${tone} font-semibold`}>{flat ? "No change" : `${up ? "▲" : "▼"} ${pct(Math.abs(delta))} vs previous period`}</span>}
        {sub && <span className="text-tx2">{sub}</span>}
      </div>
    </div>
  );
}

/** A chart card: title, the chart, a short evidence-based note, and the same numbers as a table. */
export function ChartCard({ title, sub, insight, table, children, className = "" }) {
  return (
    <section className={`box flex flex-col gap-2 ${className}`}>
      <div><h2 className="font-semibold">{title}</h2>{sub && <div className="lab text-tx2">{sub}</div>}</div>
      {children}
      {insight && <p className="text-sm text-tx2 border-t border-bd pt-2"><span className="font-semibold text-tx">Insight: </span>{insight}</p>}
      {table && table.rows.length > 0 && <details className="text-sm"><summary className="cursor-pointer lab text-tx2">Show as table</summary>
        <div className="overflow-auto max-h-64 mt-1"><table className="w-full"><thead><tr>{table.head.map((h) => <th key={h} className="th">{h}</th>)}</tr></thead><tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="td tabular-nums">{c}</td>)}</tr>)}</tbody></table></div></details>}
    </section>
  );
}

const Empty = () => <div className="text-tx2 text-sm py-6 text-center">No data for these filters.</div>;

/** Horizontal bars, sorted by the caller. Value labels sit at each bar's end; a click can filter. */
export function HBar({ rows, fmt = (x) => x, color = SERIES[0], onPick, picked }) {
  const T = useTip();
  if (!rows.length) return <Empty />;
  const mx = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div ref={T.box} className="relative flex flex-col gap-1">
      {rows.map(([l, v]) => (
        <button key={l} type="button" className={`w-full text-left text-[13px] rounded-md px-1 py-0.5 ${onPick ? "hover:bg-bg2/60" : "cursor-default"} focus-visible:outline focus-visible:outline-2 focus-visible:outline-br`}
          onMouseMove={(e) => T.show(e, [fmt(v), l])} onFocus={(e) => T.show(e, [fmt(v), l])} onMouseLeave={T.hide} onBlur={T.hide}
          onClick={onPick ? () => onPick(picked === l ? null : l) : undefined} aria-pressed={onPick ? picked === l : undefined} aria-label={`${l}: ${fmt(v)}`}>
          <span className="flex justify-between gap-2"><span className="truncate">{l}</span><b className="tabular-nums shrink-0">{fmt(v)}</b></span>
          <span className="block h-2 mt-1 rounded-r bg-bg2/60"><i className="block h-full rounded-r transition-[width]" style={{ width: `${Math.max(1, (v / mx) * 100)}%`, background: picked && picked !== l ? "#c9d9ee" : color }} /></span>
        </button>
      ))}
      {T.el}
    </div>
  );
}

/** Line over time with a crosshair that snaps to the nearest point. One y-axis only. */
export function Line({ points, fmt = (x) => x, xfmt = (x) => x, height = 180, color = SERIES[0] }) {
  const T = useTip(), [hi, setHi] = useState(null), gid = useId();
  if (points.length < 2) return points.length ? <div className="text-sm py-4">Only one period: <b>{xfmt(points[0][0])}</b> · {fmt(points[0][1])}</div> : <Empty />;
  const W = 600, P = { l: 44, r: 12, t: 12, b: 24 }, mx = Math.max(1, ...points.map((p) => p[1]));
  const X = (i) => P.l + (i / (points.length - 1)) * (W - P.l - P.r), Y = (v) => P.t + (1 - v / mx) * (height - P.t - P.b);
  const d = points.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
  const ticks = [0, mx / 2, mx];
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), fx = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(points.length - 1, Math.round(((fx - P.l) / (W - P.l - P.r)) * (points.length - 1))));
    setHi(i); T.show({ ...e, currentTarget: e.currentTarget, clientY: r.top + (Y(points[i][1]) / height) * r.height, clientX: r.left + (X(i) / W) * r.width }, [fmt(points[i][1]), xfmt(points[i][0])]);
  };
  const every = Math.ceil(points.length / 6);
  return (
    <div ref={T.box} className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" style={{ height }} role="img" aria-label={`Trend from ${xfmt(points[0][0])} to ${xfmt(points[points.length - 1][0])}`}
        onMouseMove={move} onMouseLeave={() => { setHi(null); T.hide(); }} tabIndex={0}
        onKeyDown={(e) => { if (!/Arrow(Left|Right)/.test(e.key)) return; const i = Math.max(0, Math.min(points.length - 1, (hi ?? -1) + (e.key === "ArrowRight" ? 1 : -1))); setHi(i); const r = e.currentTarget.getBoundingClientRect(); T.show({ type: "key", currentTarget: e.currentTarget, clientX: r.left + (X(i) / W) * r.width, clientY: r.top + (Y(points[i][1]) / height) * r.height }, [fmt(points[i][1]), xfmt(points[i][0])]); }}>
        <defs><linearGradient id={gid} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".18" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        {ticks.map((t) => <g key={t}><line x1={P.l} x2={W - P.r} y1={Y(t)} y2={Y(t)} stroke={GRID} /><text x={P.l - 6} y={Y(t) + 4} textAnchor="end" fontSize="11" fill={INK2}>{fmt(t)}</text></g>)}
        {points.map((p, i) => i % every === 0 || i === points.length - 1 ? <text key={i} x={X(i)} y={height - 6} textAnchor="middle" fontSize="11" fill={INK2}>{xfmt(p[0])}</text> : null)}
        <path d={`${d}L${X(points.length - 1)},${Y(0)}L${X(0)},${Y(0)}Z`} fill={`url(#${gid})`} />
        <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {hi !== null && <><line x1={X(hi)} x2={X(hi)} y1={P.t} y2={height - P.b} stroke={INK2} strokeDasharray="3 3" /><circle cx={X(hi)} cy={Y(points[hi][1])} r="5" fill={color} stroke="#fff" strokeWidth="2" /></>}
      </svg>
      {T.el}
    </div>
  );
}

/** Donut for parts of a whole (folded to at most 7 parts). Legend names every part with its share. */
export function Donut({ rows, fmt = (x) => x, size = 150 }) {
  const T = useTip();
  const total = rows.reduce((s, r) => s + r[1], 0);
  if (!total) return <Empty />;
  const R = 60, r0 = 38, C = 75; let a = -Math.PI / 2;
  const arc = (a0, a1) => {
    const big = a1 - a0 > Math.PI ? 1 : 0, p = (rad, ang) => [C + rad * Math.cos(ang), C + rad * Math.sin(ang)];
    const [x0, y0] = p(R, a0), [x1, y1] = p(R, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
    return `M${x0},${y0}A${R},${R} 0 ${big} 1 ${x1},${y1}L${x2},${y2}A${r0},${r0} 0 ${big} 0 ${x3},${y3}Z`;
  };
  return (
    <div ref={T.box} className="relative flex items-center gap-4 flex-wrap">
      <svg viewBox="0 0 150 150" style={{ width: size, height: size }} aria-hidden="true">
        {rows.map(([l, v], i) => { const a0 = a, a1 = a + (v / total) * Math.PI * 2 - (rows.length > 1 ? 0.02 : 0.0001); a += (v / total) * Math.PI * 2; return <path key={l} d={arc(a0, Math.max(a0 + 0.001, a1))} fill={SERIES[i % SERIES.length]} onMouseMove={(e) => T.show(e, [`${fmt(v)} · ${pct(v / total)}`, l])} onMouseLeave={T.hide} />; })}
        <text x={C} y={C - 2} textAnchor="middle" fontSize="20" fontWeight="600" fill={INK}>{fmt(total)}</text>
        <text x={C} y={C + 14} textAnchor="middle" fontSize="10" fill={INK2}>total</text>
      </svg>
      <ul className="flex flex-col gap-1 text-[13px] min-w-0 flex-1">
        {rows.map(([l, v], i) => <li key={l} className="flex items-center gap-2"><i className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: SERIES[i % SERIES.length] }} /><span className="truncate flex-1">{l}</span><b className="tabular-nums">{pct(v / total)}</b></li>)}
      </ul>
      {T.el}
    </div>
  );
}

/** Histogram: equal-width bins over a numeric field. Returns the bins too, for the table and insight. */
export function binValues(values, count = 8) {
  const v = values.filter(Number.isFinite);
  if (!v.length) return [];
  const lo = Math.min(...v), hi = Math.max(...v), w = Math.max(1, Math.ceil((hi - lo + 1) / count));
  const bins = Array.from({ length: count }, (_, i) => ({ from: lo + i * w, to: lo + (i + 1) * w, n: 0 })).filter((b) => b.from <= hi);
  v.forEach((x) => { bins[Math.min(bins.length - 1, Math.floor((x - lo) / w))].n++; });
  return bins;
}
export function Histogram({ bins, fmt = (x) => x, height = 160 }) {
  const T = useTip();
  if (!bins.length) return <Empty />;
  const W = 600, P = { l: 30, r: 8, t: 10, b: 24 }, mx = Math.max(1, ...bins.map((b) => b.n)), bw = (W - P.l - P.r) / bins.length;
  const Y = (n) => P.t + (1 - n / mx) * (height - P.t - P.b);
  return (
    <div ref={T.box} className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" style={{ height }} role="img" aria-label="Distribution">
        {[0, mx].map((t) => <g key={t}><line x1={P.l} x2={W - P.r} y1={Y(t)} y2={Y(t)} stroke={GRID} /><text x={P.l - 6} y={Y(t) + 4} textAnchor="end" fontSize="11" fill={INK2}>{t}</text></g>)}
        {bins.map((b, i) => (
          <g key={i} tabIndex={0} onMouseMove={(e) => T.show(e, [`${b.n} trip${b.n === 1 ? "" : "s"}`, `${fmt(b.from)} to ${fmt(b.to)}`])} onFocus={(e) => T.show(e, [`${b.n} trip${b.n === 1 ? "" : "s"}`, `${fmt(b.from)} to ${fmt(b.to)}`])} onMouseLeave={T.hide} onBlur={T.hide}>
            <rect x={P.l + i * bw} y={P.t} width={bw} height={height - P.t - P.b} fill="transparent" />
            <rect x={P.l + i * bw + 1} y={Y(b.n)} width={bw - 2} height={Math.max(0, height - P.b - Y(b.n))} rx="3" fill={SERIES[0]} />
          </g>
        ))}
        <text x={P.l} y={height - 6} fontSize="11" fill={INK2}>{fmt(bins[0].from)}</text>
        <text x={W - P.r} y={height - 6} fontSize="11" fill={INK2} textAnchor="end">{fmt(bins[bins.length - 1].to)}</text>
      </svg>
      {T.el}
    </div>
  );
}

/** Heatmap: rows × columns of counts on a one-hue blue ramp; the legend shows the scale. */
export function Heatmap({ rows, cols, value, unit = "events" }) {
  const T = useTip();
  const vals = rows.flatMap((_, r) => cols.map((_, c) => value(r, c))), mx = Math.max(0, ...vals);
  if (!mx) return <Empty />;
  const step = (v) => (v ? BLUE[Math.min(BLUE.length - 1, 1 + Math.floor((v / mx) * (BLUE.length - 2)))] : BLUE[0]);
  return (
    <div ref={T.box} className="relative overflow-x-auto">
      <div className="grid gap-[2px] min-w-[420px]" style={{ gridTemplateColumns: `40px repeat(${cols.length}, minmax(10px,1fr))` }}>
        <span />{cols.map((c, i) => <span key={i} className="text-[10px] text-tx2 text-center">{i % 3 === 0 ? c : ""}</span>)}
        {rows.map((r, ri) => [<span key={`l${ri}`} className="text-[11px] text-tx2 self-center">{r}</span>, ...cols.map((c, ci) => { const v = value(ri, ci); return <span key={`${ri}-${ci}`} tabIndex={0} aria-label={`${r} ${c}: ${v} ${unit}`} className="h-5 rounded-[3px]" style={{ background: step(v) }} onMouseMove={(e) => T.show(e, [`${v} ${unit}`, `${r} · ${c}`])} onFocus={(e) => T.show(e, [`${v} ${unit}`, `${r} · ${c}`])} onMouseLeave={T.hide} onBlur={T.hide} />; })])}
      </div>
      <div className="flex items-center gap-1 mt-2 lab text-tx2">Fewer{BLUE.slice(1).map((c) => <i key={c} className="w-4 h-2.5 rounded-sm" style={{ background: c }} />)}More (max {mx})</div>
      {T.el}
    </div>
  );
}

/** Scatter for a relationship between two measures. Includes a y = x guide when both share a unit. */
export function Scatter({ pts, xfmt = (x) => x, yfmt = (x) => x, xLabel, yLabel, diagonal = false, height = 220 }) {
  const T = useTip();
  if (!pts.length) return <Empty />;
  const W = 600, P = { l: 56, r: 12, t: 10, b: 34 }, mx = Math.max(1, ...pts.map((p) => p.x), ...(diagonal ? pts.map((p) => p.y) : [])), my = Math.max(1, ...pts.map((p) => p.y), ...(diagonal ? [mx] : []));
  const X = (v) => P.l + (v / (diagonal ? Math.max(mx, my) : mx)) * (W - P.l - P.r), Y = (v) => P.t + (1 - v / my) * (height - P.t - P.b);
  return (
    <div ref={T.box} className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" style={{ height }} role="img" aria-label={`${yLabel} against ${xLabel}`}>
        {[0, my / 2, my].map((t) => <g key={t}><line x1={P.l} x2={W - P.r} y1={Y(t)} y2={Y(t)} stroke={GRID} /><text x={P.l - 6} y={Y(t) + 4} textAnchor="end" fontSize="11" fill={INK2}>{yfmt(t)}</text></g>)}
        {diagonal && <><line x1={X(0)} y1={Y(0)} x2={X(my)} y2={Y(my)} stroke={INK2} strokeDasharray="4 4" /><text x={X(my) - 4} y={Y(my) + 14} textAnchor="end" fontSize="10" fill={INK2}>planned = budget</text></>}
        <text x={W - P.r} y={height - 6} textAnchor="end" fontSize="11" fill={INK2}>{xLabel} →</text>
        <text x={P.l} y={height - 6} fontSize="11" fill={INK2}>{xfmt(0)}</text>
        {pts.map((p, i) => <circle key={i} cx={X(p.x)} cy={Y(p.y)} r="5" fill={p.flag ? SERIES[1] : SERIES[0]} fillOpacity=".85" stroke="#fff" strokeWidth="2" tabIndex={0}
          onMouseMove={(e) => T.show(e, [p.label, `${xLabel}: ${xfmt(p.x)}`, `${yLabel}: ${yfmt(p.y)}`])} onFocus={(e) => T.show(e, [p.label, `${xLabel}: ${xfmt(p.x)}`, `${yLabel}: ${yfmt(p.y)}`])} onMouseLeave={T.hide} onBlur={T.hide} />)}
      </svg>
      {T.el}
    </div>
  );
}
