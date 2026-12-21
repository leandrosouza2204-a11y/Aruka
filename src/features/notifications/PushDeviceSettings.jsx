import { useEffect, useRef, useState } from 'react';
import { activatePushDevice, listPushDevices, PushEnrollmentError, pushAvailability, revokePushDevice } from './pushDevice.js';
import { createPushEnrollmentDiagnostic, PUSH_DIAGNOSTIC_RETENTION_MS } from './pushEnrollmentDiagnostic.js';
import { readPushReceiptDiagnostic, receiptReportExpiry, receiptSessionKey } from './pushReceiptDiagnostic.js';
import { supabase } from '../../services/supabase.js';

const availabilityLabels = {
  unsupported: 'Web Push indisponível neste navegador.',
  unconfigured: 'Web Push ainda não está configurado neste ambiente.',
};

const permissionLabels = {
  denied: 'Bloqueada. Altere a permissão nas configurações do navegador.',
  default: 'Ainda não solicitada.',
  granted: 'Concedida.',
};

const enrollmentErrorMessages = {
  permission: 'Não foi possível consultar ou solicitar a permissão de notificações.',
  session: 'Não foi possível confirmar a sessão para inscrever este dispositivo.',
  'device-storage': 'Não foi possível atualizar os dados de inscrição neste dispositivo.',
  'service-worker': 'O serviço de notificações do aplicativo está indisponível neste dispositivo.',
  configuration: 'Não foi possível verificar a configuração de Web Push.',
  'browser-subscription': 'Não foi possível criar ou recuperar a inscrição no navegador.',
  'server-registration': 'O servidor não conseguiu registrar a inscrição deste dispositivo.',
};

export default function PushDeviceSettings() {
  const [availability, setAvailability] = useState(pushAvailability);
  const [devices, setDevices] = useState(null);
  const [status, setStatus] = useState('');
  const [changeError, setChangeError] = useState('');
  const [busy, setBusy] = useState(false);
  const changing = useRef(false);
  const [revision, setRevision] = useState(0);
  const [diagnostic, setDiagnostic] = useState(null);
  const [copyStatus, setCopyStatus] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [receiptStatus, setReceiptStatus] = useState('');
  const [authReady, setAuthReady] = useState(false);
  const authScope = useRef(undefined);
  const authToken = useRef(null);
  const receiptScopes = useRef([]);
  const receiptVersion = useRef(0);
  const attemptVersion = useRef(0);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    attemptVersion.current++;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextScope = receiptSessionKey(session);
      if (authScope.current !== nextScope) {
        attemptVersion.current++;
        receiptVersion.current++;
        receiptScopes.current = [];
        setDiagnostic(null);
        setCopyStatus('');
        setReceipt(null);
        setReceiptStatus('');
        setDevices(null);
        setRevision(value => value + 1);
      }
      authScope.current = nextScope;
      authToken.current = session?.access_token ?? null;
      setAuthReady(true);
    });
    return () => {
      mounted.current = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!diagnostic) return;
    const remaining = Math.max(0, PUSH_DIAGNOSTIC_RETENTION_MS - (Date.now() - Date.parse(diagnostic.timestamp)));
    const timer = setTimeout(() => { setDiagnostic(null); setCopyStatus(''); }, remaining);
    return () => clearTimeout(timer);
  }, [diagnostic]);

  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => { setReceipt(null); setReceiptStatus(''); }, Math.max(0, receiptReportExpiry(receipt) - Date.now()));
    return () => clearTimeout(timer);
  }, [receipt]);

  useEffect(() => {
    if (!authReady) return;
    let active = true;
    const scope = authScope.current;
    listPushDevices(authToken.current).then(data => {
      if (active && authScope.current === scope) {
        receiptScopes.current = scope ? data.filter(device => device.current_session).map(device => device.id) : [];
        setDevices(data); setStatus('');
      }
    }, () => { if (active) { receiptScopes.current = []; setStatus('loadError'); } });
    return () => { active = false; };
  }, [revision, authReady]);

  async function change(id) {
    if (changing.current) return;
    changing.current = true;
    const version = ++attemptVersion.current;
    const trace = id ? null : createPushEnrollmentDiagnostic();
    setDiagnostic(null);
    setCopyStatus('');
    receiptVersion.current++;
    setReceipt(null);
    setReceiptStatus('');
    setChangeError('');
    setBusy(true);
    try {
      if (id) await revokePushDevice(id);
      else await activatePushDevice(trace);
      trace?.begin('interface', 'ui.update');
      setAvailability(pushAvailability());
      setRevision(value => value + 1);
      trace?.end({ uiUpdateRequested: true });
    } catch (error) {
      if (trace && trace.snapshot().result !== 'failed') trace.fail(error);
      trace?.begin('interface', 'ui.update');
      setAvailability(pushAvailability());
      setChangeError((error instanceof PushEnrollmentError && enrollmentErrorMessages[error.stage]) ||
        'Não foi possível atualizar a inscrição. Tente novamente.');
      trace?.end({ uiUpdateRequested: true });
    } finally {
      changing.current = false;
      setBusy(false);
      if (trace && mounted.current && version === attemptVersion.current) {
        const report = trace.snapshot();
        if (Date.now() - Date.parse(report.timestamp) < PUSH_DIAGNOSTIC_RETENTION_MS) setDiagnostic(report);
      }
    }
  }

  async function copyDiagnostic() {
    if (Date.now() - Date.parse(diagnostic.timestamp) >= PUSH_DIAGNOSTIC_RETENTION_MS) {
      setDiagnostic(null);
      setCopyStatus('');
      return;
    }
    const version = attemptVersion.current;
    try {
      await navigator.clipboard.writeText(JSON.stringify(diagnostic, null, 2));
      if (mounted.current && version === attemptVersion.current) setCopyStatus('Diagnóstico copiado.');
    } catch {
      if (mounted.current && version === attemptVersion.current) setCopyStatus('Abra os detalhes e copie o texto.');
    }
  }

  async function loadReceipt() {
    const version = ++receiptVersion.current;
    const scopes = receiptScopes.current;
    if (!scopes.length) return;
    setReceipt(null);
    setReceiptStatus('Consultando diagnóstico local…');
    const report = await readPushReceiptDiagnostic(scopes);
    if (mounted.current && receiptVersion.current === version) {
      setReceipt(report);
      setReceiptStatus(report.storageStatus === 'available' ? '' : 'Diagnóstico de recebimento indisponível neste momento.');
    }
  }

  async function copyReceipt() {
    if (!receiptScopes.current.length || Date.now() >= receiptReportExpiry(receipt)) {
      setReceipt(null); setReceiptStatus(''); return;
    }
    const version = receiptVersion.current;
    try {
      await navigator.clipboard.writeText(JSON.stringify(receipt, null, 2));
      if (mounted.current && receiptVersion.current === version) setReceiptStatus('Diagnóstico de recebimento copiado.');
    } catch {
      if (mounted.current && receiptVersion.current === version) setReceiptStatus('Abra os detalhes e copie o texto.');
    }
  }

  return <section className="smart-notification-devices" aria-labelledby="smart-push-device-title">
    <h3 id="smart-push-device-title">Dispositivos</h3>
    {availabilityLabels[availability] && <p>{availabilityLabels[availability]}</p>}
    <p><strong>Permissão do navegador</strong> {permissionLabels[window.Notification?.permission] ?? 'Indisponível neste navegador.'}</p>
    {['default', 'granted'].includes(availability) && <button type="button" className="btn btn-secondary"
      disabled={busy} onClick={() => change()}>
      {devices?.some(device => device.current_session) ? 'Verificar inscrição deste dispositivo' : 'Ativar neste dispositivo'}
    </button>}
    {status === 'loadError' ? <p role="alert">Não foi possível consultar os dispositivos. <button type="button"
      onClick={() => setRevision(value => value + 1)}>Tentar novamente</button></p> :
      devices === null ? <p role="status">Carregando dispositivos…</p> :
        devices.length ? <ul>{devices.map(device => <li key={device.id}>
          {device.current_session ? 'Inscrição desta sessão' : 'Outro dispositivo'} · {new Date(device.created_at).toLocaleDateString('pt-BR')}
          {' '}<button type="button" disabled={busy} onClick={() => change(device.id)}>Revogar</button>
        </li>)}</ul> : <p>Nenhum dispositivo inscrito.</p>}
    {changeError && <p role="alert">{changeError}</p>}
    {diagnostic && <div className="smart-push-diagnostic">
      <p><strong>Diagnóstico da inscrição</strong> · {diagnostic.failure?.operation ?? diagnostic.result}</p>
      <button type="button" className="btn btn-secondary" onClick={copyDiagnostic}>Copiar diagnóstico</button>
      <details>
        <summary>Ver detalhes</summary>
        <textarea aria-label="Diagnóstico da inscrição" readOnly rows={6} value={JSON.stringify(diagnostic, null, 2)} />
      </details>
      {copyStatus && <p role="status">{copyStatus}</p>}
    </div>}
    {devices?.some(device => device.current_session) && <div className="smart-push-receipt-diagnostic">
      <button type="button" className="btn btn-secondary" disabled={busy || status === 'loadError'} onClick={loadReceipt}>
        Consultar diagnóstico de recebimento
      </button>
      {receipt && <>
        <p><strong>Diagnóstico de recebimento</strong> · {receipt.records.length} registro(s) local(is)</p>
        <button type="button" className="btn btn-secondary" onClick={copyReceipt}>Copiar diagnóstico de recebimento</button>
        <details>
          <summary>Ver detalhes do recebimento</summary>
          <textarea aria-label="Diagnóstico de recebimento" readOnly rows={6} value={JSON.stringify(receipt, null, 2)} />
        </details>
      </>}
      {receiptStatus && <p role="status">{receiptStatus}</p>}
    </div>}
  </section>;
}
