"use client";
import { cloneElement, isValidElement, useEffect, useRef, useState } from "react";
import { smallerThumb } from "@/lib/images";

export const Logo = ({ size = 48 }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width={size} height={size} fill="none">
    <rect width="512" height="512" rx="128" fill="#F2ECE4" />
    <rect x="24" y="24" width="464" height="464" rx="104" fill="#FBF9F5" stroke="#E5DDD3" strokeWidth="3" />
    <circle cx="256" cy="256" r="148" stroke="#E5DDD3" strokeWidth="6" strokeDasharray="10 10" />
    <path d="M 160 312 C 160 216, 216 160, 312 160" stroke="#3D6473" strokeWidth="20" strokeLinecap="round" />
    <path d="M 194 318 L 322 190 M 322 190 L 254 190 M 322 190 L 322 258" stroke="#3D6473" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="256" cy="256" r="34" fill="#E8592A" />
    <circle cx="256" cy="256" r="14" fill="#FBF9F5" />
    <circle cx="160" cy="312" r="22" fill="#F59E0B" stroke="#FBF9F5" strokeWidth="6" />
  </svg>
);

const ICN = {
  Heritage: "M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18",
  Culinary: "M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-2 6 0 8v10",
  Nature: "M12 21v-8M12 13c-4 0-6-3-6-7 4 0 6 3 6 7zM12 15c3 0 5-2 5-5-3 0-5 2-5 5z",
  Coastal: "M3 15c2.5-2 4.5-2 7 0s4.5 2 7 0 2.5-1 4-1M3 19c2.5-2 4.5-2 7 0s4.5 2 7 0M16 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  Explore: "M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM20 20l-4.5-4.5",
  Browse: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  Stay: "M3 12l9-7 9 7v8a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  Trips: "M6 7h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3zM9 7V5h6v2",
  Budget: "M6 6h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zM16.5 12.5h.01",
  Profile: "M12 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM5 20c1-4 4-5 7-5s6 1 7 5",
  Map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14",
  Dashboard: "M4 13h6V4H4zM14 20h6V4h-6zM4 20h6v-4H4z",
  Catalog: "M5 4h14v4H5zM5 10h14v4H5zM5 16h14v4H5z",
  Users: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c.7-3.5 3-5 6-5s5.3 1.5 6 5M17 11a2.5 2.5 0 1 0 0-5M21 19c-.4-2.3-1.7-3.6-3.5-4",
  Audit: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6",
  Traveler: "M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 21c.8-4 3.4-6 7-6s6.2 2 7 6M17 3l1.5 1.5L21 2",
  Reviews: "M12 3l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.5 6.7 19.3l1.1-5.9L3.4 9.3l6-.8z",
  Inbox: "M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5",
  Settings: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M17.7 6.3l-1.4 1.4M7.7 16.3l-1.4 1.4",
};
export const Icon = ({ t, size = 24, color = "#4d4034" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={ICN[t] || ICN.Heritage} /></svg>
);

// Accessible dialog: role=dialog + aria-modal, named by its first heading, focus moves in and returns on close,
// Tab stays inside, and Esc closes only the topmost dialog. Typed-in forms are not thrown away by a stray backdrop click.
const stack = [];
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
let uid = 0;
export function Modal({ children, onClose, dark, wide }) {
  const box = useRef(null), dirty = useRef(false), close = useRef(onClose), [id] = useState(() => `dlg-${++uid}`);
  close.current = onClose;
  useEffect(() => {
    const el = box.current, prev = document.activeElement;
    stack.push(el);
    const h = el.querySelector("h1,h2,h3");
    if (h && !h.id) h.id = `${id}-title`;
    if (h) el.setAttribute("aria-labelledby", h.id);
    (el.querySelector("[autofocus]") || el.querySelector("input,select,textarea") || el.querySelector(FOCUSABLE) || el).focus();
    const onKey = (e) => {
      if (stack[stack.length - 1] !== el) return; // only the top dialog reacts
      if (e.key === "Escape") { e.stopPropagation(); close.current(); }
      if (e.key === "Tab") {
        const f = [...el.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    const onInput = () => { dirty.current = true; };
    window.addEventListener("keydown", onKey);
    el.addEventListener("input", onInput);
    return () => {
      window.removeEventListener("keydown", onKey); el.removeEventListener("input", onInput);
      const i = stack.lastIndexOf(el); if (i >= 0) stack.splice(i, 1);
      if (prev && typeof prev.focus === "function" && document.contains(prev)) prev.focus();
    };
  }, [id]);
  return (
    <div className={`fixed inset-0 z-[1000] grid place-items-center p-3 sm:p-5 backdrop-blur-[3px] ${dark ? "bg-tx/90" : "bg-tx/45"}`} onMouseDown={(e) => e.target === e.currentTarget && !dirty.current && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" tabIndex={-1} className={`fx-modal-pop relative bg-card rounded-3xl p-5 sm:p-8 w-full min-w-0 shadow-xl outline-none ${wide ? "max-w-[720px]" : "max-w-[560px]"} max-h-[92%] overflow-auto`}>
        <button type="button" aria-label="Close" onClick={onClose} className="absolute top-4 right-4 w-8 h-8 rounded-full grid place-items-center text-tx2 hover:bg-bg2 hover:text-tx transition-colors text-lg leading-none">✕</button>
        {children}
      </div>
    </div>
  );
}
// Labels wrap their control; errors are linked with aria-describedby and announced.
export const Field = ({ label, error, children }) => {
  const [id] = useState(() => `fld-${++uid}`);
  const child = isValidElement(children) ? cloneElement(children, { "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-err` : undefined }) : children;
  return <label className="block mt-3.5"><span className="block lab text-tx2 mb-1">{label}</span>{child}{error && <em id={`${id}-err`} role="alert" className="not-italic text-df text-xs block mt-1">{error}</em>}</label>;
};
export const Ends = ({ children }) => <div className="flex gap-2 justify-end mt-5 flex-wrap">{children}</div>;
// Photo with a fallback chain: each candidate URL is tried, a Commons thumbnail is retried at 500px,
// and when nothing loads the icon tile shows instead of a broken image. A shimmer shows while it loads.
export function Img({ src, alt = "", icon = "Map", className = "", style, iconSize = 28 }) {
  const list = (Array.isArray(src) ? src : [src]).filter((u) => typeof u === "string" && /^(https:|blob:|data:image\/)/.test(u));
  const key = list.join("|");
  const [i, setI] = useState(0), [url, setUrl] = useState(list[0] || null), [ok, setOk] = useState(false);
  useEffect(() => { setI(0); setUrl(list[0] || null); setOk(false); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!url) return <div className={`${className} bg-bg2 grid place-items-center`} style={style} role="img" aria-label={alt || undefined}><Icon t={icon} size={iconSize} /></div>;
  const fail = () => {
    const small = smallerThumb(url, 500);
    if (small) return setUrl(small);
    const n = i + 1; setI(n); setUrl(list[n] || null);
  };
  return <img src={url} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onLoad={() => setOk(true)} onError={fail} className={`${className} ${ok ? "" : "fx-shimmer"}`} style={style} />;
}
export const Thumb = ({ src, alt = "", icon = "Map", size = 52 }) => <Img src={src} alt={alt} icon={icon} iconSize={22} className="rounded-xl object-cover shrink-0" style={{ width: size, height: size }} />;
/** Small credit line for a photo (licence and author are on the linked source page). */
export const PhotoCredit = ({ credit }) => credit ? <div className="lab text-tx2 mt-1">Photo: {credit.url ? <a className="underline hover:text-tx" href={credit.url} target="_blank" rel="noopener noreferrer">{credit.credit}</a> : credit.credit}</div> : null;

// Keyboard support for clickable cards (role="button"): Enter and Space both activate, Space doesn't scroll.
export const onActivate = (fn) => (e) => {
  if (e.target !== e.currentTarget) return;
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); }
};
