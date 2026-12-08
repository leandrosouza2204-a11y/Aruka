import { Clock3, Repeat2, Users } from "lucide-react";
import { formatAgendaTime } from "../utils/agendaDate";
import { STATUS_LABELS, TYPE_LABELS } from "../agendaPresentation";
import { AgendaStatusBadge } from "./AgendaStatusBadge";

export function AgendaEventCard({ event, onOpen, compact = false }) {
  const studentNames = event.alunos.map((student) => student.nome).join(", ");
  return (
    <button
      type="button"
      className={`agenda-event agenda-event-${event.tipo} agenda-event-${event.status}${compact ? " is-compact" : ""}`}
      data-agenda-status={event.status}
      onClick={() => onOpen(event)}
      aria-label={`Abrir ${event.titulo}, ${formatAgendaTime(event.inicio)} até ${formatAgendaTime(event.fim)}, ${TYPE_LABELS[event.tipo]}, ${STATUS_LABELS[event.status]}${studentNames ? `, ${studentNames}` : ""}${event.serieId ? ", recorrente" : ""}`}
    >
      <span className="agenda-event-heading">
        <span className="agenda-event-time"><Clock3 aria-hidden="true" size={13} /> {formatAgendaTime(event.inicio)}–{formatAgendaTime(event.fim)}</span>
        {event.serieId && <span className="agenda-event-repeat" title="Compromisso recorrente"><Repeat2 aria-hidden="true" size={14} /></span>}
      </span>
      <strong>{event.titulo}</strong>
      <span className="agenda-event-labels"><AgendaStatusBadge status={event.status} /><span className="agenda-event-meta">{TYPE_LABELS[event.tipo]}</span></span>
      {studentNames && <span className="agenda-event-students"><Users aria-hidden="true" size={13} /> {studentNames}</span>}
    </button>
  );
}

export { STATUS_LABELS, TYPE_LABELS } from "../agendaPresentation";
