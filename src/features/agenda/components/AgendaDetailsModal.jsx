import { useState } from "react";
import AccessibleModal from "../../../components/AccessibleModal";
import { CalendarDays, Clock3, FileText, Repeat2, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { eventDateKey, formatAgendaDate, formatAgendaTime } from "../utils/agendaDate";
import { AgendaStatusBadge } from "./AgendaStatusBadge";
import { TYPE_LABELS } from "../agendaPresentation";

export function AgendaDetailsModal({ event, busy, error, onCancel, onChangeStatus, onClose, onEdit, onPrepareConfirmation, onRetryCancel }) {
  const [openedAt] = useState(Date.now);
  const [correcting, setCorrecting] = useState(false);
  const [reason, setReason] = useState("");
  const active = ["agendado", "confirmado"].includes(event.status);
  const pending = active && Date.parse(event.fim) <= openedAt;
  const canConfirm = event.status === "agendado" && !pending;
  const canComplete = active && Date.parse(event.inicio) <= openedAt;
  const canPrepare = event.tipo === "atendimento" && active && !pending && event.alunos.length > 0;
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
    <AccessibleModal isOpen title={event.titulo} description={TYPE_LABELS[event.tipo]} onClose={busy ? undefined : onClose} closeOnEscape={!busy} closeOnOverlayClick={!busy} showCloseButton={!busy} size="md" className="agenda-premium-overlay" contentClassName="agenda-details-modal" aria-busy={busy || undefined}>
      <div className="agenda-details-status">
        <AgendaStatusBadge status={event.status} />
        {pending && <span>Atendimento pendente de classificação.</span>}
      </div>
      <dl className="agenda-details-list">
        <div><dt><CalendarDays aria-hidden="true" size={17} /> Data</dt><dd>{formatAgendaDate(eventDateKey(event.inicio), { weekday: true, year: true })}</dd></div>
        <div><dt><Clock3 aria-hidden="true" size={17} /> Horário</dt><dd>{formatAgendaTime(event.inicio)}–{formatAgendaTime(event.fim)}</dd></div>
        <div className="agenda-details-wide"><dt><Users aria-hidden="true" size={17} /> Participantes</dt><dd>{event.alunos.length ? <span className="agenda-details-students">{event.alunos.map((student) => <Link className="agenda-history-link" key={student.id} to={`/alunos?alunoId=${encodeURIComponent(student.id)}&origem=agenda`}>{student.nome}</Link>)}</span> : "Sem alunos vinculados"}</dd></div>
        {event.serieId && <div><dt><Repeat2 aria-hidden="true" size={17} /> Recorrência</dt><dd>{event.isException ? "Ocorrência alterada" : "Parte de uma série"}</dd></div>}
        {event.observacoes && <div className="agenda-details-wide"><dt><FileText aria-hidden="true" size={17} /> Observações</dt><dd>{event.observacoes}</dd></div>}
      </dl>
      {error && <div className="agenda-action-error" data-testid="agenda-cancel-error" role="alert"><span>{error}</span><button className="app-button app-button-secondary" disabled={busy} onClick={onRetryCancel} type="button">Tentar novamente</button></div>}
      <section className="agenda-details-section">
        <h3>Ações do compromisso</h3>
        <div className="agenda-details-actions">
          {canComplete && <button className="app-button app-button-primary" disabled={busy} onClick={() => onChangeStatus(event, "concluido")} type="button">Registrar realização</button>}
          {canConfirm && <button className={`app-button app-button-${canComplete ? "secondary" : "primary"}`} disabled={busy} onClick={() => onChangeStatus(event, "confirmado")} type="button">Registrar confirmação do aluno</button>}
          {pending && <button className="app-button app-button-secondary" disabled={busy} onClick={() => onChangeStatus(event, "falta")} type="button">Registrar falta</button>}
          {active && <button className={`app-button app-button-${canConfirm || canComplete ? "secondary" : "primary"}`} disabled={busy} onClick={() => onEdit(event)} type="button">Editar ou remarcar</button>}
          {canPrepare && <button className="app-button app-button-secondary" disabled={busy} onClick={() => onPrepareConfirmation(event)} type="button">Preparar pedido de confirmação</button>}
          {event.status !== "agendado" && <button className={`app-button app-button-${active ? "secondary" : "primary"}`} disabled={busy} onClick={() => event.status === "confirmado" ? onChangeStatus(event, "agendado") : setCorrecting(true)} type="button">{event.status === "confirmado" ? "Retirar confirmação" : "Corrigir status"}</button>}
        </div>
      </section>
      {event.tipo === "atendimento" && !busy && event.alunos.length > 0 && <section className="agenda-details-section">
        <h3>Histórico individual</h3>
        <div className="agenda-details-actions">
          {event.alunos.map(student => <Link key={student.id} className="app-button app-button-secondary" to={`/agenda?historico=${encodeURIComponent(student.id)}`} onClick={onClose}>
            Histórico de {student.nome}
          </Link>)}
        </div>
      </section>}
      {(active || event.serieId) && <section className="agenda-details-section agenda-details-cancellations">
        <h3>Cancelamento</h3>
        <div className="agenda-details-actions">
          {active && <button className="app-button agenda-details-danger" data-testid="agenda-cancel-occurrence" disabled={busy} onClick={() => onCancel(event, "ocorrencia")} type="button">{busy ? "Processando..." : "Cancelar ocorrência"}</button>}
          {event.serieId && <button className="app-button agenda-details-danger agenda-cancel-series" disabled={busy} onClick={() => onCancel(event, "serie")} type="button">Cancelar ocorrências futuras da série</button>}
        </div>
      </section>}
    </AccessibleModal>
  );
}
