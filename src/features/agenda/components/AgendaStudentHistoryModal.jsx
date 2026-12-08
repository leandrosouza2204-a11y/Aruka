import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarClock, ChevronLeft, ChevronRight, CircleCheck, CircleMinus, History, ListChecks, PencilLine, TrendingUp } from "lucide-react";
import AccessibleModal from "../../../components/AccessibleModal";
import { buscarHistoricoAlunoAgenda } from "../../../services/agendaService";
import { eventDateKey, formatAgendaDate, formatAgendaPeriod, formatAgendaTime, moveAgendaDate, todayKey } from "../utils/agendaDate";
import { summarizeAttendanceMonth } from "../utils/attendanceIndicators";
import { STATUS_LABELS } from "../agendaPresentation";
import { AgendaStatusBadge } from "./AgendaStatusBadge";

const PAGE_SIZE = 20;
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const percentage = value => value === null ? "Indisponível" : `${decimal.format(value)}%`;
const dateTime = value => value ? `${formatAgendaDate(eventDateKey(value), { year: true })}, ${formatAgendaTime(value)}` : "—";
const appointmentLink = id => `/agenda?compromisso=${encodeURIComponent(id)}`;

function MetricCard({ Icon, title, items }) {
  return <section className="agenda-history-metric-card">
    <h3><Icon aria-hidden="true" size={18} />{title}</h3>
    <dl className="agenda-history-metrics">
      {items.map(([label, value, meter]) => <div key={label}>
        <dt>{label}</dt>
        <dd>
          <span>{value}</span>
          {meter != null && <progress aria-hidden="true" max={100} value={meter} />}
        </dd>
      </div>)}
    </dl>
  </section>;
}

function HistoryTable({ rows, isPending }) {
  return <table className="agenda-history-table" aria-label="Atendimentos do mês">
    <thead><tr>
      <th className="agenda-history-date" scope="col"><span className="agenda-history-desktop">Data</span><span className="agenda-history-mobile">Data e horário</span></th>
      <th className="agenda-history-hours agenda-history-desktop" scope="col">Horário</th>
      <th className="agenda-history-desktop" scope="col">Atendimento</th>
      <th className="agenda-history-status" scope="col">Status</th>
      <th className="agenda-history-action" scope="col">Ação</th>
    </tr></thead>
    <tbody>{rows.map(item => {
      const [year, month, day] = eventDateKey(item.inicio).split("-");
      const hours = `${formatAgendaTime(item.inicio)}–${formatAgendaTime(item.fim)}`;
      return <tr key={item.id}>
        <td>
          <time dateTime={item.inicio}>{day}/{month}/{year}</time>
          <span className="agenda-history-mobile agenda-history-row-meta">{hours}</span>
          <strong className="agenda-history-mobile agenda-history-row-title">{item.titulo}</strong>
        </td>
        <td className="agenda-history-desktop">{hours}</td>
        <td className="agenda-history-desktop"><strong>{item.titulo}</strong></td>
        <td><AgendaStatusBadge status={item.status} />{isPending(item) && <small className="agenda-history-row-meta">Pendente de classificação</small>}</td>
        <td className="agenda-history-action"><Link className="agenda-history-link" to={appointmentLink(item.id)} aria-label={`Abrir ${item.titulo}`}><span>Abrir</span><ArrowUpRight aria-hidden="true" size={14} /></Link></td>
      </tr>;
    })}</tbody>
  </table>;
}

function historyChange(item) {
  if (item.tipo === "reagendamento") return { label: "Reagendamento", Icon: CalendarClock, tone: "confirmado" };
  if (item.tipo === "correcao") return { label: "Correção de status", Icon: PencilLine, tone: "correcao" };
  if (item.status_novo === "confirmado") return { label: "Confirmação registrada", Icon: CircleCheck, tone: "confirmado" };
  if (item.status_novo === "cancelado") return { label: "Cancelamento", Icon: CircleMinus, tone: "cancelado" };
  return { label: STATUS_LABELS[item.status_novo] || "Alteração de status", Icon: History, tone: item.status_novo };
}

function HistoryTimeline({ items }) {
  return <ol className="agenda-history-timeline">{items.map(item => {
    const { label, Icon, tone } = historyChange(item);
    const rescheduled = item.tipo === "reagendamento";
    const before = rescheduled ? item.inicio_anterior && dateTime(item.inicio_anterior) : STATUS_LABELS[item.status_anterior];
    const after = rescheduled ? item.inicio_novo && dateTime(item.inicio_novo) : STATUS_LABELS[item.status_novo];
    return <li key={item.id} data-agenda-status={tone}>
      <span className="agenda-history-marker"><Icon size={16} aria-hidden="true" /></span>
      <div className="agenda-history-change">
        <div className="agenda-history-change-heading">
          <Link className="agenda-history-link" to={appointmentLink(item.compromisso_id)}>{label}<ArrowUpRight size={14} aria-hidden="true" /></Link>
          {item.ocorrido_em && <time dateTime={item.ocorrido_em}>{dateTime(item.ocorrido_em)}</time>}
        </div>
        {(before || after || item.motivo) && <dl className="agenda-history-change-values">
          {before && <div><dt>Antes</dt><dd>{before}</dd></div>}
          {after && <div><dt>Depois</dt><dd>{after}</dd></div>}
          {item.motivo && <div><dt>Motivo</dt><dd>{item.motivo}</dd></div>}
        </dl>}
      </div>
    </li>;
  })}</ol>;
}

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

  return <AccessibleModal isOpen onClose={onClose} title="Histórico de atendimentos" size="lg" className="agenda-premium-overlay" contentClassName="agenda-history-modal">
    <div className="agenda-history">
      <nav aria-label="Mês do histórico" className="agenda-history-period">
        <button type="button" aria-label="Mês anterior" disabled={!current} onClick={() => navigate(-1)}><ChevronLeft size={19} aria-hidden="true" /></button>
        <strong aria-live="polite">{formatAgendaPeriod(date, "mes")}</strong>
        <button type="button" aria-label="Próximo mês" disabled={!current} onClick={() => navigate(1)}><ChevronRight size={19} aria-hidden="true" /></button>
      </nav>
      {!current && <p className="agenda-history-state" role="status">Carregando histórico…</p>}
      {current?.error && <div className="agenda-history-state" role="alert"><p>{current.error}</p><button type="button" className="app-button app-button-secondary" onClick={() => setRetry(value => value + 1)}>Tentar novamente</button></div>}
      {metrics && <>
        <div className="agenda-history-summary">
          <MetricCard Icon={ListChecks} title="Resumo de atendimentos" items={[
            ["Planejados", metrics.previstas], ["Realizados", metrics.realizadas], ["Faltas", metrics.faltas],
            ["Cancelamentos", metrics.cancelamentos], ["Pendências", metrics.pendentes], ["Reagendamentos registrados", metrics.reagendamentos],
          ]} />
          <MetricCard Icon={TrendingUp} title="Desempenho e frequência" items={[
            ["Taxa de realização", percentage(metrics.taxaRealizacao), metrics.taxaRealizacao],
            ["Presença observada", percentage(metrics.presencaObservada), metrics.presencaObservada],
            ["Frequência observada", `${metrics.frequenciaObservada} no mês`],
            ["Horas previstas", `${decimal.format(metrics.horasPlanejadas)} h`],
            ["Horas futuras previstas", `${decimal.format(metrics.horasFuturas)} h`],
            ["Duração prevista dos realizados", `${decimal.format(metrics.horasRealizadas)} h`],
            ["Ocupação da agenda", percentage(metrics.ocupacao)],
          ]} />
        </div>
        {metrics.inconsistenciasTemporais > 0 && <p className="agenda-history-note">Há classificações com horários inconsistentes neste mês. Elas ficam fora das taxas.</p>}
        {(data.aulas.some(item => item.coletivo) || data.eventos.some(item => item.coletivo)) && <p className="agenda-history-note">Em atendimentos coletivos, o status se refere à ocorrência. A presença individual não é registrada.</p>}
        <section className="agenda-history-section">
          <div className="agenda-history-section-header">
            <h3>Atendimentos</h3>
            <div className="agenda-history-filter">
              <label htmlFor="agenda-history-status">Status dos atendimentos</label>
              <select id="agenda-history-status" value={filter} onChange={event => { setFilter(event.target.value); setLimit(PAGE_SIZE); }}>
                <option value="">Todos</option>
                <option value="pendente">Pendentes de classificação</option>
                {Object.entries(STATUS_LABELS).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
              </select>
            </div>
          </div>
          {rows.length ? <HistoryTable rows={rows.slice(0, limit)} isPending={isPending} /> : <p className="agenda-history-state">Nenhum atendimento para este mês e filtro.</p>}
          {rows.length > limit && <button type="button" className="app-button app-button-secondary agenda-history-more" onClick={() => setLimit(value => value + PAGE_SIZE)}>Mostrar mais atendimentos</button>}
        </section>
        <section className="agenda-history-section">
          <h3>Alterações registradas</h3>
          {data.cobertura_desde && <p className="agenda-history-note">Histórico de alterações disponível desde {dateTime(data.cobertura_desde)}.</p>}
          {data.eventos.length ? <HistoryTimeline items={data.eventos.slice(0, eventLimit)} /> : <p className="agenda-history-state">Nenhuma alteração registrada no mês.</p>}
          {data.eventos.length > eventLimit && <button type="button" className="app-button app-button-secondary" onClick={() => setEventLimit(value => value + PAGE_SIZE)}>Mostrar mais alterações</button>}
        </section>
      </>}
    </div>
  </AccessibleModal>;
}
