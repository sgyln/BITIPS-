"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { audit, diff, friendly, insert, loadDb, now } from "@/lib/db";
import { configured, supabase } from "@/lib/supabase";
import { money } from "@/lib/engine";
import { CURS, prefToRow } from "@/lib/consts";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
const PUBLIC = ["/login", "/reset-password"];
const SUSPENDED = "This account is suspended. Contact an administrator.";
const LIVE = ["profiles", "destination", "activity", "accommodation", "meal_option", "transport_option", "system_rule", "itinerary", "booking"];

export default function Providers({ children }) {
  const router = useRouter(), path = usePathname();
  const [authId, setAuthId] = useState(undefined); // undefined = still restoring the session
  const [db, setDb] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [notice, setNotice] = useState("");
  const [picks, setPicks] = useState([]);
  const [draft, setDraft] = useState(null);
  const [search, setSearch] = useState({ q: "", c: "All" });
  const [toastS, setToastS] = useState(null);
  const ref = useRef(null), timer = useRef(null), uidRef = useRef(null);
  const queue = useRef(Promise.resolve()), pending = useRef(0), version = useRef(0), stale = useRef(false);
  const failProvider = useRef(false), failPayment = useRef(false);

  const toast = useCallback((msg, label, fn) => {
    clearTimeout(timer.current); setToastS({ msg, label, fn });
    timer.current = setTimeout(() => setToastS(null), label ? 10000 : 6000); // long enough to read, and to reach the action
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setAuthId(session?.user.id ?? null);
      if (event === "PASSWORD_RECOVERY") router.replace("/reset-password");
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  const clear = () => { ref.current = null; uidRef.current = null; setDb(null); setPicks([]); setDraft(null); };

  // Replace local state with the server's. Skipped (and retried later) if writes are in flight.
  const reload = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    if (pending.current) { stale.current = true; return; }
    const v = version.current;
    try {
      const d = await loadDb();
      if (v !== version.current || pending.current) { stale.current = true; return; }
      const me = d.user.find((u) => u.auth_id === session.user.id);
      if (!me) throw new Error("No profile exists for this account.");
      if (me.AccountStatus !== "Active") { setNotice(SUSPENDED); clear(); await supabase.auth.signOut(); return; }
      uidRef.current = me.UserID; ref.current = d; setDb(d); setLoadError(null);
    } catch (e) {
      if (!ref.current) setLoadError(friendly(e));
    }
  }, []);

  useEffect(() => {
    if (authId === undefined) return;
    clear(); setLoadError(null);
    if (!authId) return;
    reload();
    let t;
    const soon = () => { clearTimeout(t); t = setTimeout(reload, 600); };
    const ch = supabase.channel("bitips-live");
    LIVE.forEach((table) => ch.on("postgres_changes", { event: "*", schema: "public", table }, soon));
    ch.subscribe();
    window.addEventListener("focus", soon);
    return () => { clearTimeout(t); window.removeEventListener("focus", soon); supabase.removeChannel(ch); };
  }, [authId, reload]);

  // Every write goes through commit(): clone -> mutate -> re-render -> persist atomically (in order).
  const write = (fn) => {
    const prev = ref.current, next = structuredClone(prev), result = fn(next), ops = diff(prev, next, uidRef.current);
    ref.current = next; setDb(next); version.current++;
    if (!ops.length) return { result, done: queue.current.then(() => null) };
    pending.current++;
    const done = queue.current.then(async () => {
      let error = null;
      try { error = friendly((await supabase.rpc("apply_changes", { ops })).error); } catch (e) { error = friendly(e); }
      pending.current--;
      if (error) stale.current = true;
      if (!pending.current && stale.current) { stale.current = false; await reload(); }
      return error;
    });
    queue.current = done;
    return { result, done };
  };
  const commit = (fn) => { const w = write(fn); w.done.then((e) => e && toast(`Not saved: ${e}`)); return w.result; };
  // Like commit(), but resolves to an error message (or null) once the database has answered.
  const save = (fn) => write(fn).done;
  const flush = () => queue.current;

  const user = db && db.user.find((u) => u.auth_id === authId);
  const isAdmin = user?.UserRole === "Administrator";
  const prefRow = db && user ? db.user_preference.find((p) => p.UserID === user.UserID) : null;

  // Route guards: login -> preferences (travelers) -> app; administrators go to /admin. The database enforces the same rules.
  useEffect(() => {
    if (authId === undefined) return;
    if (!authId) { if (!PUBLIC.includes(path)) router.replace("/login"); return; }
    if (!user || path === "/reset-password") return;
    if (isAdmin) { if (!path.startsWith("/admin")) router.replace("/admin"); return; }
    if (path.startsWith("/admin")) { router.replace("/"); return; }
    if (!prefRow) { if (path !== "/onboarding") router.replace("/onboarding"); return; }
    if (path === "/login" || path === "/onboarding") router.replace("/");
  }, [authId, user, isAdmin, prefRow, path, router]);

  const logAuth = (uid, type, desc) => supabase.rpc("apply_changes", { ops: [{ t: "audit_log", op: "insert", row: { UserID: uid, ActionType: type, ActionDescription: desc, ActivityStatus: "Success" } }] });
  const myProfile = async (id) => (await supabase.from("profiles").select("*").eq("auth_id", id).single()).data;

  const api = {
    db, user, isAdmin, prefRow, commit, save, flush, reload, toast, notice, picks, setPicks, draft, setDraft, search, setSearch, failProvider, failPayment,
    signedIn: Boolean(authId),
    cur: prefRow?.DisplayCurrency || "PHP",
    fmt: (n) => money(n, prefRow?.DisplayCurrency || "PHP", (CURS[prefRow?.DisplayCurrency] || CURS.PHP).r),
    async register(first, last, email, phone, pw) {
      setNotice("");
      const { data, error } = await supabase.auth.signUp({ email, password: pw, options: { data: { first_name: first, last_name: last, phone }, emailRedirectTo: `${window.location.origin}/login` } });
      if (error) return { error: error.message };
      if (data.user && data.user.identities?.length === 0) return { error: "An account with this email already exists." };
      if (!data.session) return { confirm: true };
      const p = await myProfile(data.user.id); if (p) await logAuth(p.UserID, "REGISTER", "New traveler account registered");
      return {};
    },
    async login(email, pw) {
      setNotice("");
      const { data, error } = await supabase.auth.signInWithPassword({ email, password: pw });
      if (error) return { error: error.code === "email_not_confirmed" ? "Confirm your email first. Check your inbox." : error.code === "invalid_credentials" ? "Incorrect email or password." : friendly(error) };
      const p = await myProfile(data.user.id);
      if (!p || p.AccountStatus !== "Active") { await supabase.auth.signOut(); return { error: SUSPENDED }; }
      await logAuth(p.UserID, "LOGIN", `${p.UserRole} signed in`);
      return {};
    },
    async resetPassword(email) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
      return error ? friendly(error) : null;
    },
    async changePassword(pw) {
      const { error } = await supabase.auth.updateUser({ password: pw });
      return error ? error.message : null;
    },
    // Deletes the account on the server (see delete_my_account in migration 0012), then signs out.
    async deleteAccount() {
      await flush();
      const { data, error } = await supabase.rpc("delete_my_account");
      if (error) return { error: friendly(error) };
      setNotice(data?.keptBookedTrips ? "Your account was deleted. Booked trips and their payment records are kept without your name, as the law and our booking partners require." : "Your account was deleted.");
      clear(); await supabase.auth.signOut(); router.replace("/login");
      return { ok: true };
    },
    async logout() {
      if (user) await save((d) => audit(d, user.UserID, "LOGOUT", "Signed out"));
      await supabase.auth.signOut(); clear(); router.replace("/login");
    },
    savePrefs(p) {
      commit((d) => {
        const row = prefToRow(p), ex = d.user_preference.find((x) => x.UserID === user.UserID);
        if (ex) Object.assign(ex, row, { UpdatedAt: now() }); else insert(d, "user_preference", { UserID: user.UserID, ...row, UpdatedAt: now(), DisplayCurrency: "PHP", Language: "English", NotifyBudgetAlerts: true, NotifyReminders: true, NotifyTips: false });
        audit(d, user.UserID, "PREFERENCES_UPDATED", "Travel preferences saved");
      });
    },
    setSetting(patch) { commit((d) => { Object.assign(d.user_preference.find((x) => x.UserID === user.UserID), patch, { UpdatedAt: now() }); audit(d, user.UserID, "SETTINGS_UPDATED", Object.keys(patch).join(", ")); }); },
    async updateProfile(first, last, email, phone) {
      const emailChanged = email !== user.Email.toLowerCase();
      if (emailChanged) {
        const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${window.location.origin}/profile` });
        if (error) return { error: error.message };
      }
      const error = await save((d) => { Object.assign(d.user.find((u) => u.UserID === user.UserID), { FirstName: first, LastName: last, PhoneNumber: phone, UpdatedAt: now() }); audit(d, user.UserID, "PROFILE_UPDATED", "Profile details changed"); });
      return error ? { error } : { emailChanged };
    },
  };

  const wait = (children) => <div className="min-h-screen grid place-items-center p-8"><div className="text-center max-w-[480px]">{children}</div></div>;
  let body;
  if (!configured) body = wait(<p>Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, then rebuild.</p>);
  else if (authId === undefined) body = wait(<div className="spin" />);
  else if (PUBLIC.includes(path) && !loadError) body = children;
  else if (loadError) body = wait(<><p className="mb-4">Couldn&apos;t load your data. {loadError}</p><div className="flex gap-2 justify-center"><button className="btn-p" onClick={reload}>Retry</button><button className="btn !h-12" onClick={() => supabase.auth.signOut()}>Sign out</button></div></>);
  else if (!user) body = wait(<div className="spin" />);
  else if (isAdmin !== path.startsWith("/admin")) body = wait(<div className="spin" />);
  else body = children;

  return (
    <Ctx.Provider value={api}>
      {body}
      <div role="status" aria-live="polite" aria-atomic="true" className="fixed left-1/2 -translate-x-1/2 bottom-24 z-[1100] w-max max-w-[92vw]">
        {toastS && (
          <div className="bg-tx text-white pl-[18px] pr-2 py-2 rounded-full flex items-center gap-1">
            <span className="py-0.5">{toastS.msg}</span>
            {toastS.label && <button className="ml-1.5 px-2 py-0.5 font-semibold text-mo" onClick={() => { toastS.fn?.(); setToastS(null); }}>{toastS.label}</button>}
            <button aria-label="Dismiss message" className="px-2 text-white/70 hover:text-white" onClick={() => setToastS(null)}>✕</button>
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
