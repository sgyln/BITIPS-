"use client";
import { useState } from "react";
import Link from "next/link";
import { Field } from "@/components/ui";
import { useApp } from "@/components/Providers";

export default function ResetPasswordPage() {
  const { signedIn, changePassword, toast } = useApp();
  const [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [err, setErr] = useState(""), [done, setDone] = useState(false), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (pw.length < 8) return setErr("Use at least 8 characters.");
    if (pw !== pw2) return setErr("Passwords do not match.");
    setErr(""); setBusy(true);
    const m = await changePassword(pw);
    setBusy(false); if (m) return setErr(m);
    setDone(true); toast("Password updated");
  };
  return (
    <div className="min-h-screen grid place-items-center p-4">
      <form onSubmit={submit} noValidate className="bg-card border border-bd rounded-3xl p-6 sm:p-9 w-full max-w-[480px]">
        <h1 className="text-[28px] leading-9 tracking-[-.5px] font-semibold">Set a new password</h1>
        {!signedIn ? <p className="text-tx2 mt-2">Open this page from the link in your password reset email. <Link className="underline" href="/login">Back to sign in</Link></p>
          : done ? <p className="mt-2">Your password has been changed. <Link className="underline" href="/">Continue to BITIPS</Link></p>
          : <>
            {err && <div className="note note-w" role="alert">{err}</div>}
            <Field label="New password"><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
            <Field label="Confirm new password"><input className="input" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></Field>
            <button className="btn-p w-full mt-5" disabled={busy}>{busy ? "Saving…" : "Update password"}</button>
            <Link className="block text-center mt-3.5 text-br font-medium" href="/">Cancel</Link>
          </>}
      </form>
    </div>
  );
}
