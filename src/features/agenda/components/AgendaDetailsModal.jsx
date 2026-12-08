import { useState } from "react";
import AccessibleModal from "../../../components/AccessibleModal";
import { CalendarDays, Clock3, FileText, Repeat2, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { eventDateKey, formatAgendaDate, formatAgendaTime } from "../utils/agendaDate";
import { STATUS_LABELS, TYPE_LABELS } from "./AgendaEventCard";

export function AgendaDetailsModal({ event, busy, error, onCancel, onChangeStatus, onClose, onEdit, onPrepareConfirmation, onRetryCancel }) {
  const [openedAt] = useState(Date.now);
  const [correcting, setCorrecting] = useState(false);
  const [reason, setReason] = useState("");
  const active = ["agendado", "confirmado"].includes(event.status);
  const pending = active && Date.parse(event.fim) <= openedAt;
  if (correcting) {
    return <AccessibleModal key="correcao" isOpen title="Corrigir classificação" description="A correção volta o compromisso para Agendado e registra o motivo no histórico." onClose={busy ? undefined : () => setCorrecting(false)} closeOnEscape={!busy} closeOnOverlayClick={!busy} size="md" className="agenda-form-overlay" contentClassName="agenda-form-modal">
      <form className="weekly-share" onSubmit={submit => { submit.preventDefault(); if (!busy && reason.trim()) onChangeStatus(event, "agendado", reason.trim()); }}>
        <label htmlFor="agenda-correction-reason">Motivo da correção</label>
        <textarea id="agenda-correction-reason" rows="4" required maxLength={500} value={reason} onChange={input => setReason(input.target.value)} disabled={busy} />
        <div className="weekly-share-options">
          <button type="button" className="app-button app-button-secondary" onClick={() => setCorrecting(false)} disabled={busy}>Voltar</button>
          <button type="submit" className="app-button app-button-primary" disabled={busy || !reason.trim()}> {busy ? "Salvando…" : "Registrar correção"}</button>
        </div>
      </form>
    </AccessibleModal>;
  }
  return (
    <AccessibleModal isOpen title={event.titulo} description={`${TYPE_LABELS[event.tipo]} · ${STATUS_LABELS[event.status]}`} onClose={busy ? undefined : onClose} closeOnEscape={!busy} closeOnOverlayClick={!busy} showCloseButton={!busy} size="md" contentClassName="agenda-details-modal" aria-busy={busy || undefined}>
      <dl className="agenda-details-list">
        <div><dt><CalendarDays aria-hidden="true" size={17} /> Data</dt><dd>{formatAgendaDate(eventDateKey(event.inicio), { weekday: true, year: true })}</dd></div>
        <div><dt><Clock3 aria-hidden="true" size={17} /> Horário</dt><dd>{formatAgendaTime(event.inicio)}–{formatAgendaTime(event.fim)}</dd></div>
        <div><dt><Users aria-hidden="true" size={17} /> Participantes</dt><dd>{event.alunos.length ? <span className="agenda-details-students">{event.alunos.map((student) => <Link key={student.id} to={`/alunos?alunoId=${encodeURIComponent(student.id)}&origem=agenda`}>{student.nome}</Link>)}</span> : "Sem alunos vinculados"}</dd></div>
        {event.serieId && <div><dt><Repeat2 aria-hidden="true" size={17} /> Recorrência</dt><dd>{event.isException ? "Ocorrência alterada" : "Parte de uma série"}</dd></div>}
        {event.observacoes && <div><dt><FileText aria-hidden="true" size={17} /> Observações</dt><dd>{event.observacoes}</dd></div>}
      </dl>
      {pending && <p>Atendimento pendente de classificação.</p>}
      {error && <div className="agenda-action-error" data-testid="agenda-cancel-error" role="alert"><span>{error}</span><button className="app-button app-button-secondary" disabled={busy} onClick={onRetryCancel} type="button">Tentar novamente</button></div>}
      <div className="agenda-details-actions">
        {["agendado", "confirmado"].includes(event.status) && <button className="app-button app-button-secondary" disabled={busy} onClick={() => onEdit(event)} type="button">Editar ou remarcar</button>}
        {event.status === "agendado" && !pending && <button className="app-button app-button-secondary" disabled={busy} onClick={() => onChangeStatus(event, "confirmado")} type="button">Registrar confirmação do aluno</button>}
        {event.tipo === "atendimento" && active && !pending && event.alunos.length > 0 && <button className="app-button app-button-secondary" disabled={busy} onClick={() => onPrepareConfirmation(event)} type="button">Preparar pedido de confirmação</button>}
        {active && Date.parse(event.inicio) <= openedAt && <button className="app-button app-button-primary" disabled={busy} onClick={() => onChangeStatus(event, "concluido")} type="button">Registrar realização</button>}
        {pending && <button className="app-button app-button-secondary" disabled={busy} onClick={() => onChangeStatus(event, "falta")} type="button">Registrar falta</button>}
        {event.status !== "agendado" && <button className="app-button app-button-secondary" disabled={busy} onClick={() => event.status === "confirmado" ? onChangeStatus(event, "agendado") : setCorrecting(true)} type="button">{event.status === "confirmado" ? "Retirar confirmação" : "Corrigir status"}</button>}
        {["agendado", "confirmado"].includes(event.status) && <button className="app-button app-button-danger" data-testid="agenda-cancel-occurrence" disabled={busy} onClick={() => onCancel(event, "ocorrencia")} type="button">{busy ? "Processando..." : "Cancelar ocorrência"}</button>}
        {event.serieId && <button className="agenda-cancel-series" disabled={busy} onClick={() => onCancel(event, "serie")} type="button">Cancelar ocorrências futuras da série</button>}
        {event.tipo === "atendimento" && !busy && event.alunos.map(student =>
          <Link key={student.id} className="app-button app-button-secondary" to={`/agenda?historico=${encodeURIComponent(student.id)}`} onClick={onClose}>
            Histórico de {student.nome}
          </Link>
        )}
      </div>
    </AccessibleModal>
  );
}
