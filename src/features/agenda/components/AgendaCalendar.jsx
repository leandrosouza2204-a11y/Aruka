import { CalendarClock } from "lucide-react";
import { useEffect, useState } from "react";
import EmptyState from "../../../components/EmptyState";
import { AgendaEventCard } from "./AgendaEventCard";
import { eventsByDate, formatAgendaDate, monthGridDateKeys, todayKey, visibleDateKeys } from "../utils/agendaDate";

const WEEKDAYS = ["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado", "Domingo"];

export function AgendaCalendar({ dateKey, events, onNew, onOpen, view }) {
  const [referenceTime, setReferenceTime] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setReferenceTime(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const grouped = eventsByDate(events);
  const isMonth = view === "mes";
  const dateKeys = isMonth ? monthGridDateKeys(dateKey) : visibleDateKeys(dateKey, view);
  const today = todayKey();

  if (view === "dia") {
    const dayEvents = grouped[dateKey] || [];
    return (
      <section className="agenda-day-list app-card" aria-label={`Compromissos de ${formatAgendaDate(dateKey, { year: true })}`}>
        <AgendaDayHeader dateKey={dateKey} count={dayEvents.length} isToday={dateKey === today} />
        {dayEvents.length ? dayEvents.map((event) => <AgendaEventCard event={event} key={event.id} onOpen={onOpen} referenceTime={referenceTime} />) : (
          <EmptyState titulo="Nenhum compromisso neste dia." descricao="O horário está livre para um novo atendimento ou bloqueio." acaoLabel="Novo compromisso" onAcao={() => onNew(dateKey)} />
        )}
      </section>
    );
  }

  return (
    <section className={`agenda-calendar app-card agenda-calendar-${view}`} aria-label={`Visualização por ${view}`}>
      <div className="agenda-calendar-grid">
        {isMonth && WEEKDAYS.map((day) => (
          <span className="agenda-month-weekday" key={day}>{day}</span>
        ))}
        {dateKeys.map((key) => {
          const adjacent = isMonth && key.slice(0, 7) !== dateKey.slice(0, 7);
          const current = key === today ? "date" : undefined;
          if (adjacent) {
            return (
              <article className="agenda-calendar-day agenda-month-adjacent" key={key} data-date={key}>
                <time dateTime={key} aria-current={current}>{formatAgendaDate(key)}</time>
              </article>
            );
          }
          const dayEvents = grouped[key] || [];
          return (
            <article className="agenda-calendar-day" key={key} data-date={key}>
              <button className="agenda-calendar-day-heading" onClick={() => onNew(key)} type="button" aria-current={current} aria-label={`Novo compromisso em ${formatAgendaDate(key, { year: true })}`}>
                <span>{formatAgendaDate(key, { weekday: true })}</span>
                <strong>{key.slice(-2)}</strong>
              </button>
              <div className="agenda-calendar-events">
                {dayEvents.map((event) => <AgendaEventCard compact={view === "mes"} event={event} key={event.id} onOpen={onOpen} referenceTime={referenceTime} />)}
                {!dayEvents.length && <span className="agenda-calendar-empty"><CalendarClock aria-hidden="true" size={16} /> Livre</span>}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function AgendaDayHeader({ count, dateKey, isToday }) {
  return (
    <header className="agenda-day-header">
      <div><span>{isToday ? "Hoje" : "Agenda do dia"}</span><h2>{formatAgendaDate(dateKey, { weekday: true, year: true })}</h2></div>
      <strong>{count} {count === 1 ? "compromisso" : "compromissos"}</strong>
    </header>
  );
}
