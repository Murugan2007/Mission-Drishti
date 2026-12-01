import { createContext, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isBackendConfigured, supabase } from '@/lib/supabase';

export type Role = 'commander' | 'analyst' | 'field' | 'viewer';
interface Auth { session: Session | null; role: Role; name: string; loading: boolean; guest: boolean; canApprove: boolean; canRun: boolean; signOut: () => void; enterGuest: () => void }
const Ctx = createContext<Auth | null>(null);
export const useAuth = () => { const c = useContext(Ctx); if (!c) throw new Error('AuthProvider missing'); return c; };

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role>('viewer');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(isBackendConfigured);
  const [guest, setGuest] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!supabase || !session) { setRole('viewer'); setName(''); return; }
    void supabase.from('profiles').select('role, display_name').eq('id', session.user.id).maybeSingle().then(({ data }) => { setRole((data?.role as Role) ?? 'viewer'); setName(data?.display_name ?? session.user.email ?? ''); });
  }, [session]);

  // Not configured -> local demo: full UI, nothing persisted.
  const demo = !isBackendConfigured;
  const r: Role = demo ? 'commander' : role;
  const value: Auth = { session, role: r, name: demo ? 'Demo operator' : name, loading, guest: guest || demo, canApprove: r === 'commander', canRun: r === 'commander' || r === 'analyst', signOut: () => { setGuest(false); void supabase?.auth.signOut(); }, enterGuest: () => setGuest(true) };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { session, loading, guest, name, role, signOut, enterGuest } = useAuth();
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  if (!isBackendConfigured || session || guest) return <>{children}{isBackendConfigured && <div className="auth-chip">{session ? <>{name} · {role} <button onClick={signOut}>Sign out</button></> : <>Guest (read-only) <button onClick={signOut}>Sign in</button></>}</div>}</>;
  if (loading) return <div className="auth-screen">Loading…</div>;
  const go = async (fn: () => Promise<{ error: { message: string } | null }>) => { setBusy(true); setErr(''); const { error } = await fn(); if (error) setErr(error.message); setBusy(false); };
  const google = () => go(async () => supabase!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } }));
  const signIn = () => go(() => supabase!.auth.signInWithPassword({ email, password: pw }));
  const signUp = () => go(async () => { const r = await supabase!.auth.signUp({ email, password: pw, options: { emailRedirectTo: window.location.origin } }); if (!r.error && !r.data.session) setErr('Check your email to confirm your account.'); return r; });
  return <div className="auth-screen"><form className="auth-card" onSubmit={(e) => { e.preventDefault(); void signIn(); }}>
    <h1>Mission Drishti</h1><p>Emergency operations centre · sign in</p>
    <button type="button" className="auth-google" disabled={busy} onClick={() => void google()}><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.2 5.5-4.7 7.2l7.6 5.9c4.4-4.1 6.9-10.1 6.9-17.6z"/><path fill="#FBBC05" d="M10.5 28.7a14.500 14.500 0 010-9.400l-7.900-6.100a24 24 0 000 21.600l7.900-6.100z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.600-5.900c-2.100 1.400-4.900 2.300-8.300 2.300-6.300 0-11.600-4.100-13.500-9.800l-7.900 6.100C6.500 42.600 14.600 48 24 48z"/></svg>Continue with Google</button>
    <div className="auth-or">or</div>
    <input type="email" required placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
    <input type="password" required minLength={8} placeholder="Password (8+ characters)" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
    {err && <div className="auth-err" role="alert">{err}</div>}
    <button type="submit" className="auth-primary" disabled={busy}>Sign in</button>
    <button type="button" className="auth-link" disabled={busy} onClick={() => void signUp()}>Create account</button>
    <button type="button" className="auth-link" onClick={enterGuest}>Continue as guest (read-only)</button>
    <small>New accounts start as <b>viewer</b>. A project admin promotes roles in Supabase.</small>
  </form></div>;
}
