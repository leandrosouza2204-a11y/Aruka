import { useEffect, useId, useState } from 'react';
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
  const [current, setCurrent] = useState(initial);
  const [date, setDate] = useState(initial?.scheduled_on ?? '');
  const [status, setStatus] = useState('');
  const busy = status === 'saving';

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

  return <form className="smart-monitoring-form" data-monitoring-kind={kind} onSubmit={event => {
    event.preventDefault();
    if (!busy && status !== 'conflict' && date && date !== current?.scheduled_on) void save(date);
  }}>
    <label htmlFor={inputId}>{label}</label>
    <div className="smart-monitoring-controls">
      <input id={inputId} type="date" min={monitoringToday()} max="2200-01-01" value={date} disabled={busy}
        onChange={event => { setDate(event.target.value); if (status !== 'conflict') setStatus(''); }} />
      <button type="submit" className="btn btn-primary" disabled={busy || status === 'conflict' || !date || date === current?.scheduled_on}>
        Salvar data
      </button>
      {current?.scheduled_on && <button type="button" className="btn btn-secondary"
        disabled={busy || status === 'conflict'} onClick={() => save(null)}>Remover data</button>}
    </div>
    {busy && <p role="status">Salvando…</p>}
    {status === 'saved' && <p role="status">Data programada.</p>}
    {status === 'removed' && <p role="status">Data removida.</p>}
    {status === 'error' && <p role="alert">Não foi possível salvar a data. Tente novamente.</p>}
    {status === 'conflict' && <p role="alert">A data foi alterada em outra sessão.{' '}
      <button type="button" className="btn btn-secondary" onClick={onReload}>Carregar datas atuais</button>
    </p>}
  </form>;
}
