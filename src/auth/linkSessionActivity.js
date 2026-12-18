export function createInitialLinkActivityTracker(href) {
  const initial = href ? new URL(href) : null;
  const permitted = ["/criar-senha", "/redefinir-senha"].includes(initial?.pathname);
  const hash = new URLSearchParams(initial?.hash.slice(1));
  let callback = permitted ? {
    pathname: initial.pathname,
    code: initial.searchParams.get("code"),
    accessToken: ["invite", "recovery"].includes(hash.get("type")) && hash.get("refresh_token")
      ? hash.get("access_token") : null,
  } : null;

  return function consumed(session, currentHref) {
    const link = callback;
    callback = null;
    if (!link || !session?.user || !currentHref) return false;
    const current = new URL(currentHref);
    if (current.pathname !== link.pathname) return false;
    // The SDK removes a PKCE code or implicit credentials after successful exchange.
    if (link.code && !current.searchParams.has("code")) return true;
    return Boolean(link.accessToken && link.accessToken === session.access_token &&
      !new URLSearchParams(current.hash.slice(1)).has("access_token"));
  };
}
