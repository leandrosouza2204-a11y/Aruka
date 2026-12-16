import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import LoadingFallback from "../components/LoadingFallback";
import { supabase } from "../services/supabase";
import { resolverDestinoPosLogin, restoreNotificationDestination } from "./loginRouting";

export default function ResumeSession({ children }) {
  const { state } = useLocation();
  const [loading, setLoading] = useState(true);
  const [destination, setDestination] = useState(null);

  useEffect(() => {
    let active = true;

    async function resume() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!active || error || !data.session?.user) return;

        const route = await resolverDestinoPosLogin();
        if (active) setDestination(route);
      } catch {
        // Keep the public entry available if session recovery fails.
      } finally {
        if (active) setLoading(false);
      }
    }

    resume();
    return () => { active = false; };
  }, []);

  if (loading) return <LoadingFallback texto="Carregando sessão..." variant="route" />;
  return destination
    ? <Navigate to={restoreNotificationDestination(destination, state?.from)} replace />
    : children;
}
