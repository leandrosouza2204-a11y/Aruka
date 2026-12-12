import { useEffect, useState } from 'react';
import { supabase } from '../../services/supabase.js';
import StudentMonitoringSchedule from './StudentMonitoringSchedule.jsx';

const asDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short' });

export default function StudentCheckinSettings() {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [students, setStudents] = useState(null);
  const [studentId, setStudentId] = useState('');
  const [schedule, setSchedule] = useState(null);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function fetchStudents() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Session required');
      let query = supabase.from('alunos').select('id,nome').eq('user_id', user.id).order('nome').limit(30);
      if (search) query = query.ilike('nome', '%' + search + '%');
      const { data, error } = await query.abortSignal(controller.signal);
      if (error) throw error;
      if (!controller.signal.aborted) setStudents(data);
    }
    fetchStudents().catch(() => { if (!controller.signal.aborted) setFeedback('searchError'); });
    return () => controller.abort();
  }, [search]);

  useEffect(() => {
    if (!studentId) return undefined;
    const controller = new AbortController();
    supabase.from('smart_checkin_schedules').select('id,start_on,every_days,enabled')
      .eq('aluno_id', studentId).abortSignal(controller.signal).maybeSingle().then(({ data, error }) => {
        if (controller.signal.aborted) return;
        if (error) setFeedback('loadError');
        else setSchedule(data ?? { start_on: asDate.format(new Date()), every_days: 7, enabled: true });
      });
    return () => controller.abort();
  }, [studentId]);

  async function save(event) {
    event.preventDefault();
    setFeedback('saving');
    const { id, start_on, every_days, enabled } = schedule;
    const payload = { start_on, every_days, enabled };
    const table = supabase.from('smart_checkin_schedules');
    try {
      const result = await (id ? table.update(payload).eq('id', id) : table.insert({ ...payload, aluno_id: studentId }))
        .select('id,start_on,every_days,enabled').single();
      if (result.error) throw result.error;
      setSchedule(result.data);
      setFeedback('saved');
    } catch {
      setFeedback('saveError');
    }
  }

  const disabled = feedback === 'saving';
  return <section className="smart-notification-checkins" aria-label="Acompanhamento por aluno">
    <h3>Acompanhamento por aluno</h3>
    <form onSubmit={event => {
      event.preventDefault();
      if (query.trim() !== search) {
        setSearch(query.trim());
        setStudents(null);
        setStudentId('');
        setSchedule(null);
        setFeedback('');
      }
    }}>
      <label>Buscar aluno <input value={query} onChange={event => setQuery(event.target.value)} maxLength={100} disabled={disabled} /></label>
      <button type="submit" className="btn btn-secondary" disabled={disabled}>Buscar</button>
    </form>
    {students?.length > 0 && <label>Aluno <select value={studentId} disabled={disabled} onChange={event => {
      setStudentId(event.target.value); setSchedule(null); setFeedback('');
    }}>
      <option value="">Selecione</option>
      {students.map(student => <option value={student.id} key={student.id}>{student.nome}</option>)}
    </select></label>}
    {students?.length === 0 && <p>Nenhum aluno encontrado.</p>}
    {studentId && <StudentMonitoringSchedule key={studentId} studentId={studentId} />}
    {studentId && schedule && <form className="smart-notifications-preferences" onSubmit={save}>
      <fieldset disabled={disabled}>
        <legend>Check-in periódico às 9h</legend>
        <label>Início <input required type="date" value={schedule.start_on} onChange={event =>
          setSchedule({ ...schedule, start_on: event.target.value })} /></label>
        <label>Repetir a cada <input required type="number" min="1" max="90" value={schedule.every_days} onChange={event =>
          setSchedule({ ...schedule, every_days: event.target.value === '' ? '' : event.target.valueAsNumber })} /> dias</label>
        <label><input type="checkbox" checked={schedule.enabled} onChange={event => setSchedule({ ...schedule, enabled: event.target.checked })} /> Ativo</label>
      </fieldset>
      <button type="submit" className="btn btn-primary" disabled={disabled}>Salvar check-in</button>
    </form>}
    {feedback === 'saved' && <p role="status">Agenda de check-in salva.</p>}
    {feedback === 'searchError' && <p role="alert">Não foi possível consultar os alunos.</p>}
    {feedback === 'loadError' && <p role="alert">Não foi possível carregar o check-in.</p>}
    {feedback === 'saveError' && <p role="alert">Não foi possível salvar o check-in. Tente novamente.</p>}
  </section>;
}
