"use client";
import { useState } from "react";
import { Field, Logo } from "@/components/ui";
import { useApp } from "@/components/Providers";

const REG_STEPS = [
  { title: "What's your name?", sub: "Let's start with how we should address you." },
  { title: "How can we reach you?", sub: "We'll use your email for sign-in and trip confirmations." },
  { title: "Secure your account", sub: "Choose a password with at least 8 characters." },
];

// Put a photo at /public/login-hero.jpg (Mambukal, Silay heritage houses or Bacolod).
// If the file is missing, the gradient layers below still render.
const HERO_BG = [
  "linear-gradient(to top, rgba(24,20,16,.92) 0%, rgba(24,20,16,.55) 38%, rgba(24,20,16,.15) 70%, rgba(24,20,16,.35) 100%)",
  "radial-gradient(60% 50% at 85% 10%, rgba(245,158,11,.5) 0%, rgba(245,158,11,0) 70%)",
  "radial-gradient(70% 60% at 0% 100%, rgba(61,100,115,.7) 0%, rgba(61,100,115,0) 70%)",
  'url("https://images.squarespace-cdn.com/content/v1/5d8eff8d899bd9381a94a113/c5418ce5-8a01-4527-9f94-12e1bfa49155/negros+occidental+tourist+spot+The+Ruins.JPG?format=750w")',
  "linear-gradient(135deg, #243b45 0%, #3d6473 50%, #b7791f 140%)",
].join(", ");

const DESTINATIONS = [
  { name: "Bacolod", dot: "bg-[#f0a36b]" },
  { name: "Silay", dot: "bg-[#7cc4d8]" },
  { name: "Mambukal", dot: "bg-[#8fd19e]" },
];

const FEATURES = ["Budget-validated", "Rule-based", "Local spots"];

const BTN_ACCENT = "!bg-br hover:!bg-[#325563] !text-white shadow-[0_8px_20px_-8px_rgba(61,100,115,.7)]";

export default function LoginPage() {
  const { login, register, resetPassword, notice, signedIn, toast } = useApp();
  const [mode, setMode] = useState("in");
  const [step, setStep] = useState(0);
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState({});
  const [banner, setBanner] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const blank = { first: "", last: "", email: "", phone: "", pw: "", pw2: "" };
  const [f, setF] = useState(blank);

  const up = mode === "up";
  const forgot = mode === "forgot";
  const on = (k) => (e) => {
    setF({ ...f, [k]: e.target.value });
    if (err[k]) setErr({ ...err, [k]: undefined });
  };

  const switchTo = (m) => {
    setMode(m);
    setStep(0);
    setErr({});
    setBanner("");
    setInfo("");
    setF({ ...blank, email: f.email });
  };

  const bad = (k) => (err[k] ? "border-df" : "");

  const validateStep = (s) => {
    const x = {};
    const em = f.email.trim().toLowerCase();
    if (s === 0) {
      if (!f.first.trim()) x.first = "Enter your first name";
      if (!f.last.trim()) x.last = "Enter your last name";
    } else if (s === 1) {
      if (!/^\S+@\S+\.\S+$/.test(em)) x.email = "Enter a valid email";
      if (f.phone && !/^[0-9+\-\s]{7,20}$/.test(f.phone)) x.phone = "Enter a valid phone number";
    } else if (s === 2) {
      if (f.pw.length < 8) x.pw = "Use at least 8 characters";
      if (f.pw2 !== f.pw) x.pw2 = "Passwords do not match";
    }
    setErr(x);
    return Object.keys(x).length === 0;
  };

  const nextStep = () => {
    setBanner("");
    if (validateStep(step)) setStep((s) => Math.min(2, s + 1));
  };

  const submit = async (e) => {
    e.preventDefault();
    setBanner("");
    setInfo("");

    if (up && step < 2) {
      nextStep();
      return;
    }

    const em = f.email.trim().toLowerCase();
    const x = {};
    if (up) {
      if (!f.first.trim()) x.first = "Enter your first name";
      if (!f.last.trim()) x.last = "Enter your last name";
      if (!/^\S+@\S+\.\S+$/.test(em)) x.email = "Enter a valid email";
      if (f.phone && !/^[0-9+\-\s]{7,20}$/.test(f.phone)) x.phone = "Enter a valid phone number";
      if (f.pw.length < 8) x.pw = "Use at least 8 characters";
      if (f.pw2 !== f.pw) x.pw2 = "Passwords do not match";
    } else {
      if (!/^\S+@\S+\.\S+$/.test(em)) x.email = "Enter a valid email";
      if (!forgot && f.pw.length < 8) x.pw = "Use at least 8 characters";
    }
    setErr(x);
    if (Object.keys(x).length) return;

    setBusy(true);
    try {
      if (forgot) {
        const m = await resetPassword(em);
        if (m) setBanner(m);
        else setInfo("If that email has an account, a reset link is on its way.");
      } else {
        const res = up
          ? await register(f.first.trim(), f.last.trim(), em, f.phone.trim(), f.pw)
          : await login(em, f.pw);
        if (res.error) setBanner(res.error);
        else if (res.confirm) {
          setMode("in");
          setStep(0);
          setF({ ...blank, email: em });
          setInfo("Account created. Open the confirmation link we emailed you, then sign in.");
        } else {
          toast(up ? "Account created. Let's set your preferences." : "Welcome back");
        }
      }
    } catch {
      setBanner("Can't reach the server. Check your connection.");
    }
    setBusy(false);
  };

  return (
    <div className="grid lg:grid-cols-2 min-h-screen">
      {/* Hero */}
      <div
        className="hidden lg:flex relative overflow-hidden flex-col justify-between px-16 py-14 text-white"
        style={{ background: HERO_BG, backgroundSize: "cover", backgroundPosition: "center" }}
      >
        <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-hi/30 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-br/40 blur-3xl pointer-events-none" />

        <div className="relative inline-flex w-fit items-center gap-3 rounded-2xl bg-white/90 p-2 shadow-lg">
          <Logo size={48} />
        </div>

        <div className="relative flex flex-col gap-5">
          <h2 className="text-[44px] leading-[52px] tracking-[-1px] font-semibold max-w-[480px] drop-shadow-sm">
            Plan trips that fit your <span className="text-[#fbbf5a]">budget.</span>
          </h2>
          <p className="text-white/80 max-w-[460px]">
            Budget-Based Intelligent Travel Itinerary Planning System. Rule-based itineraries validated against your spending limit.
          </p>

          <div className="flex flex-wrap gap-2">
            {DESTINATIONS.map((d) => (
              <span
                key={d.name}
                className="inline-flex items-center gap-2 rounded-full bg-white/15 border border-white/25 backdrop-blur px-3.5 py-1.5 text-sm font-medium"
              >
                <span className={`h-2 w-2 rounded-full ${d.dot}`} />
                {d.name}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-2 pt-3 border-t border-white/20 text-[13px] text-white/75">
            {FEATURES.map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fbbf5a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Form */}
      <div className="relative grid place-items-center p-4 sm:p-6 overflow-auto bg-[radial-gradient(60%_50%_at_100%_0%,rgba(245,158,11,.12),transparent_70%),radial-gradient(60%_50%_at_0%_100%,rgba(61,100,115,.12),transparent_70%)]">
        <form
          onSubmit={submit}
          noValidate
          className="bg-card border border-bd rounded-3xl p-6 sm:p-9 w-full max-w-[480px] shadow-[0_24px_60px_-24px_rgba(47,40,30,.35)]"
        >
          <div className="lg:hidden flex items-center gap-3 mb-5">
            <Logo size={44} />
            <span className="font-semibold tracking-[-.3px]">BITIPS</span>
          </div>

          <div className="flex gap-2 mb-6">
            <button type="button" onClick={() => switchTo("in")} className={`chip ${mode === "in" ? "chip-on" : ""}`}>
              Sign in
            </button>
            <button type="button" onClick={() => switchTo("up")} className={`chip ${up ? "chip-on" : ""}`}>
              Register
            </button>
          </div>

          {up && (
            <div className="mb-5">
              <div className="flex justify-between items-center lab text-tx2 mb-2">
                <span>Step {step + 1} of {REG_STEPS.length}</span>
                <span>{Math.round(((step + 1) / REG_STEPS.length) * 100)}%</span>
              </div>
              <div className="h-1.5 w-full bg-bg2 rounded-full overflow-hidden">
                <div
                  className="h-full fx-progress rounded-full transition-all duration-300"
                  style={{ width: `${((step + 1) / REG_STEPS.length) * 100}%` }}
                />
              </div>
            </div>
          )}

          <h3 className="text-[26px] leading-8 tracking-[-.5px] font-semibold">
            {up ? REG_STEPS[step].title : forgot ? "Reset password" : "Welcome back"}
          </h3>
          <p className="text-tx2 mt-1">
            {up
              ? REG_STEPS[step].sub
              : forgot
              ? "We'll email you a link to set a new password."
              : "Sign in as a traveler or administrator."}
          </p>

          {(banner || notice) && <div className="note note-w" role="alert">{banner || notice}</div>}
          {info && <div className="note" role="status">{info}</div>}

          {/* Register: Step-by-step frames */}
          {up ? (
            <div key={step} className="mt-4 fx-frame-enter">
              {step === 0 && (
                <div className="flex flex-col gap-1">
                  <Field label="First name" error={err.first}>
                    <input
                      className={`input ${bad("first")}`}
                      value={f.first}
                      onChange={on("first")}
                      autoComplete="given-name"
                      placeholder="e.g. Juan"
                      maxLength={50}
                      autoFocus
                    />
                  </Field>
                  <Field label="Last name" error={err.last}>
                    <input
                      className={`input ${bad("last")}`}
                      value={f.last}
                      onChange={on("last")}
                      autoComplete="family-name"
                      placeholder="e.g. Dela Cruz"
                      maxLength={50}
                    />
                  </Field>
                </div>
              )}

              {step === 1 && (
                <div className="flex flex-col gap-1">
                  <Field label="Email address" error={err.email}>
                    <input
                      className={`input ${bad("email")}`}
                      type="email"
                      value={f.email}
                      onChange={on("email")}
                      autoComplete="email"
                      placeholder="you@example.com"
                      autoFocus
                    />
                  </Field>
                  <Field label="Phone number (optional)" error={err.phone}>
                    <input
                      className={`input ${bad("phone")}`}
                      value={f.phone}
                      onChange={on("phone")}
                      autoComplete="tel"
                      placeholder="e.g. +63 917 123 4567"
                      maxLength={20}
                    />
                  </Field>
                </div>
              )}

              {step === 2 && (
                <div className="flex flex-col gap-1">
                  <Field label="Password" error={err.pw}>
                    <input
                      className={`input ${bad("pw")}`}
                      type={showPw ? "text" : "password"}
                      value={f.pw}
                      onChange={on("pw")}
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      autoFocus
                    />
                  </Field>
                  <Field label="Confirm password" error={err.pw2}>
                    <input
                      className={`input ${bad("pw2")}`}
                      type={showPw ? "text" : "password"}
                      value={f.pw2}
                      onChange={on("pw2")}
                      autoComplete="new-password"
                      placeholder="Re-enter your password"
                    />
                  </Field>
                  <label className="flex items-center gap-2 text-[13px] text-tx2 -mt-1"><input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} /> Show password</label>
                </div>
              )}

              <div className="flex items-center gap-3 mt-6">
                {step > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setErr({});
                      setBanner("");
                      setStep((s) => s - 1);
                    }}
                    className="btn h-12 px-6"
                  >
                    ← Back
                  </button>
                )}
                {step < 2 ? (
                  <button type="button" onClick={nextStep} className={`btn-p flex-1 ${BTN_ACCENT}`}>
                    Continue →
                  </button>
                ) : (
                  <button className={`btn-p flex-1 ${BTN_ACCENT}`} disabled={busy || signedIn}>
                    {busy || signedIn ? "Please wait…" : "Create account"}
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Sign in / Forgot password */
            <div>
              <Field label="Email" error={err.email}>
                <input
                  className={`input ${bad("email")}`}
                  type="email"
                  value={f.email}
                  onChange={on("email")}
                  autoComplete="email"
                />
              </Field>
              {!forgot && (<>
                <Field label="Password" error={err.pw}>
                  <input
                    className={`input ${bad("pw")}`}
                    type={showPw ? "text" : "password"}
                    value={f.pw}
                    onChange={on("pw")}
                    autoComplete="current-password"
                  />
                </Field>
                <label className="flex items-center gap-2 text-[13px] text-tx2 -mt-1"><input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} /> Show password</label>
              </>)}
              <button className={`btn-p w-full mt-5 ${BTN_ACCENT}`} disabled={busy || signedIn}>
                {busy || signedIn ? "Please wait…" : forgot ? "Send reset link" : "Sign in"}
              </button>
              {mode === "in" && (
                <button type="button" className="block mx-auto mt-3.5 text-br font-medium" onClick={() => switchTo("forgot")}>
                  Forgot password?
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
