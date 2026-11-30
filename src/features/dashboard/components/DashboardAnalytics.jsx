import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, DollarSign, Users, Wallet } from "lucide-react";
import { formatarMoeda } from "../../../data/alunosUtils";
import { buscarCompromissosAgenda } from "../../../services/agendaService";
import { addDays, eventDateKey, formatAgendaDate, formatAgendaTime, localDateTimeToIso, startOfWeek, todayKey } from "../../agenda/utils/agendaDate";
import { useDashboardAgenda } from "../hooks/useDashboardAgenda";
import "./dashboardAnalytics.css";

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
  const events = state.events.filter(event => event.status !== "cancelado");
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const counts = days.map(day => events.filter(event => eventDateKey(event.inicio) === day).length);
  const max = Math.max(1, ...counts);
  const upcoming = events.filter(event => event.status === "agendado" && new Date(event.fim) >= new Date()).slice(0, 3);
  function move(amount) { setState({ status: "loading", events: [] }); setWeek(current => addDays(current, amount)); }
  return <section className="analytics-panel analytics-agenda" aria-labelledby="weekly-agenda-title">
    <div className="analytics-panel-heading"><div><span className="analytics-eyebrow">PLANEJAMENTO</span><h2 id="weekly-agenda-title">Agenda profissional</h2><p>{formatAgendaDate(week)} — {formatAgendaDate(addDays(week, 6), { year: true })}</p></div><div className="analytics-week-controls"><button onClick={() => move(-7)} aria-label="Semana anterior"><ChevronLeft size={17}/></button><button onClick={() => { setState({ status: "loading", events: [] }); const current = startOfWeek(todayKey()); if (current === week) setRevision(value => value + 1); else setWeek(current); }}>Hoje</button><button onClick={() => move(7)} aria-label="Próxima semana"><ChevronRight size={17}/></button></div></div>
    {state.status === "loading" ? <p>Carregando agenda…</p> : state.status === "error" ? <p role="alert">Agenda indisponível. <button onClick={() => { setState({ status: "loading", events: [] }); setRevision(value => value + 1); }}>Tentar novamente</button></p> : <><p className="analytics-agenda-total"><strong>{events.length}</strong> compromissos na semana</p><div className="analytics-week-chart" role="img" aria-label={days.map((day, i) => `${formatAgendaDate(day)}: ${counts[i]} compromissos`).join('; ')}>{days.map((day, i) => <div key={day} className={day === todayKey() ? "is-today" : ""}><span>{counts[i]}</span><div className="analytics-bar-track"><i style={{ height: `${counts[i] / max * 100}%` }}/></div><small>{["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"][i]}</small></div>)}</div><div className="analytics-upcoming"><div className="analytics-row-heading"><strong>Próximos compromissos</strong><Link to="/agenda">Ver agenda →</Link></div>{upcoming.length ? upcoming.map(event => <Link key={event.id} to={`/agenda?compromisso=${encodeURIComponent(event.id)}`} className="analytics-event"><span>{formatAgendaDate(eventDateKey(event.inicio))} · {formatAgendaTime(event.inicio)}</span><strong>{event.titulo}</strong></Link>) : <p>Nenhum próximo compromisso nesta semana.</p>}</div></>}
  </section>;
}

export default function DashboardAnalytics({ dashboard }) {
  const agenda = useDashboardAgenda();
  const [month, setMonth] = useState("");
  const selected = dashboard.receitaMensal.find(item => item.chave === month) || dashboard.receitaMensal.at(-1);
  const activeToday = agenda.compromissos.filter(item => item.status !== "cancelado");
  const pending = dashboard.metricas.find(item => item.tipo === "pendente");
  const active = dashboard.metricas.find(item => item.tipo === "alunos");
  const unavailable = dashboard.erro ? "Indisponível" : dashboard.carregando ? "…" : null;
  const next = agenda.itens[0];
  return <>
    <header className="analytics-header"><div><span className="analytics-eyebrow">ARUKA / VISÃO GERAL</span><h1>Dashboard profissional</h1><p>Visão geral da sua operação</p></div><label>Receita por mês <select value={selected?.chave || ""} onChange={event => setMonth(event.target.value)}>{dashboard.receitaMensal.map(item => <option value={item.chave} key={item.chave}>{item.rotulo}</option>)}</select></label></header>
    {dashboard.erro && <div className="app-error" role="alert">{dashboard.erro} <button onClick={dashboard.recarregarDashboard}>Tentar novamente</button></div>}
    <div className="analytics-kpis">
      <Kpi label="ALUNOS ATIVOS" value={unavailable || active?.valor} detail="Em acompanhamento" icon={Users} to="/alunos" />
      <Kpi label="RECEITA RECEBIDA" value={unavailable || formatarMoeda(selected?.total)} detail={`Pagamentos confirmados · ${selected?.rotulo || "mês"}`} icon={Wallet} to="/financeiro" />
      <Kpi label="AGENDA HOJE" value={agenda.status === "loading" ? "…" : agenda.status === "error" ? "Indisponível" : activeToday.length} detail={agenda.status === "ready" ? next ? `Próximo às ${formatAgendaTime(next.inicio)}` : "Nenhum próximo compromisso" : "Agenda profissional"} icon={CalendarDays} to="/agenda" />
      <Kpi label="TREINOS ATIVOS" value={dashboard.carregando ? "…" : dashboard.avisoSinais ? "Indisponível" : dashboard.treinos.filter(t => (t.status || "Ativo") === "Ativo").length} detail="Fichas com status ativo" icon={Activity} to="/treinos" />
      <Kpi label="A RECEBER" value={unavailable || pending?.valor} detail="Em aberto nos contratos atuais" icon={DollarSign} to="/financeiro?pagamento=pendentes" />
      <Kpi label="AVALIAÇÕES" value={dashboard.carregando ? "…" : dashboard.avisoSinais ? "Indisponível" : dashboard.avaliacoes.length} detail="Avaliações registradas" icon={ClipboardList} to="/avaliacoes" />
    </div>
    <div className="analytics-main-grid"><section className="analytics-panel analytics-finance"><div className="analytics-panel-heading"><div><span className="analytics-eyebrow">FINANCEIRO</span><h2>Evolução financeira</h2><p>Pagamentos confirmados nos últimos seis meses</p></div><Link to="/financeiro">Ver financeiro →</Link></div>{unavailable ? <p>{unavailable}</p> : <><div className="analytics-finance-total"><strong>{formatarMoeda(dashboard.resumoReceitaMensal.total)}</strong><span>recebidos no período</span></div><div className="analytics-revenue-chart" role="img" aria-label={dashboard.receitaMensal.map(item => `${item.rotulo}: ${formatarMoeda(item.total)}`).join('; ')}>{dashboard.receitaMensal.map(item => <div key={item.chave} title={`${item.rotulo}: ${formatarMoeda(item.total)}`}><div className="analytics-revenue-track"><i style={{height: `${dashboard.maiorReceitaMensal ? item.total / dashboard.maiorReceitaMensal * 100 : 0}%`}} /></div><small>{item.rotulo}</small></div>)}</div>{!dashboard.maiorReceitaMensal && <p>Nenhum pagamento confirmado no período.</p>}</>}</section><WeeklyAgenda /></div>
    <section className="analytics-panel analytics-students"><div className="analytics-panel-heading"><div><span className="analytics-eyebrow">ACOMPANHAMENTO</span><h2>Alunos</h2><p>Visão atual dos cadastros</p></div><Link to="/alunos">Ver todos →</Link></div>{unavailable ? <p>{unavailable}</p> : dashboard.alunos.length ? <div className="analytics-student-list">{dashboard.alunos.slice(0, 7).map(aluno => <Link key={aluno.id} to={`/alunos?alunoId=${encodeURIComponent(aluno.id)}`}><strong>{aluno.nome}</strong><span>{aluno.status || "Sem status"}</span><span>Ver aluno →</span></Link>)}</div> : <p>Nenhum aluno cadastrado.</p>}</section>
  </>;
}
