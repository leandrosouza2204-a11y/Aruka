import { createClient } from "@supabase/supabase-js";
import { createInitialLinkActivityTracker } from "../auth/linkSessionActivity.js";

const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY;

export const supabaseConfigurado = Boolean(supabaseUrl && supabaseAnonKey);
const consumeLink = createInitialLinkActivityTracker(typeof window === "undefined" ? null : window.location.href);

export function consumeInitialLinkActivity(session) {
  return consumeLink(session, typeof window === "undefined" ? null : window.location.href);
}

if (!supabaseConfigurado) {
  console.warn(
    "Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env."
  );
}

export const supabase = createClient(
  supabaseUrl || "https://placeholder.supabase.co",
  supabaseAnonKey || "placeholder-anon-key",
  {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
    },
  }
);
