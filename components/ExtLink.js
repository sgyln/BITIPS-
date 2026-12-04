"use client";
const ok = (u) => typeof u === "string" && /^https:\/\//.test(u);

// Clickable external link. Renders plain text when the record has no (valid https) link.
export default function ExtLink({ url, children, className = "" }) {
  if (!ok(url)) return <>{children}</>;
  return <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className={`underline text-br ${className}`}>{children}<span aria-hidden="true"> ↗</span></a>;
}
