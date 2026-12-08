import { Clock3, Repeat2, Users } from "lucide-react";
import { formatAgendaTime } from "../utils/agendaDate";
import { isPendingAgendaClassification, PENDING_STATUS_LABEL, STATUS_LABELS, TYPE_LABELS } from "../agendaPresentation";
import { AgendaStatusBadge } from "./AgendaStatusBadge";

export function AgendaEventCard({ event, onOpen, compact = false, referenceTime }) {
  const studentNames = event.alunos.map((student) => student.nome).join(", ");
  const pending = isPendingAgendaClassification(event, referenceTime);
  const statusLabel = pending ? PENDING_STATUS_LABEL : STATUS_LABELS[event.status];
  return (
    <button
      type="button"
      className={`agenda-event agenda-event-${event.tipo} agenda-event-${event.status}${compact ? " is-compact" : ""}`}
      data-agenda-status={event.status}
      data-agenda-pending={pending || undefined}
      onClick={() => onOpen(event)}
      aria-label={`Abrir ${event.titulo}, ${formatAgendaTime(event.inicio)} até ${formatAgendaTime(event.fim)}, ${TYPE_LABELS[event.tipo]}, ${statusLabel}${studentNames ? `, ${studentNames}` : ""}${event.serieId ? ", recorrente" : ""}`}
    >
      <span className="agenda-event-heading">
        <span className="agenda-event-time"><Clock3 aria-hidden="true" size={13} /> {formatAgendaTime(event.inicio)}–{formatAgendaTime(event.fim)}</span>
        {event.serieId && <span className="agenda-event-repeat" title="Compromisso recorrente"><Repeat2 aria-hidden="true" size={14} /></span>}
      </span>
      <strong title={event.titulo}>{event.titulo}</strong>
      <span className="agenda-event-labels"><AgendaStatusBadge status={event.status} pending={pending} /><span className="agenda-event-meta">{TYPE_LABELS[event.tipo]}</span></span>
      {studentNames && <span className="agenda-event-students"><Users aria-hidden="true" size={13} /> {studentNames}</span>}
    </button>
  );
}

export { STATUS_LABELS, TYPE_LABELS } from "../agendaPresentation";
