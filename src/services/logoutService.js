import { markSessionLoggedOut } from "../hooks/useAutoLogout.js";
import { supabase } from "./supabase.js";
import { clearPushBinding } from "../features/notifications/pushDevice.js";
import { completeLogout } from "./logoutContract.js";

export async function encerrarSessao() {
  // The server also removes session-bound subscriptions when Auth signs out.
  await clearPushBinding().catch(() => {});
  await completeLogout({
    signOut: () => supabase.auth.signOut(),
    markLoggedOut: markSessionLoggedOut,
  });
}
