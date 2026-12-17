import { useEffect, useRef, useState } from 'react';
import { activatePushDevice, listPushDevices, PushEnrollmentError, pushAvailability, revokePushDevice } from './pushDevice.js';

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

  useEffect(() => {
    let active = true;
    listPushDevices().then(data => {
      if (active) { setDevices(data); setStatus(''); }
    }, () => { if (active) setStatus('loadError'); });
    return () => { active = false; };
  }, [revision]);

  async function change(id) {
    if (changing.current) return;
    changing.current = true;
    setChangeError('');
    setBusy(true);
    try {
      if (id) await revokePushDevice(id);
      else await activatePushDevice();
      setAvailability(pushAvailability());
      setRevision(value => value + 1);
    } catch (error) {
      setAvailability(pushAvailability());
      setChangeError((error instanceof PushEnrollmentError && enrollmentErrorMessages[error.stage]) ||
        'Não foi possível atualizar a inscrição. Tente novamente.');
    } finally {
      changing.current = false;
      setBusy(false);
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
  </section>;
}
