import { useEffect, useState } from "react";
import { consumeInitialLinkActivity, supabase } from "../services/supabase.js";
import { writeLastActivity } from "../services/sessionActivity.js";

async function loadCurrentSession() {
  const { data, error } = await supabase.auth.getSession();
  if (!error && data.session?.user) {
    if (consumeInitialLinkActivity(data.session)) writeLastActivity();
    return data.session;
  }
  const code = new URLSearchParams(window.location.search).get("code");
  if (!code) return null;
  const { data: exchanged, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError || !exchanged.session?.user) return null;
  writeLastActivity();
  return exchanged.session;
}

export function useAuthLinkSession() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    let active = true;
    let bootstrapped = false;
    let signedOut = false;
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "SIGNED_OUT") {
        signedOut = true;
        setUser(null);
        setLoading(false);
      } else if (bootstrapped) {
        setUser(session?.user || null);
      }
    });

    loadCurrentSession().then(session => {
      if (active && !signedOut) setUser(session?.user || null);
    }).catch(() => {
      if (active) setUser(null);
    }).finally(() => {
      if (!active) return;
      bootstrapped = true;
      setLoading(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return { loading, user };
}
