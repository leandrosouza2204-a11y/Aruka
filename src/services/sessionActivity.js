import { SESSION_CONFIG } from "../config/sessionConfig.js";

export function remainingSessionTime(now = Date.now(), storage = localStorage) {
  const value = storage.getItem(SESSION_CONFIG.LAST_ACTIVITY_KEY) ??
    storage.getItem(SESSION_CONFIG.LEGACY_LAST_ACTIVITY_KEY);
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp) || timestamp <= 0 || timestamp > now) return 0;
  return Math.max(0, SESSION_CONFIG.INACTIVITY_LIMIT - (now - timestamp));
}

export function writeLastActivity(timestamp = Date.now()) {
  localStorage.setItem(SESSION_CONFIG.LAST_ACTIVITY_KEY, String(timestamp));
  localStorage.removeItem(SESSION_CONFIG.LEGACY_LAST_ACTIVITY_KEY);
}

export function markSessionLoggedOut() {
  localStorage.removeItem(SESSION_CONFIG.LAST_ACTIVITY_KEY);
  localStorage.removeItem(SESSION_CONFIG.LEGACY_LAST_ACTIVITY_KEY);
  localStorage.setItem(SESSION_CONFIG.LOGGED_OUT_AT_KEY, String(Date.now()));
}
