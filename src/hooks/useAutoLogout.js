import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { isNotificationDestination, NOTIFICATION_LOGIN_ORIGIN } from "../auth/loginRouting";
import { SESSION_CONFIG } from "../config/sessionConfig";
import { completeLogout } from "../services/logoutContract.js";
import { markSessionLoggedOut, remainingSessionTime, writeLastActivity } from "../services/sessionActivity.js";
import { supabase } from "../services/supabase";

export { markSessionLoggedOut, writeLastActivity } from "../services/sessionActivity.js";

const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "wheel", "click", "touchstart", "touchmove"];
const isVisible = () => document.visibilityState === "visible";

export function useAutoLogout({ user, enabled = true } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const returnToNotifications = isNotificationDestination(location) || isNotificationDestination(location.state?.from);
  const active = Boolean(enabled && user);
  const [suspended, setSuspended] = useState(() => !isVisible());
  const [locked, setLocked] = useState(() => active && remainingSessionTime() === 0);
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [logoutError, setLogoutError] = useState("");
  const [request, setRequest] = useState(null);
  const timerRef = useRef(null);
  const lockedRef = useRef(locked);
  const warningRef = useRef(false);
  const requestRef = useRef(false);
  const runningRef = useRef(false);
  const failedRef = useRef(false);

  const clearTimer = useCallback(() => window.clearTimeout(timerRef.current), []);

  const logoutNow = useCallback(({ broadcast = true, automatic = false } = {}) => {
    if (requestRef.current) return;
    if (automatic && (!isVisible() || failedRef.current)) return;
    requestRef.current = true;
    lockedRef.current = true;
    clearTimer();
    setLocked(true);
    setLogoutError("");
    setRequest({ broadcast, automatic });
  }, [clearTimer]);

  // Commit the access lock (and remove the protected tree) before revoking Auth.
  useEffect(() => {
    if (!active || !request || runningRef.current) return;
    if (request.automatic && !isVisible()) {
      requestRef.current = false;
      setRequest(null);
      return;
    }
    runningRef.current = true;
    async function finishLogout() {
      try {
        await completeLogout({
          signOut: () => supabase.auth.signOut(),
          markLoggedOut: request.broadcast ? markSessionLoggedOut : () => {},
        });
        navigate("/login", {
          replace: true,
          state: returnToNotifications ? { from: NOTIFICATION_LOGIN_ORIGIN } : undefined,
        });
      } catch {
        runningRef.current = false;
        requestRef.current = false;
        failedRef.current = true;
        setRequest(null);
        setLogoutError("Não foi possível encerrar sua sessão. Tente novamente.");
      }
    }
    void finishLogout();
  }, [active, navigate, request, returnToNotifications]);

  const verifyElapsedTime = useCallback(function verify() {
    clearTimer();
    if (!active || !isVisible()) return;

    const remaining = remainingSessionTime();
    if (lockedRef.current || remaining === 0) {
      logoutNow({ automatic: true });
      return;
    }

    const warning = remaining <= SESSION_CONFIG.WARNING_BEFORE_LOGOUT;
    warningRef.current = warning;
    setRemainingSeconds(warning ? Math.ceil(remaining / 1000) : null);
    const delay = warning ? Math.min(remaining, 1000) : remaining - SESSION_CONFIG.WARNING_BEFORE_LOGOUT;
    timerRef.current = window.setTimeout(() => flushSync(verify), delay);
  }, [active, clearTimer, logoutNow]);

  const continueSession = useCallback(() => {
    if (!active || !isVisible() || lockedRef.current) return;
    if (remainingSessionTime() === 0) {
      logoutNow({ automatic: true });
      return;
    }
    writeLastActivity();
    verifyElapsedTime();
  }, [active, logoutNow, verifyElapsedTime]);

  useLayoutEffect(() => {
    if (!active) return undefined;

    function suspend() {
      clearTimer();
      setSuspended(true);
    }

    // Capture before child effects or input handlers can use a resumed session.
    function resume() {
      flushSync(() => {
        if (!isVisible()) {
          suspend();
          return;
        }
        verifyElapsedTime();
        setSuspended(false);
      });
    }

    function registerActivity(event) {
      if (!isVisible() || lockedRef.current) return;
      if (remainingSessionTime() === 0) {
        if (event.cancelable) event.preventDefault();
        event.stopImmediatePropagation();
        flushSync(() => logoutNow({ automatic: true }));
        return;
      }
      if (warningRef.current) return;
      // A focus change can synthesize a stationary pointer event; only input
      // from the user may extend the interactive activity deadline.
      if (!event.isTrusted || (event.type === "mousemove" && !event.movementX && !event.movementY)) return;
      writeLastActivity();
      verifyElapsedTime();
    }

    function handleStorage(event) {
      if ((event.key === SESSION_CONFIG.LOGGED_OUT_AT_KEY || event.key === SESSION_CONFIG.LEGACY_LOGGED_OUT_AT_KEY) && event.newValue) {
        flushSync(() => logoutNow({ broadcast: false }));
        return;
      }
      if (event.key === SESSION_CONFIG.LAST_ACTIVITY_KEY || event.key === SESSION_CONFIG.LEGACY_LAST_ACTIVITY_KEY || event.key === null) resume();
    }

    function pageHide() {
      flushSync(suspend);
    }

    function windowFocus(event) {
      if (event.target === window) resume();
    }

    // A persisted session without a valid activity marker must authenticate again.
    verifyElapsedTime();
    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, registerActivity, { capture: true, passive: false }));
    window.addEventListener("visibilitychange", resume, true);
    window.addEventListener("focus", windowFocus, true);
    window.addEventListener("pageshow", resume, true);
    window.addEventListener("pagehide", pageHide, true);
    document.addEventListener("freeze", pageHide, true);
    document.addEventListener("resume", resume, true);
    window.addEventListener("storage", handleStorage, true);

    return () => {
      ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, registerActivity, true));
      window.removeEventListener("visibilitychange", resume, true);
      window.removeEventListener("focus", windowFocus, true);
      window.removeEventListener("pageshow", resume, true);
      window.removeEventListener("pagehide", pageHide, true);
      document.removeEventListener("freeze", pageHide, true);
      document.removeEventListener("resume", resume, true);
      window.removeEventListener("storage", handleStorage, true);
      clearTimer();
    };
  }, [active, clearTimer, logoutNow, verifyElapsedTime, location.key, user]);

  return {
    accessBlocked: active && (locked || remainingSessionTime() === 0),
    suspended,
    showWarning: remainingSeconds !== null,
    remainingSeconds,
    logoutError,
    continueSession,
    logoutNow,
  };
}
