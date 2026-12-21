export const PUSH_RECEIPT_SCHEMA = 'aruka-push-receipt-v1';
const deadlineMs = 3500;

// The IDs originate only from the authenticated device list already loaded by
// preferences. Request a local report from the active worker, without a fetch,
// subscribe, registration update, or database call.
export async function readPushReceiptDiagnostic(subscriptionIds) {
  const unavailable = reason => ({ schema: PUSH_RECEIPT_SCHEMA, timestamp: new Date().toISOString(),
    workerVersion: null, coverage: 'unverified', storageStatus: reason, records: [] });
  let channel, timer, completed = false;
  try {
    if (!subscriptionIds.length || !navigator.serviceWorker) return unavailable('unavailable');
    return await Promise.race([(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      if (completed || !registration?.active) return unavailable('worker-absent');
      return await new Promise(resolve => {
        channel = new MessageChannel();
        channel.port1.onmessage = event => resolve(event.data?.schema === PUSH_RECEIPT_SCHEMA
          ? event.data : unavailable('worker-unrecognized'));
        registration.active.postMessage({ type: 'ARUKA_PUSH_RECEIPT_REPORT', subscriptionIds }, [channel.port2]);
      });
    })(), new Promise(resolve => { timer = window.setTimeout(() => resolve(unavailable('worker-no-response')), deadlineMs); })]);
  } catch { return unavailable('unavailable'); }
  finally { completed = true; window.clearTimeout(timer); channel?.port1.close(); }
}

export function receiptReportExpiry(report) {
  const retentionMs = 2 * 60 * 60 * 1000;
  return Math.min(Date.parse(report.timestamp) + 15 * 60 * 1000,
    ...report.records.map(record => Date.parse(record.timestamp) + retentionMs));
}

export function receiptSessionKey(session) {
  if (!session?.user?.id || !session.access_token) return null;
  try {
    const payload = session.access_token.split('.')[1];
    const { session_id: id } = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/')));
    return typeof id === 'string' && id ? `${session.user.id}:${id}` : null;
  } catch { return null; }
}
