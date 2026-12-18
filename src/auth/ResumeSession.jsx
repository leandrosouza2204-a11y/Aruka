import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import AutoLogoutProvider from "../components/AutoLogoutProvider";
import LoadingFallback from "../components/LoadingFallback";
import { supabase } from "../services/supabase";
import { resolverDestinoPosLogin, restoreNotificationDestination } from "./loginRouting";

export default function ResumeSession({ children }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    let active = true;
    let signedOut = false;
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (!active || event !== "SIGNED_OUT") return;
      signedOut = true;
      setUser(null);
      setLoading(false);
    });

    async function resume() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!active || signedOut || error || !data.session?.user) return;
        setUser(data.session.user);
      } catch {
        // Keep the public entry available if session recovery fails.
      } finally {
        if (active) setLoading(false);
      }
    }

    resume();
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  if (loading) return <LoadingFallback texto="Carregando sessão..." variant="route" />;
  if (!user) return children;
  return <AutoLogoutProvider key={user.id} user={user}><AuthenticatedDestination /></AutoLogoutProvider>;
}

function AuthenticatedDestination() {
  const { state } = useLocation();
  const [destination, setDestination] = useState(null);

  useEffect(() => {
    let active = true;
    resolverDestinoPosLogin().then((route) => {
      if (active) setDestination(route);
    });
    return () => { active = false; };
  }, []);

  return destination
    ? <Navigate to={restoreNotificationDestination(destination, state?.from)} replace />
    : <LoadingFallback texto="Carregando sessão..." variant="route" />;
}
