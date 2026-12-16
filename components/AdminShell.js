"use client";
import { useEffect } from "react";
import Link from "next/link";
import { Icon, Logo } from "@/components/ui";
import { useApp } from "@/components/Providers";

const NAV = [["Dashboard", "/admin", "Dashboard"], ["Catalog", "/admin/catalog", "Catalog"], ["Users", "/admin/users", "Users"], ["Audit Log", "/admin/audit", "Audit"], ["Rules", "/admin/settings", "Settings"]];
export default function AdminShell({ active, children }) {
  const { user, logout } = useApp();
  useEffect(() => { document.title = `${active} | BITIPS Admin`; }, [active]);
  return (
    <div className="flex flex-col md:flex-row h-screen h-dvh">
      <a href="#main" className="skip-link">Skip to content</a>
      <nav className="w-full md:w-[220px] shrink-0 bg-bg2 flex md:flex-col items-center md:items-stretch gap-1 p-2 md:p-5 overflow-x-auto md:overflow-y-auto" aria-label="Admin">
        <div className="hidden md:flex items-center gap-3 mb-6"><Logo size={40} /><div><div className="font-semibold">BITIPS</div><div className="lab text-tx2">Admin Portal</div></div></div>
        {NAV.map(([l, href, ic]) => (
          <Link key={l} href={href} aria-current={active === l ? "page" : undefined} className={`flex shrink-0 items-center gap-2 md:gap-3 px-3 py-2.5 rounded-xl whitespace-nowrap ${active === l ? "bg-hi font-semibold" : "text-tx2 hover:bg-white"}`}><Icon t={ic} size={20} color={active === l ? "#191614" : "#6e6862"} />{l}</Link>
        ))}
        <div className="hidden md:block flex-1" />
        <div className="hidden md:block lab text-tx2 px-3">{user.FirstName} {user.LastName}<br />Administrator</div>
        <button className="btn shrink-0 md:mt-2" onClick={logout}>Sign out</button>
      </nav>
      <main id="main" tabIndex={-1} className="flex-1 min-w-0 min-h-0 overflow-auto p-4 md:p-8 outline-none">{children}</main>
    </div>
  );
}
