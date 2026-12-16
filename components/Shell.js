"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon, Logo } from "@/components/ui";
import { HelpModal } from "@/components/Guide";

// Grouped by what the traveler is doing: discovering places, planning trips, or managing their account.
const GROUPS = [
  ["Discover", [["Explore", "/"], ["Browse", "/search"], ["Map", "/map"]]],
  ["Plan", [["Trips", "/trips"], ["Budget", "/budget"]]],
  ["Account", [["Profile", "/profile"]]],
];

export default function Shell({ active, title, children, banner }) {
  const [help, setHelp] = useState(false);
  // Each screen gets its own browser tab title, e.g. "Trips | BITIPS".
  useEffect(() => { document.title = `${title || active || "Home"} | BITIPS`; }, [title, active]);
  return (
    <div className="flex flex-col-reverse md:flex-row h-screen h-dvh">
      <a href="#main" className="skip-link">Skip to content</a>
      <nav className="w-full md:w-20 shrink-0 bg-bg2 border-t md:border-t-0 md:border-r border-bd flex md:flex-col items-center justify-around md:justify-start gap-1 md:gap-3 py-2 md:py-6 px-1 md:overflow-y-auto" aria-label="Main">
        <Link href="/" className="hidden md:block mb-2 hover:opacity-90 transition-opacity" title="BITIPS Home">
          <Logo />
        </Link>
        {GROUPS.map(([g, items], gi) => (
          <div key={g} className={`contents md:flex md:flex-col md:items-center md:gap-3 ${g === "Account" ? "md:mt-auto" : ""} ${gi > 0 && g !== "Account" ? "md:pt-3 md:border-t md:border-bd" : ""}`}>
            <span className="hidden md:block text-[10px] uppercase tracking-[1px] text-tx2 font-semibold">{g}</span>
            {items.map(([l, href]) => (
          <Link
            key={l}
            href={href}
            aria-current={active === l ? "page" : undefined}
            className={`flex flex-col items-center gap-1 lab transition-colors ${active === l ? "text-tx font-semibold" : "text-tx2 hover:text-tx"}`}
          >
            <span className={`w-12 md:w-14 h-8 rounded-2xl grid place-items-center transition-colors ${active === l ? "bg-hi" : "hover:bg-card/70"}`}>
              <Icon t={l} size={20} color="#191614" />
            </span>
            <span className="text-[10px] md:text-[11px]">{l}</span>
          </Link>
            ))}
          </div>
        ))}
        <button type="button" onClick={() => setHelp(true)} className="hidden md:flex flex-col items-center gap-1 lab text-tx2 hover:text-tx" title="How BITIPS works">
          <span className="w-8 h-8 rounded-full border border-bd grid place-items-center font-semibold">?</span>
          <span className="text-[11px]">Help</span>
        </button>
      </nav>
      {help && <HelpModal onClose={() => setHelp(false)} />}
      <div id="main" tabIndex={-1} className="flex-1 min-w-0 min-h-0 flex flex-col outline-none">{banner}{children}</div>
    </div>
  );
}
