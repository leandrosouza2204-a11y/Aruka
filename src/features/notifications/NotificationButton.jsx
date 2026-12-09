import { useEffect, useState } from 'react';
import { Bell, CalendarDays, CreditCard, Users } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AccessibleModal from '../../components/AccessibleModal';
import { listNotifications, loadPreferences, savePreferences, unreadNotificationCount, updateNotification } from './inboxService.js';
import PushDeviceSettings from './PushDeviceSettings';
import StudentCheckinSettings from './StudentCheckinSettings';
import './notifications.css';

const filters = { all: 'Todas', unread: 'Não lidas', agenda: 'Agenda', financeiro: 'Financeiro', alunos: 'Alunos' };
const icons = { agenda: CalendarDays, financeiro: CreditCard, alunos: Users };
const formatDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const contextualPath = /^(?:\/agenda\?compromisso=|\/(?:financeiro|alunos)\?alunoId=)[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default function NotificationButton({ className = '' }) {
  const [open, setOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const openedByPush = params.get('notificacoes') === '1';
  const [revision, setRevision] = useState(0);
  const [count, setCount] = useState({ value: null, error: false });
  useEffect(() => {
    let request;
    const refresh = () => {
      request?.abort();
      const active = new AbortController();
      request = active;
      unreadNotificationCount(active.signal).then(
        value => { if (!active.signal.aborted) setCount({ value, error: false }); },
        () => { if (!active.signal.aborted) setCount({ value: null, error: true }); },
      );
    };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('aruka-notifications-changed', refresh);
    const interval = window.setInterval(() => { if (!document.hidden) refresh(); }, 300000);
    return () => {
      request?.abort();
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('aruka-notifications-changed', refresh);
    };
  }, [revision]);
  const label = count.error ? 'Notificações, contador indisponível' :
    count.value > 0 ? 'Notificações, ' + count.value + ' não lidas' : 'Notificações';
  return <>
    <button type="button" className={'smart-notifications-trigger ' + className} aria-label={label}
      aria-haspopup="dialog" title={label} onClick={() => { setOpen(true); setRevision(value => value + 1); }}>
      <Bell size={20} aria-hidden="true" />
      {count.value > 0 && <span className="smart-notifications-badge" aria-hidden="true">{count.value > 99 ? '99+' : count.value}</span>}
    </button>
    {(open || openedByPush) && <NotificationCenter onClose={() => {
      setOpen(false);
      if (openedByPush) {
        const next = new URLSearchParams(params);
        next.delete('notificacoes');
        setParams(next, { replace: true });
      }
    }} />}
  </>;
}

function NotificationCenter({ onClose }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [preferences, setPreferences] = useState(false);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState({ key: '', items: [], next: null, error: false });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(false);
  const key = filter + ':' + revision;
  useEffect(() => {
    if (preferences) return undefined;
    const ctrl = new AbortController();
    listNotifications(filter, null, ctrl.signal).then(
      result => { if (!ctrl.signal.aborted) setPage({ ...result, key, error: false }); },
      () => { if (!ctrl.signal.aborted) setPage({ key, items: [], next: null, error: true }); },
    );
    return () => ctrl.abort();
  }, [filter, key, preferences]);

  async function loadMore() {
    setBusy(true);
    setActionError(false);
    try {
      const result = await listNotifications(filter, page.next, new AbortController().signal);
      setPage(previous => previous.key === key ? { ...result, key, items: [...previous.items, ...result.items] } : previous);
    } catch {
      setActionError(true);
    } finally {
      setBusy(false);
    }
  }

  async function act(id, action, destination) {
    setBusy(true);
    setActionError(false);
    try {
      await updateNotification(id, action);
      setRevision(value => value + 1);
      window.dispatchEvent(new Event('aruka-notifications-changed'));
      if (destination) {
        onClose();
        navigate(destination);
      }
    } catch {
      setActionError(true);
    } finally {
      setBusy(false);
    }
  }

  return <AccessibleModal isOpen onClose={onClose} title={preferences ? 'Preferências de notificações' : 'Notificações'}
    contentClassName="smart-notifications-panel" size="lg">
    {preferences ? <NotificationPreferences onBack={() => setPreferences(false)} /> : <>
      <div className="smart-notifications-tools">
        <label>Mostrar <select value={filter} onChange={event => { setFilter(event.target.value); setActionError(false); }} disabled={busy}>
          {Object.entries(filters).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => act(null, 'read')}>Marcar todas como lidas</button>
        <button type="button" className="btn btn-secondary" onClick={() => setPreferences(true)} disabled={busy}>Preferências</button>
      </div>
      {actionError && <p role="alert">Não foi possível concluir a ação. Tente novamente.</p>}
      {page.key !== key ? <p role="status">Carregando notificações…</p> :
        page.error ? <p role="alert">Não foi possível carregar as notificações. <button type="button" onClick={() => setRevision(value => value + 1)}>Tentar novamente</button></p> :
          page.items.length === 0 ? <p>Nenhuma notificação neste filtro.</p> :
            <ul className="smart-notifications-list">{page.items.map(item => {
              const Icon = icons[item.category] ?? Bell;
              const destination = ['/financeiro', '/alunos'].includes(item.target_path) || contextualPath.test(item.target_path ?? '') ? item.target_path : null;
              return <li key={item.id}>
                <Icon size={20} aria-hidden="true" />
                <div>
                  <small>{filters[item.category]} · {item.read_at ? 'Lida' : 'Não lida'} · <time dateTime={item.created_at}>{formatDate.format(new Date(item.created_at))}</time></small>
                  <h3>{item.title}</h3><p>{item.body}</p>
                  <div className="smart-notifications-actions">
                    {destination && <button type="button" disabled={busy} onClick={() => act(item.id, 'read', destination)}>{item.category === 'agenda' ? 'Abrir atendimento' : 'Abrir ' + filters[item.category]}</button>}
                    {!item.read_at && <button type="button" disabled={busy} onClick={() => act(item.id, 'read')}>Marcar como lida</button>}
                    <button type="button" disabled={busy} onClick={() => act(item.id, 'snooze')}>Adiar por 1 hora</button>
                    <button type="button" disabled={busy} onClick={() => act(item.id, 'dismiss')}>Dispensar</button>
                  </div>
                </div>
              </li>;
            })}</ul>}
      {page.key === key && page.next && <button type="button" className="btn btn-secondary" disabled={busy} onClick={loadMore}>Carregar mais</button>}
    </>}
  </AccessibleModal>;
}

function NotificationPreferences({ onBack }) {
  const [values, setValues] = useState(null);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState('');
  useEffect(() => {
    const ctrl = new AbortController();
    loadPreferences(ctrl.signal).then(
      data => { if (!ctrl.signal.aborted) setValues(data); },
      () => { if (!ctrl.signal.aborted) setStatus('loadError'); },
    );
    return () => ctrl.abort();
  }, [revision]);
  function set(key, value) {
    setValues(previous => ({ ...previous, [key]: value }));
    setStatus('');
  }
  async function submit(event) {
    event.preventDefault();
    setStatus('saving');
    try {
      await savePreferences({ ...values, contract_lead_days: [...new Set(values.contract_lead_days.filter(Number.isInteger))] });
      setStatus('saved');
    } catch {
      setStatus('saveError');
    }
  }
  return <>
    <button type="button" className="btn btn-secondary" onClick={onBack}>Voltar às notificações</button>
    {!values && (status === 'loadError' ? <p role="alert">Não foi possível carregar as preferências. <button type="button"
      onClick={() => { setStatus(''); setRevision(value => value + 1); }}>Tentar novamente</button></p> : <p role="status">Carregando preferências…</p>)}
    {values && <form className="smart-notifications-preferences" onSubmit={submit}>
      <fieldset disabled={status === 'saving'}>
        <legend>Categorias</legend>
        {[['agenda_enabled', 'Agenda'], ['financeiro_enabled', 'Financeiro'], ['alunos_enabled', 'Alunos']].map(([key, label]) =>
          <label key={key}><input type="checkbox" checked={values[key]} onChange={event => set(key, event.target.checked)} /> {label}</label>)}
      </fieldset>
      <fieldset disabled={status === 'saving'}>
        <legend>Antecedências da Agenda em minutos</legend>
        <p>Use 0 para desativar um lembrete. O reforço deve ocorrer mais perto do atendimento que a primeira confirmação.</p>
        {[['confirmation_lead_minutes', 'Primeira confirmação', 10080], ['reinforcement_lead_minutes', 'Reforço de confirmação', 10080],
          ['upcoming_lead_minutes', 'Próximo atendimento', 1440]].map(([key, label, max]) =>
          <label key={key}>{label}<input type="number" required min="0" max={max} value={values[key]} onChange={event => set(key, event.target.value === '' ? '' : event.target.valueAsNumber)} /></label>)}
        <label><input type="checkbox" checked={values.classification_enabled} onChange={event => set('classification_enabled', event.target.checked)} /> Classificação pendente</label>
      </fieldset>
      <fieldset disabled={status === 'saving'}>
        <legend>Antecedências do contrato em dias</legend>
        <p>Use de 0 a 30 dias. Campos vazios ficam desativados.</p>
        {[0, 1, 2].map(index => <label key={index}>Aviso {index + 1}
          <input type="number" min="0" max="30" value={values.contract_lead_days[index] ?? ''} onChange={event => {
            const next = Array.from({ length: 3 }, (_, position) => values.contract_lead_days[position] ?? '');
            next[index] = event.target.value === '' ? '' : event.target.valueAsNumber;
            set('contract_lead_days', next);
          }} />
        </label>)}
        <label><input type="checkbox" checked={values.contract_expired_enabled} onChange={event =>
          set('contract_expired_enabled', event.target.checked)} /> Lembrar após o vencimento do contrato</label>
      </fieldset>
      <fieldset disabled={status === 'saving'}>
        <legend>Web Push</legend>
        <label><input type="checkbox" checked={values.push_enabled} onChange={event => set('push_enabled', event.target.checked)} /> Receber em dispositivos inscritos</label>
        <p>Horário de silêncio em São Paulo</p>
        <label>Início <input type="time" required value={values.quiet_start.slice(0, 5)} onChange={event => set('quiet_start', event.target.value)} /></label>
        <label>Fim <input type="time" required value={values.quiet_end.slice(0, 5)} onChange={event => set('quiet_end', event.target.value)} /></label>
      </fieldset>
      {status === 'saved' && <p role="status">Preferências salvas.</p>}
      {status === 'saveError' && <p role="alert">Não foi possível salvar. Confira os horários e as antecedências e tente novamente.</p>}
      <button type="submit" className="btn btn-primary" disabled={status === 'saving'}>{status === 'saving' ? 'Salvando…' : 'Salvar preferências'}</button>
    </form>}
    <PushDeviceSettings />
    <StudentCheckinSettings />
  </>;
}
