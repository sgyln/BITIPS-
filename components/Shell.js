"use client";
import Link from "next/link";
import { Icon, Logo } from "@/components/ui";

const NAV = [
  ["Explore", "/"],
  ["Browse", "/search"],
  ["Map", "/map"],
  ["Trips", "/trips"],
  ["Budget", "/budget"],
  ["Profile", "/profile"],
];

export default function Shell({ active, children, banner }) {
  return (
    <div className="flex flex-col-reverse md:flex-row h-dvh">
      <nav className="w-full md:w-20 shrink-0 bg-bg2 border-t md:border-t-0 md:border-r border-bd flex md:flex-col items-center justify-around md:justify-start gap-1 md:gap-4 py-2 md:py-7 px-1">
        <Link href="/" className="hidden md:block mb-2 hover:opacity-90 transition-opacity" title="BITIPS Home">
          <Logo />
        </Link>
        {NAV.map(([l, href]) => (
          <Link
            key={l}
            href={href}
            className={`flex flex-col items-center gap-1 lab transition-colors ${active === l ? "text-tx font-semibold" : "text-tx2 hover:text-tx"}`}
          >
            <span className={`w-12 md:w-14 h-8 rounded-2xl grid place-items-center transition-colors ${active === l ? "bg-hi" : "hover:bg-card/70"}`}>
              <Icon t={l} size={20} color="#191614" />
            </span>
            <span className="text-[10px] md:text-[11px]">{l}</span>
          </Link>
        ))}
      </nav>
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">{banner}{children}</div>
    </div>
  );
}
