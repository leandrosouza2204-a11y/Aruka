import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, DollarSign, Users, Wallet } from "lucide-react";
import { formatarMoeda } from "../../../data/alunosUtils";
import { buscarCompromissosAgenda } from "../../../services/agendaService";
import { addDays, eventDateKey, formatAgendaDate, formatAgendaTime, localDateTimeToIso, startOfWeek, todayKey } from "../../agenda/utils/agendaDate";
import { useDashboardAgenda } from "../hooks/useDashboardAgenda";
import { contarCompromissosDoDia } from "../utils/dashboardAgenda";
import { summarizeWeek } from "../utils/dashboardWeek";
import { financialRange, summarizePayments } from "../utils/dashboardFinance";
import { acompanhamentoEstaOperacional } from "../../financeiro/utils/acompanhamento";
import { STATUS_LABELS, TYPE_LABELS } from "../../agenda/components/AgendaEventCard";
import "./dashboardAnalytics.css";

function compactCurrency(value) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function studentStatusTone(status) {
  if (status === "Ativo") return "active";
  if (["Vencido", "Parcela vencida", "Atrasado", "Parcela atrasada"].includes(status)) return "overdue";
  if (["Vencendo", "Vencendo parcela"].includes(status)) return "warning";
  return "neutral";
}

function Kpi({ label, value, detail, icon: Icon, to }) {
  return <Link to={to} className="analytics-kpi"><span className="analytics-kpi-top">{label}<Icon size={17} aria-hidden="true" /></span><strong>{value}</strong><small>{detail}</small></Link>;
}

function WeeklyAgenda() {
  const [week, setWeek] = useState(() => startOfWeek(todayKey()));
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ status: "loading", events: [] });
  useEffect(() => {
    let active = true;
    buscarCompromissosAgenda(localDateTimeToIso(week, "00:00"), localDateTimeToIso(addDays(week, 7), "00:00"))
      .then(events => { if (active) setState({ status: "ready", events }); })
      .catch(() => { if (active) setState({ status: "error", events: [] }); });
    return () => { active = false; };
  }, [week, revision]);
  const { events, days, counts, upcoming } = summarizeWeek(state.events, week);
  const max = Math.max(1, ...counts);
  function move(amount) { setState({ status: "loading", events: [] }); setWeek(current => addDays(current, amount)); }
  return <section className="analytics-panel analytics-agenda" aria-labelledby="weekly-agenda-title">
    <div className="analytics-panel-heading"><div><span className="analytics-eyebrow">PLANEJAMENTO</span><h2 id="weekly-agenda-title">Agenda profissional</h2><p>{formatAgendaDate(week)} — {formatAgendaDate(addDays(week, 6), { year: true })}</p></div><div className="analytics-week-controls"><button onClick={() => move(-7)} aria-label="Semana anterior"><ChevronLeft size={17}/></button><button onClick={() => { setState({ status: "loading", events: [] }); const current = startOfWeek(todayKey()); if (current === week) setRevision(value => value + 1); else setWeek(current); }}>Hoje</button><button onClick={() => move(7)} aria-label="Próxima semana"><ChevronRight size={17}/></button></div></div>
    {state.status === "loading" ? <p>Carregando agenda…</p> : state.status === "error" ? <p role="alert">Agenda indisponível. <button onClick={() => { setState({ status: "loading", events: [] }); setRevision(value => value + 1); }}>Tentar novamente</button></p> : <><p className="analytics-agenda-total"><strong>{events.length}</strong> {events.length === 1 ? "compromisso" : "compromissos"} na semana</p><div className="analytics-week-chart" role="img" aria-label={days.map((day, i) => `${formatAgendaDate(day)}: ${counts[i]} compromissos`).join('; ')}>{days.map((day, i) => <div key={day} className={day === todayKey() ? "is-today" : ""}><span>{counts[i]}</span><div className="analytics-bar-track"><i style={{ height: `${counts[i] / max * 100}%` }}/></div><small>{["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"][i]}</small></div>)}</div><div className="analytics-upcoming"><div className="analytics-row-heading"><strong>Próximos compromissos</strong><span className="analytics-agenda-links"><Link to={`/agenda?novo=${todayKey()}`}>+ Novo compromisso</Link><Link to="/agenda">Ver agenda →</Link></span></div>{upcoming.length ? upcoming.map(event => <Link key={event.id} to={`/agenda?compromisso=${encodeURIComponent(event.id)}`} className="analytics-event"><span>{formatAgendaDate(eventDateKey(event.inicio))} · {formatAgendaTime(event.inicio)}</span><strong>{event.titulo}<small> {TYPE_LABELS[event.tipo] || "Compromisso"} · {STATUS_LABELS[event.status] || event.status}{event.alunos?.length ? ` · ${event.alunos.map(aluno => aluno.nome).join(", ")}` : ""}</small></strong></Link>) : <p>Nenhum próximo compromisso nesta semana.</p>}</div></>}
  </section>;
}

export default function DashboardAnalytics({ dashboard, attention }) {
  const agenda = useDashboardAgenda();
  const today = todayKey();
  const [preset, setPreset] = useState("current");
  const [customStart, setCustomStart] = useState(today);
  const [customEnd, setCustomEnd] = useState(today);
  const range = financialRange(preset, today, customStart, customEnd);
  const financial = summarizePayments(dashboard.pagamentos, range);
  const maxRevenue = Math.max(1, ...(financial?.lines || []).map(item => item.total));
  const operational = dashboard.alunos.filter(acompanhamentoEstaOperacional).length;
  const activeToday = contarCompromissosDoDia(agenda.compromissos);
  const pending = dashboard.metricas.find(item => item.tipo === "pendente");
  const active = dashboard.metricas.find(item => item.tipo === "alunos");
  const unavailable = dashboard.erro ? "Indisponível" : dashboard.carregando ? "…" : null;
  const next = agenda.itens[0];
  return <>
    <header className="analytics-header"><div><span className="analytics-eyebrow">ARUKA / VISÃO GERAL</span><h1>Dashboard profissional</h1><p>Visão geral da sua operação</p></div><div className="analytics-filters"><label>Período financeiro <select value={preset} onChange={event => setPreset(event.target.value)}><option value="current">Este mês</option><option value="previous">Mês anterior</option><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="custom">Personalizado</option></select></label>{preset === "custom" && <><label>De <input type="date" value={customStart} onChange={event => setCustomStart(event.target.value)} /></label><label>Até <input type="date" value={customEnd} onChange={event => setCustomEnd(event.target.value)} /></label></>}</div></header>
    {dashboard.erro && <div className="app-error" role="alert">{dashboard.erro} <button onClick={dashboard.recarregarDashboard}>Tentar novamente</button></div>}
    <div className="analytics-kpis">
      <Kpi label="ALUNOS ATIVOS" value={unavailable || active?.valor} detail="Em acompanhamento" icon={Users} to="/alunos" />
      <Kpi label="RECEITA RECEBIDA" value={unavailable || (financial ? formatarMoeda(financial.total) : "Período inválido")} detail="Pagamentos confirmados no período" icon={Wallet} to="/financeiro" />
      <Kpi label="AGENDA HOJE" value={agenda.status === "loading" ? "…" : agenda.status === "error" ? "Indisponível" : activeToday} detail={agenda.status === "ready" ? next ? `Próximo às ${formatAgendaTime(next.inicio)} · Exceto cancelados` : "Compromissos do dia, exceto cancelados" : "Agenda profissional"} icon={CalendarDays} to="/agenda" />
      <Kpi label="TREINOS ATIVOS" value={dashboard.carregando ? "…" : dashboard.errosFontes.treinos ? "Indisponível" : dashboard.treinos.filter(t => (t.status || "Ativo") === "Ativo").length} detail="Fichas com status ativo" icon={Activity} to="/treinos" />
      <Kpi label="A RECEBER" value={unavailable || pending?.valor} detail="Em aberto nos contratos atuais, inclusive encerrados" icon={DollarSign} to="/financeiro?pagamento=pendentes" />
      <Kpi label="AVALIAÇÕES" value={dashboard.carregando ? "…" : dashboard.errosFontes.avaliacoes ? "Indisponível" : dashboard.avaliacoes.length} detail="Total de avaliações registradas" icon={ClipboardList} to="/avaliacoes" />
    </div>
    <div className="analytics-main-grid"><section className="analytics-panel analytics-finance"><div className="analytics-panel-heading"><div><span className="analytics-eyebrow">FINANCEIRO</span><h2>Evolução financeira</h2><p>Pagamentos confirmados no período selecionado</p></div><Link to="/financeiro">Ver financeiro →</Link></div>{unavailable ? <p>{unavailable}</p> : !financial ? <p role="alert">Informe um período válido.</p> : <><div className="analytics-finance-total"><strong>{formatarMoeda(financial.total)}</strong><span>recebidos de {range.start.split("-").reverse().join("/")} a {range.end.split("-").reverse().join("/")}</span></div>{financial.lines.some(item => item.total !== 0) ? <div className="analytics-finance-plot"><div className="analytics-axis" aria-hidden="true"><span>{compactCurrency(maxRevenue)}</span><span>{compactCurrency(maxRevenue / 2)}</span><span>{compactCurrency(0)}</span></div><div className="analytics-revenue-chart" style={{gridTemplateColumns: `repeat(${financial.lines.length}, minmax(0, 1fr))`}} role="img" aria-label={financial.lines.map(item => `${item.key}: ${formatarMoeda(item.total)}`).join('; ')}>{financial.lines.map(item => <div key={item.key} title={`${item.key}: ${formatarMoeda(item.total)}`}><div className="analytics-revenue-track"><i style={{height: `${item.total / maxRevenue * 100}%`}} /></div><small>{item.key.length === 10 ? `${item.key.slice(8,10)}/${item.key.slice(5,7)}` : `${item.key.slice(5)}/${item.key.slice(0,4)}`}</small></div>)}</div></div> : <p>Nenhum pagamento confirmado no período.</p>}</>}</section><WeeklyAgenda /></div>
    <div className="analytics-operations"><section className="analytics-panel analytics-status"><div className="analytics-panel-heading"><div><span className="analytics-eyebrow">CARTEIRA</span><h2>Status dos alunos</h2><p>Posição atual do acompanhamento</p></div><Link to="/alunos">Ver alunos →</Link></div>{unavailable ? <p>{unavailable}</p> : <div className="analytics-status-list">{[["Em acompanhamento", operational], ["Encerrados", dashboard.alunos.length - operational]].map(([label, count]) => <div key={label}><span>{label}</span><div><i style={{width: `${dashboard.alunos.length ? count / dashboard.alunos.length * 100 : 0}%`}} /></div><strong>{count}</strong></div>)}</div>}</section>{attention}</div>
    <section className="analytics-panel analytics-students"><div className="analytics-panel-heading"><div><span className="analytics-eyebrow">ACOMPANHAMENTO</span><h2>Alunos</h2><p>Visão atual dos cadastros</p></div><Link to="/alunos">Ver todos →</Link></div>{unavailable ? <p>{unavailable}</p> : dashboard.alunos.length ? <div className="analytics-student-list"><div className="analytics-student-head" aria-hidden="true"><span>Aluno</span><span>Status</span><span>Treino / revisão</span><span>Ação</span></div>{dashboard.alunos.slice(0, 7).map(aluno => {
      const workout = dashboard.treinos.find(item => item.alunoId === aluno.id && (item.status || "Ativo") === "Ativo");
      const revisionPending = workout?.dataRevisao && workout.dataRevisao <= today;
      return <Link key={aluno.id} to={`/alunos?alunoId=${encodeURIComponent(aluno.id)}`}><strong>{aluno.nome}</strong><span className={`analytics-student-status is-${studentStatusTone(aluno.status)}`}><span className="sr-only">Status do contrato: </span>{aluno.status || "Sem status"}{!acompanhamentoEstaOperacional(aluno) && <small className="analytics-student-closed">Acompanhamento encerrado</small>}</span><span className="analytics-student-workout"><span className="sr-only">Treino: </span>{dashboard.errosFontes.treinos ? "Treino indisponível" : workout ? workout.rotina || "Treino ativo" : "Sem treino ativo"}{workout?.dataRevisao && <span className={revisionPending ? "analytics-revision-pending" : undefined}> · Revisão {workout.dataRevisao.split("-").reverse().join("/")}</span>}</span><span>Ver aluno →</span></Link>;
    })}</div> : <p>Nenhum aluno cadastrado.</p>}</section>
  </>;
}
