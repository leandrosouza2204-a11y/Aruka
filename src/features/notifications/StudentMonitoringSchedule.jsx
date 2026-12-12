import { useEffect, useId, useRef, useState } from 'react';
import { Save, Trash2 } from 'lucide-react';
import { useConfirm } from '../../hooks/useConfirm.js';
import { listMonitoringSchedules, monitoringToday, saveMonitoringSchedule } from './monitoringService.js';
import './notifications.css';

const types = [
  ['workout_review', 'Próxima revisão de treino'],
  ['physical_assessment', 'Próxima avaliação física'],
];

export default function StudentMonitoringSchedule({ studentId }) {
  const [result, setResult] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    listMonitoringSchedules(studentId, request.signal).then(
      schedules => { if (!request.signal.aborted) setResult({ schedules }); },
      () => { if (!request.signal.aborted) setResult({ error: true }); },
    );
    return () => request.abort();
  }, [studentId, reload]);

  function retry() {
    setResult(null);
    setReload(value => value + 1);
  }

  return <div className="smart-monitoring-schedules">
    <p>Lembretes pontuais às 9h, no horário de São Paulo.</p>
    {result === null && <p role="status">Carregando datas…</p>}
    {result?.error && <p role="alert">Não foi possível carregar as datas.{' '}
      <button type="button" className="btn btn-secondary" onClick={retry}>Tentar novamente</button>
    </p>}
    {result?.schedules && types.map(([kind, label]) =>
      <MonitoringDate key={kind} studentId={studentId} kind={kind} label={label}
        initial={result.schedules.find(item => item.kind === kind)} onReload={retry} />)}
  </div>;
}

function MonitoringDate({ studentId, kind, label, initial, onReload }) {
  const inputId = useId();
  const inputRef = useRef(null);
  const { confirmar } = useConfirm();
  const [current, setCurrent] = useState(initial);
  const [date, setDate] = useState(initial?.scheduled_on ?? '');
  const [status, setStatus] = useState('');
  const busy = status === 'saving';
  const conflict = status === 'conflict';
  const scheduled = Boolean(current?.scheduled_on);
  const canSave = !busy && !conflict && Boolean(date) && date !== current?.scheduled_on;
  const statusId = inputId + '-status';
  const actionContext = label.toLowerCase();

  useEffect(() => {
    if (status === 'removed') inputRef.current?.focus();
  }, [status]);

  async function save(next) {
    setStatus('saving');
    try {
      const result = await saveMonitoringSchedule(studentId, kind, next, current);
      if (result.conflict) {
        setStatus('conflict');
        return;
      }
      setCurrent(result.schedule);
      setDate(result.schedule.scheduled_on ?? '');
      setStatus(next ? 'saved' : 'removed');
      window.dispatchEvent(new Event('aruka-notifications-changed'));
    } catch {
      setStatus('error');
    }
  }

  async function remove() {
    if (await confirmar({
      titulo: 'Remover data programada?',
      descricao: `${label}: o lembrete desta data será cancelado.`,
      textoConfirmar: 'Remover data',
      testIdPrefix: 'monitoring-remove',
    })) await save(null);
  }

  const feedback = {
    saving: 'Salvando…',
    saved: 'Data programada.',
    removed: 'Data removida.',
    error: 'Não foi possível salvar a data. Tente novamente.',
    conflict: 'A data foi alterada em outra sessão.',
  };
  const statusText = feedback[status] ?? (canSave ? 'Alteração pendente.' : scheduled ? 'Data programada.' : 'Sem data programada.');

  return <form className="smart-monitoring-form" data-monitoring-kind={kind} onSubmit={event => {
    event.preventDefault();
    if (canSave) void save(date);
  }}>
    <label htmlFor={inputId}>{label}</label>
    <div className="smart-monitoring-controls">
      <input ref={inputRef} id={inputId} type="date" min={monitoringToday()} max="2200-01-01" value={date}
        disabled={busy} aria-describedby={statusId}
        onChange={event => { setDate(event.target.value); if (!conflict) setStatus(''); }} />
      <div className="smart-monitoring-actions">
        <button type="submit" className="btn btn-primary smart-monitoring-action" disabled={!canSave}
          aria-label={`Salvar data: ${actionContext}`} title="Salvar data">
          <Save size={18} aria-hidden="true" />
        </button>
        {scheduled && <button type="button" className="btn btn-secondary smart-monitoring-action"
          aria-label={`Remover data: ${actionContext}`} title="Remover data"
          disabled={busy || conflict} onClick={remove}>
          <Trash2 size={18} aria-hidden="true" />
        </button>}
      </div>
    </div>
    <p id={statusId} className="smart-monitoring-status" role={conflict || status === 'error' ? 'alert' : 'status'}>{statusText}</p>
    {conflict && <button type="button" className="btn btn-secondary" onClick={onReload}>Carregar datas atuais</button>}
  </form>;
}
