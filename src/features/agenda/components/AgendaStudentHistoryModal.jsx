import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AccessibleModal from "../../../components/AccessibleModal";
import { buscarHistoricoAlunoAgenda } from "../../../services/agendaService";
import { eventDateKey, formatAgendaDate, formatAgendaPeriod, formatAgendaTime, moveAgendaDate, todayKey } from "../utils/agendaDate";
import { summarizeAttendanceMonth } from "../utils/attendanceIndicators";
import { STATUS_LABELS } from "./AgendaEventCard";

const PAGE_SIZE = 20;
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const percentage = value => value === null ? "Indisponível" : `${decimal.format(value)}%`;
const dateTime = value => value ? `${formatAgendaDate(eventDateKey(value), { year: true })}, ${formatAgendaTime(value)}` : "—";

export function AgendaStudentHistoryModal({ studentId, onClose }) {
  const [date, setDate] = useState(() => todayKey());
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [eventLimit, setEventLimit] = useState(PAGE_SIZE);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState(null);
  const month = date.slice(0, 7);
  const key = `${studentId}:${month}:${retry}`;

  useEffect(() => {
    let active = true;
    buscarHistoricoAlunoAgenda(studentId, month)
      .then(data => { if (active) setResult({ key, data }); })
      .catch(error => { if (active) setResult({ key, error: error.message }); });
    return () => { active = false; };
  }, [studentId, month, key]);

  const current = result?.key === key ? result : null;
  const data = current?.data;
  const metrics = data && summarizeAttendanceMonth(data.aulas, data.eventos, month, data.agora);
  const isPending = item => ["agendado", "confirmado"].includes(item.status) && Date.parse(item.fim) <= Date.parse(data?.agora);
  const rows = data?.aulas.filter(item => {
    if (filter === "pendente") return isPending(item);
    return !filter || item.status === filter;
  }) || [];

  function navigate(amount) {
    setDate(value => moveAgendaDate(value, "mes", amount));
    setLimit(PAGE_SIZE);
    setEventLimit(PAGE_SIZE);
  }

  return <AccessibleModal isOpen onClose={onClose} title="Histórico de atendimentos" size="lg" className="agenda-form-overlay" contentClassName="agenda-form-modal">
    <div className="weekly-share">
      <nav aria-label="Mês do histórico" className="weekly-share-options">
        <button type="button" className="app-button app-button-secondary" onClick={() => navigate(-1)}>Mês anterior</button>
        <strong aria-live="polite">{formatAgendaPeriod(date, "mes")}</strong>
        <button type="button" className="app-button app-button-secondary" onClick={() => navigate(1)}>Próximo mês</button>
      </nav>
      {!current && <p role="status">Carregando histórico…</p>}
      {current?.error && <div role="alert"><p>{current.error}</p><button type="button" className="app-button app-button-secondary" onClick={() => setRetry(value => value + 1)}>Tentar novamente</button></div>}
      {metrics && <>
        <dl className="agenda-details-list">
          {[
            ["Planejados", metrics.previstas], ["Realizados", metrics.realizadas], ["Faltas", metrics.faltas],
            ["Cancelamentos", metrics.cancelamentos], ["Pendências", metrics.pendentes], ["Reagendamentos registrados", metrics.reagendamentos],
            ["Taxa de realização", percentage(metrics.taxaRealizacao)], ["Presença observada", percentage(metrics.presencaObservada)],
            ["Frequência observada", `${metrics.frequenciaObservada} no mês`],
            ["Horas planejadas", `${decimal.format(metrics.horasPlanejadas)} h`],
            ["Horas futuras previstas", `${decimal.format(metrics.horasFuturas)} h`],
            ["Duração prevista dos realizados", `${decimal.format(metrics.horasRealizadas)} h`],
            ["Ocupação da agenda", "Indisponível"],
          ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        {metrics.inconsistenciasTemporais > 0 && <p>Há classificações com horários inconsistentes neste mês. Elas ficam fora das taxas.</p>}
        {(data.aulas.some(item => item.coletivo) || data.eventos.some(item => item.coletivo)) && <p>Em atendimentos coletivos, o status se refere à ocorrência. A presença individual não é registrada.</p>}
        <label htmlFor="agenda-history-status">Status dos atendimentos</label>
        <select id="agenda-history-status" value={filter} onChange={event => { setFilter(event.target.value); setLimit(PAGE_SIZE); }}>
          <option value="">Todos</option>
          <option value="pendente">Pendentes de classificação</option>
          {Object.entries(STATUS_LABELS).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
        </select>
        {rows.length ? <ul>{rows.slice(0, limit).map(item => <li key={item.id}>
          <Link to={`/agenda?compromisso=${encodeURIComponent(item.id)}`}>{item.titulo}</Link>
          { ` · ${dateTime(item.inicio)} · ${isPending(item) ? "Pendente de classificação" : STATUS_LABELS[item.status]}` }
        </li>)}</ul> : <p>Nenhum atendimento para este mês e filtro.</p>}
        {rows.length > limit && <button type="button" className="app-button app-button-secondary" onClick={() => setLimit(value => value + PAGE_SIZE)}>Mostrar mais atendimentos</button>}
        <h3>Alterações registradas</h3>
        {data.cobertura_desde && <p>Histórico de alterações disponível desde {dateTime(data.cobertura_desde)}.</p>}
        {data.eventos.length ? <ul>{data.eventos.slice(0, eventLimit).map(item => <li key={item.id}>
          <Link to={`/agenda?compromisso=${encodeURIComponent(item.compromisso_id)}`}>
            {item.tipo === "reagendamento" ? "Reagendamento" : item.tipo === "correcao" ? "Correção de status" : STATUS_LABELS[item.status_novo] || "Alteração de status"}
          </Link>
          { ` · ${dateTime(item.ocorrido_em)}` }
          {item.tipo === "reagendamento" && <span>{` · De ${dateTime(item.inicio_anterior)} para ${dateTime(item.inicio_novo)}`}</span>}
        </li>)}</ul> : <p>Nenhuma alteração registrada no mês.</p>}
        {data.eventos.length > eventLimit && <button type="button" className="app-button app-button-secondary" onClick={() => setEventLimit(value => value + PAGE_SIZE)}>Mostrar mais alterações</button>}
      </>}
    </div>
  </AccessibleModal>;
}
