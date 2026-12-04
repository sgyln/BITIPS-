"use client";
import { useState } from "react";
import { Field, Logo } from "@/components/ui";
import { useApp } from "@/components/Providers";

export default function LoginPage() {
  const { login, register, resetPassword, notice, signedIn, toast } = useApp();
  const [mode, setMode] = useState("in"), [err, setErr] = useState({}), [banner, setBanner] = useState(""), [info, setInfo] = useState(""), [busy, setBusy] = useState(false);
  const blank = { first: "", last: "", email: "", phone: "", pw: "", pw2: "" };
  const [f, setF] = useState(blank);
  const up = mode === "up", forgot = mode === "forgot";
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const switchTo = (m) => { setMode(m); setErr({}); setBanner(""); setInfo(""); setF({ ...blank, email: f.email }); };
  const bad = (k) => (err[k] ? "border-df" : "");
  const submit = async (e) => {
    e.preventDefault();
    const em = f.email.trim().toLowerCase(), x = {};
    if (up && !f.first.trim()) x.first = "Enter your first name";
    if (up && !f.last.trim()) x.last = "Enter your last name";
    if (!/^\S+@\S+\.\S+$/.test(em)) x.email = "Enter a valid email";
    if (up && f.phone && !/^[0-9+\-\s]{7,20}$/.test(f.phone)) x.phone = "Enter a valid phone number";
    if (!forgot && f.pw.length < 8) x.pw = "Use at least 8 characters";
    if (up && f.pw2 !== f.pw) x.pw2 = "Passwords do not match";
    setErr(x); setBanner(""); setInfo(""); if (Object.keys(x).length) return;
    setBusy(true);
    try {
      if (forgot) { const m = await resetPassword(em); if (m) setBanner(m); else setInfo("If that email has an account, a reset link is on its way."); }
      else {
        const res = up ? await register(f.first.trim(), f.last.trim(), em, f.phone.trim(), f.pw) : await login(em, f.pw);
        if (res.error) setBanner(res.error);
        else if (res.confirm) { setMode("in"); setF({ ...blank, email: em }); setInfo("Account created. Open the confirmation link we emailed you, then sign in."); }
        else toast(up ? "Account created. Let's set your preferences." : "Welcome back");
      }
    } catch { setBanner("Can't reach the server. Check your connection."); }
    setBusy(false);
  };
  return (
    <div className="grid lg:grid-cols-2 min-h-screen">
      <div className="hidden lg:flex bg-bg2 px-20 py-16 flex-col gap-5 justify-center">
        <Logo size={72} />
        <h2 className="text-[40px] leading-[48px] tracking-[-1px] font-semibold max-w-[460px]">Plan trips that fit your budget.</h2>
        <p className="text-tx2 max-w-[440px]">Budget-Based Intelligent Travel Itinerary Planning System. Rule-based itineraries validated against your spending limit. Pilot destinations: Bacolod, Silay and Mambukal.</p>
      </div>
      <div className="grid place-items-center p-4 sm:p-6 overflow-auto">
        <form onSubmit={submit} noValidate className="bg-card border border-bd rounded-3xl p-6 sm:p-9 w-full max-w-[480px]">
          <h3 className="text-[28px] leading-9 tracking-[-.5px] font-semibold">{up ? "Create account" : forgot ? "Reset password" : "Welcome back"}</h3>
          <p className="text-tx2">{up ? "Register as a traveler to start planning." : forgot ? "We'll email you a link to set a new password." : "Sign in as a traveler or administrator."}</p>
          <div className="flex gap-2 mt-4"><button type="button" onClick={() => switchTo("in")} className={`chip ${mode === "in" ? "chip-on" : ""}`}>Sign in</button><button type="button" onClick={() => switchTo("up")} className={`chip ${up ? "chip-on" : ""}`}>Register</button></div>
          {(banner || notice) && <div className="note note-w" role="alert">{banner || notice}</div>}
          {info && <div className="note" role="status">{info}</div>}
          {up && <div className="grid grid-cols-2 gap-3"><Field label="First name" error={err.first}><input className={`input ${bad("first")}`} value={f.first} onChange={on("first")} autoComplete="given-name" maxLength={50} /></Field><Field label="Last name" error={err.last}><input className={`input ${bad("last")}`} value={f.last} onChange={on("last")} autoComplete="family-name" maxLength={50} /></Field></div>}
          <Field label="Email" error={err.email}><input className={`input ${bad("email")}`} type="email" value={f.email} onChange={on("email")} autoComplete="email" /></Field>
          {up && <Field label="Phone number (optional)" error={err.phone}><input className={`input ${bad("phone")}`} value={f.phone} onChange={on("phone")} autoComplete="tel" maxLength={20} /></Field>}
          {!forgot && <Field label="Password" error={err.pw}><input className={`input ${bad("pw")}`} type="password" value={f.pw} onChange={on("pw")} autoComplete={up ? "new-password" : "current-password"} /></Field>}
          {up && <Field label="Confirm password" error={err.pw2}><input className={`input ${bad("pw2")}`} type="password" value={f.pw2} onChange={on("pw2")} autoComplete="new-password" /></Field>}
          <button className="btn-p w-full mt-5" disabled={busy || signedIn}>{busy || signedIn ? "Please wait…" : up ? "Create account" : forgot ? "Send reset link" : "Sign in"}</button>
          {mode === "in" && <button type="button" className="block mx-auto mt-3.5 text-br font-medium" onClick={() => switchTo("forgot")}>Forgot password?</button>}
        </form>
      </div>
    </div>
  );
}
