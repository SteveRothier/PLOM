import type { Session, SupabaseClient } from "@supabase/supabase-js";

const storageKey = "plom-device";

type Credentials = { email: string; password: string };

export async function ensureDeviceSession(supabase: SupabaseClient): Promise<Session> {
  const current = await supabase.auth.getSession();
  if (current.data.session) return current.data.session;

  const credentials = deviceCredentials();
  const signed = await supabase.auth.signInWithPassword(credentials);
  if (signed.data.session) return signed.data.session;

  const created = await supabase.auth.signUp(credentials);
  if (created.data.session) return created.data.session;

  const again = await supabase.auth.signInWithPassword(credentials);
  if (again.data.session) return again.data.session;

  throw new Error(created.error?.message || signed.error?.message || again.error?.message || "session");
}

function deviceCredentials(): Credentials {
  const saved = readSaved();
  if (saved) return saved;
  const created = {
    email: `appareil-${crypto.randomUUID()}@plom.test`,
    password: crypto.randomUUID(),
  };
  localStorage.setItem(storageKey, JSON.stringify(created));
  return created;
}

function readSaved(): Credentials | null {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Credentials>;
    if (typeof parsed.email === "string" && typeof parsed.password === "string" && parsed.password.length >= 6) {
      return { email: parsed.email, password: parsed.password };
    }
  } catch {
    return null;
  }
  return null;
}
