// A diagnostic belongs to one user-initiated attempt and contains only fixed
// labels and non-identifying state. It is never sent or persisted by the app.
export const PUSH_DIAGNOSTIC_RETENTION_MS = 15 * 60 * 1000;
const MAX_STEPS = 48;
const stages = new Set(['availability', 'permission', 'session', 'device-storage', 'service-worker',
  'configuration', 'browser-subscription', 'server-registration', 'interface']);
const operations = new Set(['availability', 'requestPermission', 'getUser.initial', 'binding.read-before-clear',
  'binding.delete', 'getRegistration.clear', 'getNotifications.clear', 'getSubscription.clear', 'unsubscribe.clear',
  'getRegistration', 'validateRegistration', 'decodeVapidKey', 'getSubscription', 'binding.read-for-owner',
  'compareKeyAndOwner', 'unsubscribe', 'getSubscription.after-unsubscribe', 'validateReplacement', 'subscribe',
  'serializeSubscription', 'getSession', 'getUser.registration', 'validateIdentity', 'rpc.build', 'rpc.dispatch',
  'rpc.response', 'getUser.final', 'validateFinalIdentity', 'unsubscribe.account-changed', 'binding.write', 'ui.update']);
const booleanFacts = ['secureContext', 'notificationAvailable', 'serviceWorkerAvailable', 'pushManagerAvailable',
  'cacheAvailable', 'configured', 'registrationExists', 'workerActive', 'readyAvailable', 'scopeRoot', 'scopeSameOrigin',
  'bindingExists', 'sameOwner', 'subscriptionExists', 'keyCompatible', 'replacementNeeded', 'unsubscribeResult',
  'remainingSubscription', 'payloadComplete', 'userPresent', 'sessionPresent', 'identityChanged', 'rpcDispatched',
  'rpcSucceeded', 'bindingWritten', 'uiUpdateRequested'];
const permissionValues = new Set(['default', 'granted', 'denied', 'unsupported', 'unconfigured']);
const workerStates = new Set(['installing', 'installed', 'activating', 'activated', 'redundant', 'absent']);
const errorNames = new Set(['AbortError', 'InvalidAccessError', 'InvalidCharacterError', 'InvalidStateError',
  'NetworkError', 'NotAllowedError', 'NotFoundError', 'NotSupportedError', 'QuotaExceededError', 'SecurityError',
  'TimeoutError', 'TypeError', 'Error']);
const reasons = [
  [/could not connect to push server|a network error occurred|failed to fetch|network error/i, 'network'],
  [/push service not available/i, 'push-service-unavailable'],
  [/push service error/i, 'push-service-error'],
  [/permission denied|permission.*blocked/i, 'permission-denied'],
  [/storage (?:error|corrupt)/i, 'native-storage'],
  [/different applicationServerKey|invalid applicationServerKey|missing applicationServerKey|could not retrieve the public key/i, 'application-server-key'],
  [/no service worker|service worker inactive/i, 'worker-unavailable'],
  [/registration limit has been reached/i, 'registration-limit'],
  [/could not replace subscription/i, 'subscription-replacement'],
  [/account changed|session required/i, 'session-changed-or-missing'],
  [/timed? ?out|timeout/i, 'timeout'],
];

function sanitizeError(error) {
  try {
    const name = errorNames.has(error?.name) ? error.name : 'unknown';
    const code = error?.code;
    const safeCode = Number.isInteger(code) && code >= 0 && code <= 599 ? code
      : typeof code === 'string' && /^(?:42501|28000|23505|23514|22P02|PGRST[0-9]{3})$/.test(code) ? code : undefined;
    const message = typeof error?.message === 'string' ? error.message.slice(0, 1024) : '';
    const category = reasons.find(([pattern]) => pattern.test(message))?.[1] ?? 'unclassified';
    return { name, ...(safeCode !== undefined && { code: safeCode }), category };
  } catch {
    return { name: 'unknown', category: 'unclassified' };
  }
}

function sanitizeFacts(facts = {}) {
  const safe = {};
  for (const key of booleanFacts) {
    if (typeof facts[key] === 'boolean') safe[key] = facts[key];
  }
  for (const key of ['permission', 'availability']) {
    if (permissionValues.has(facts[key])) safe[key] = facts[key];
  }
  if (workerStates.has(facts.workerState)) safe.workerState = facts.workerState;
  if (Number.isInteger(facts.httpStatus) && facts.httpStatus >= 100 && facts.httpStatus <= 599) safe.httpStatus = facts.httpStatus;
  return safe;
}

function bundleIdentifier() {
  try {
    // Only the generated, hashed asset name is retained; never the URL or query.
    return new URL(import.meta.url).pathname.match(/\/assets\/([A-Za-z0-9_-]+-[A-Za-z0-9_-]{6,}\.js)$/)?.[1] ?? 'local';
  } catch { return 'local'; }
}

function correlationId() {
  try {
    return globalThis.crypto.randomUUID?.() ?? Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2, '0')).join('');
  } catch { return 'unavailable'; }
}

export function createPushEnrollmentDiagnostic() {
  const startTime = performance.now();
  const report = {
    schema: 'aruka-push-enrollment-v1', correlationId: correlationId(),
    timestamp: new Date().toISOString(), bundle: bundleIdentifier(),
    result: 'pending', durationMs: 0, truncated: false, steps: [],
  };
  let current = null;
  const elapsed = () => Math.max(0, Math.round(performance.now() - startTime));

  function end(facts, outcome = 'ok') {
    if (!current) return;
    current.durationMs = Math.max(0, elapsed() - current.atMs);
    current.outcome = outcome === 'failed' ? 'failed' : 'ok';
    Object.assign(current.facts, sanitizeFacts(facts));
    current = null;
  }

  return {
    registrationFacts: registrationDiagnosticFacts,
    begin(stage, operation, facts) {
      if (current) end({}, 'failed');
      if (report.steps.length >= MAX_STEPS) { report.truncated = true; return; }
      current = { stage: stages.has(stage) ? stage : 'unknown', operation: operations.has(operation) ? operation : 'unknown',
        atMs: elapsed(), durationMs: 0, outcome: 'pending', facts: sanitizeFacts(facts) };
      report.steps.push(current);
    },
    end,
    fail(error) {
      const safe = sanitizeError(error);
      if (current) {
        current.error = safe;
        report.failure = { stage: current.stage, operation: current.operation, ...safe };
        end({}, 'failed');
      } else report.failure = { stage: 'unknown', operation: 'unknown', ...safe };
      report.result = 'failed';
      report.durationMs = elapsed();
    },
    finish(result) {
      report.result = ['activated', 'denied', 'default', 'unsupported', 'unconfigured', 'failed'].includes(result) ? result : 'unknown';
      report.durationMs = elapsed();
    },
    snapshot() {
      return JSON.parse(JSON.stringify({ ...report, durationMs: elapsed(),
        rpcDispatchAttempted: report.steps.some(step => step.operation === 'rpc.dispatch') }));
    },
  };
}

export function registrationDiagnosticFacts(registration) {
  const facts = { registrationExists: Boolean(registration) };
  try {
    facts.workerActive = Boolean(registration?.active);
    facts.workerState = registration?.active?.state ?? 'absent';
    facts.pushManagerAvailable = Boolean(registration?.pushManager);
    facts.readyAvailable = Boolean(navigator.serviceWorker && 'ready' in navigator.serviceWorker);
    if (registration?.scope) {
      const scope = new URL(registration.scope);
      facts.scopeRoot = scope.pathname === '/';
      facts.scopeSameOrigin = scope.origin === window.location.origin;
    }
  } catch { /* An unavailable diagnostic property must never interrupt enrollment. */ }
  return facts;
}
