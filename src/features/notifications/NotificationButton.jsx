import { useEffect, useState } from 'react';
import { ArrowRight, Bell, CalendarDays, Check, CheckCheck, Clock, CreditCard, Settings, Users, X } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AccessibleModal from '../../components/AccessibleModal';
import { listNotifications, loadPreferences, savePreferences, unreadNotificationCount, updateNotification } from './inboxService.js';
import { agendaLeadFields, agendaLeadUnits, formatAgendaLeads, parseAgendaLeads } from './agendaLeadEditor.js';
import PushDeviceSettings from './PushDeviceSettings';
import StudentCheckinSettings from './StudentCheckinSettings';
import { AgendaTimePicker } from '../agenda/components/AgendaTimePicker.jsx';
import './notifications.css';

const filters = { all: 'Todas', unread: 'Não lidas', agenda: 'Agenda', financeiro: 'Financeiro', alunos: 'Alunos' };
const icons = { agenda: CalendarDays, financeiro: CreditCard, alunos: Users };
const contextualLabels = { agenda: 'Ver atendimento', financeiro: 'Ver contrato', alunos: 'Ver aluno' };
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
    {(open || openedByPush) && <NotificationCenter unread={count.value} onClose={() => {
      setOpen(false);
      if (openedByPush) {
        const next = new URLSearchParams(params);
        next.delete('notificacoes');
        setParams(next, { replace: true });
      }
    }} />}
  </>;
}

function NotificationCenter({ onClose, unread }) {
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

  function changeFilter(next) {
    setFilter(next);
    setActionError(false);
  }

  const title = <span className="smart-notifications-title">
    {preferences ? <Settings size={19} aria-hidden="true" /> : <Bell size={19} aria-hidden="true" />}
    {preferences ? 'Preferências de notificações' : 'Notificações'}
    {!preferences && unread > 0 && <small>{unread} não lidas</small>}
  </span>;

  return <AccessibleModal isOpen onClose={onClose} title={title} className="smart-notifications-overlay"
    contentClassName="smart-notifications-panel" size="lg">
    {preferences ? <NotificationPreferences onBack={() => setPreferences(false)} /> : <>
      <div className="smart-notifications-tools">
        <div className="smart-notifications-filters" role="group" aria-label="Filtros">
          {['all', 'unread'].map(value => <button key={value} type="button" aria-pressed={filter === value}
            disabled={busy} onClick={() => changeFilter(value)}>{filters[value]}</button>)}
          <select aria-label="Categoria" value={filter === 'all' || filter === 'unread' ? '' : filter}
            onChange={event => changeFilter(event.target.value || 'all')} disabled={busy}>
            <option value="">Categoria</option>
            {Object.keys(icons).map(value => <option key={value} value={value}>{filters[value]}</option>)}
          </select>
        </div>
        <div className="smart-notifications-toolbar-actions">
          <button type="button" className="smart-notifications-icon-action" title="Marcar todas como lidas"
            aria-label="Marcar todas como lidas" disabled={busy || unread === 0} onClick={() => act(null, 'read')}>
            <CheckCheck size={18} aria-hidden="true" /><span>Marcar todas como lidas</span>
          </button>
          <button type="button" className="smart-notifications-icon-action" title="Preferências"
            aria-label="Preferências" onClick={() => setPreferences(true)} disabled={busy}>
            <Settings size={18} aria-hidden="true" /><span>Preferências</span>
          </button>
        </div>
      </div>
      {actionError && <p role="alert">Não foi possível concluir a ação. Tente novamente.</p>}
      {page.key !== key ? <p role="status">Carregando notificações…</p> :
        page.error ? <div className="smart-notifications-state" role="alert"><p>Não foi possível carregar as notificações.</p><button type="button" onClick={() => setRevision(value => value + 1)}>Tentar novamente</button></div> :
          page.items.length === 0 ? <div className="smart-notifications-state"><Bell size={26} aria-hidden="true" /><p>Nenhuma notificação neste filtro.</p></div> :
            <ul className="smart-notifications-list">{page.items.map(item => {
              const Icon = icons[item.category] ?? Bell;
              const allowedPath = ['/financeiro', '/alunos'].includes(item.target_path) || contextualPath.test(item.target_path ?? '');
              const destination = allowedPath && !item.resolved_at ? item.target_path : null;
              const unread = !item.read_at && !item.resolved_at;
              const tone = item.category === 'financeiro' && /expired|overdue|closure/.test(item.event_type) ? 'alerta' :
                item.category === 'financeiro' && /payment_received|renewed/.test(item.event_type) ? 'sucesso' : item.category;
              return <li key={item.id} data-tone={tone} data-unread={unread}>
                <span className="smart-notifications-category-icon"><Icon size={18} aria-hidden="true" /></span>
                <div>
                  <div className="smart-notifications-card-meta">
                    <span className="smart-notifications-category">{filters[item.category] ?? 'Sistema'}</span>
                    <time dateTime={item.created_at}>{formatDate.format(new Date(item.created_at))}</time>
                    {unread && <strong className="smart-notifications-unread">Não lida</strong>}
                    {item.resolved_at && <strong>Situação atualizada</strong>}
                  </div>
                  <h3>{item.title}</h3><p>{item.body}</p>
                  <div className="smart-notifications-actions">
                    {destination && <button type="button" className="smart-notifications-context" disabled={busy}
                      onClick={() => act(item.id, 'read', destination)}>{contextualLabels[item.category]} <ArrowRight size={16} aria-hidden="true" /></button>}
                    <div role="group" aria-label="Ações da notificação">
                      {unread && <NotificationAction icon={Check} label="Marcar como lida" disabled={busy} onClick={() => act(item.id, 'read')} />}
                      {!item.resolved_at && <NotificationAction icon={Clock} label="Adiar por 1 hora" disabled={busy} onClick={() => act(item.id, 'snooze')} />}
                      <NotificationAction icon={X} label="Dispensar" disabled={busy} onClick={() => act(item.id, 'dismiss')} />
                    </div>
                  </div>
                </div>
              </li>;
            })}</ul>}
      {page.key === key && page.next && <button type="button" className="btn btn-secondary" disabled={busy} onClick={loadMore}>Carregar mais</button>}
    </>}
  </AccessibleModal>;
}

function NotificationAction({ icon: Icon, label, ...props }) {
  return <button type="button" className="smart-notifications-icon-action" aria-label={label} title={label} {...props}>
    <Icon size={17} aria-hidden="true" />
  </button>;
}

function NotificationPreferences({ onBack }) {
  const [values, setValues] = useState(null);
  const [leads, setLeads] = useState(null);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState('');
  useEffect(() => {
    const ctrl = new AbortController();
    loadPreferences(ctrl.signal).then(
      data => {
        if (ctrl.signal.aborted) return;
        setValues(data);
        setLeads(formatAgendaLeads(data));
      },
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
    const leadMinutes = parseAgendaLeads(leads);
    if (!leadMinutes) {
      setStatus('invalidLeads');
      return;
    }
    setStatus('saving');
    try {
      await savePreferences({ ...values, ...leadMinutes, contract_lead_days: [...new Set(values.contract_lead_days.filter(Number.isInteger))] });
      setStatus('saved');
    } catch {
      setStatus('saveError');
    }
  }
  function changeLead(key, patch) {
    setLeads(previous => ({ ...previous, [key]: { ...previous[key], ...patch } }));
    setStatus('');
  }
  return <>
    <button type="button" className="btn btn-secondary" onClick={onBack}>Voltar às notificações</button>
    {!values && (status === 'loadError' ? <p role="alert">Não foi possível carregar as preferências. <button type="button"
      onClick={() => { setStatus(''); setRevision(value => value + 1); }}>Tentar novamente</button></p> : <p role="status">Carregando preferências…</p>)}
    {values && <form className="smart-notifications-preferences" onSubmit={submit}>
      <fieldset disabled={status === 'saving'}>
        <legend>Agenda</legend>
        <label><input type="checkbox" checked={values.agenda_enabled} onChange={event => set('agenda_enabled', event.target.checked)} /> Notificações da Agenda</label>
        <p>Use 0 para desativar. Quando ambos estão ativos, o reforço deve ocorrer mais perto do atendimento.</p>
        <div className="smart-agenda-leads">
          {agendaLeadFields.map(([key, label, max]) => <div className="smart-agenda-lead" key={key} data-agenda-lead={key}>
            <label>{label}
              <input type="number" inputMode="decimal" required min="0" step="any"
                max={max / agendaLeadUnits.find(([unit]) => unit === leads[key].unit)[2]} value={leads[key].amount}
                onChange={event => changeLead(key, { amount: event.target.value })} />
            </label>
            <select aria-label={'Unidade de ' + label.toLowerCase()} value={leads[key].unit}
              onChange={event => changeLead(key, { unit: event.target.value })}>
              {agendaLeadUnits.map(([unit, name]) => <option key={unit} value={unit}>{name}</option>)}
            </select>
          </div>)}
        </div>
        {status === 'invalidLeads' && <p role="alert">Confira os limites, os minutos inteiros e a ordem das antecedências.</p>}
        <label><input type="checkbox" checked={values.classification_enabled} onChange={event => set('classification_enabled', event.target.checked)} /> Classificação pendente</label>
      </fieldset>
      <fieldset disabled={status === 'saving'}>
        <legend>Financeiro</legend>
        <label><input type="checkbox" checked={values.financeiro_enabled} onChange={event => set('financeiro_enabled', event.target.checked)} /> Notificações financeiras</label>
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
        <label><input type="checkbox" checked={values.installment_overdue_enabled} onChange={event =>
          set('installment_overdue_enabled', event.target.checked)} /> Lembrar parcelas vencidas</label>
      </fieldset>
      <fieldset disabled={status === 'saving'}>
        <legend>Acompanhamento</legend>
        <label><input type="checkbox" checked={values.alunos_enabled} onChange={event => set('alunos_enabled', event.target.checked)} /> Notificações de acompanhamento</label>
      </fieldset>
      <fieldset disabled={status === 'saving'}>
        <legend>Canais</legend>
        <p>Os avisos das categorias habilitadas ficam na Central.</p>
        <label><input type="checkbox" checked={values.push_enabled} onChange={event => set('push_enabled', event.target.checked)} /> Receber também por Web Push nos dispositivos inscritos</label>
      </fieldset>
      <fieldset disabled={status === 'saving'}>
        <legend>Horário de silêncio</legend>
        <p>Horário de São Paulo. Aplicado ao Web Push.</p>
        <div className="smart-quiet-times">
          <AgendaTimePicker label="Início" required value={values.quiet_start} onChange={value => set('quiet_start', value)} />
          <AgendaTimePicker label="Fim" required value={values.quiet_end} onChange={value => set('quiet_end', value)} />
        </div>
      </fieldset>
      {status === 'saved' && <p role="status">Preferências salvas.</p>}
      {status === 'saveError' && <p role="alert">Não foi possível salvar. Confira os horários e as antecedências e tente novamente.</p>}
      <button type="submit" className="btn btn-primary" disabled={status === 'saving'}>{status === 'saving' ? 'Salvando…' : 'Salvar preferências'}</button>
    </form>}
    <StudentCheckinSettings />
    <PushDeviceSettings />
  </>;
}
