import { useState } from 'react';
import AccessibleModal from '../../../components/AccessibleModal';
import { brazilPhone, eventLabel } from '../utils/weeklySharing';
import { contextualAgendaMessage } from '../utils/contextualMessages';

export function AgendaContextMessageModal({ context, students, onClose }) {
  const occurrences = context.occurrences || [context.event];
  const [occurrenceId, setOccurrenceId] = useState(occurrences[0].id);
  const occurrence = occurrences.find(item => item.id === occurrenceId);
  const participants = occurrence.alunos || [];
  const [selectedId, setStudentId] = useState('');
  const studentId = participants.some(item => item.id === selectedId) ? selectedId : participants[0]?.id || '';
  const student = students.find(item => item.id === studentId) || participants.find(item => item.id === studentId);
  const [drafts, setDrafts] = useState({});
  const [feedback, setFeedback] = useState('');
  const draftKey = `${occurrenceId}:${studentId}`;
  const previous = context.occurrences ? { inicio: occurrence.inicioAnterior } : context.previous;
  const message = drafts[draftKey] ?? (student ? contextualAgendaMessage(context.kind, student.nome, occurrence, previous) : '');
  const phone = brazilPhone(student?.whatsapp);
  function openWhatsApp() {
    const url = new URL('https://api.whatsapp.com/send/');
    if (phone) url.searchParams.set('phone', phone);
    url.searchParams.set('text', message);
    window.open(url.toString(), '_blank', 'noopener,noreferrer');
    setFeedback('Se o WhatsApp não abriu, permita pop-ups ou copie a mensagem. Confirme o destinatário e o envio no WhatsApp.');
  }
  async function copy() {
    try { await navigator.clipboard.writeText(message); setFeedback('Mensagem copiada.'); }
    catch { setFeedback('Não foi possível copiar. Selecione o texto para copiar.'); }
  }
  return <AccessibleModal isOpen onClose={onClose} title="Preparar mensagem" description="Revise o texto e escolha um aluno por vez. A abertura do WhatsApp não confirma envio ou presença." size="md" className="agenda-form-overlay" contentClassName="agenda-form-modal">
    {!participants.length ? <p>Este compromisso não possui alunos vinculados.</p> : <div className="weekly-share">
      {context.occurrences && <>
        <label htmlFor="agenda-message-occurrence">Ocorrência alterada</label>
        <select id="agenda-message-occurrence" value={occurrenceId} onChange={event => { setOccurrenceId(event.target.value); setStudentId(''); setFeedback(''); }}>
          {occurrences.map(item => <option key={item.id} value={item.id}>{eventLabel(item)}</option>)}
        </select>
      </>}
      <label htmlFor="agenda-message-student">Aluno</label>
      <select id="agenda-message-student" value={studentId} onChange={event => { setStudentId(event.target.value); setFeedback(''); }}>
        {participants.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}
      </select>
      <label htmlFor="agenda-context-message">Mensagem</label>
      <textarea id="agenda-context-message" rows="9" value={message} onChange={event => setDrafts(current => ({ ...current, [draftKey]: event.target.value }))} />
      {!phone && <p>Telefone ausente ou inválido. Escolha o destinatário no WhatsApp ou copie a mensagem.</p>}
      <div className="weekly-share-options"><button type="button" className="app-button app-button-secondary" onClick={copy} disabled={!message.trim()}>Copiar mensagem</button><button type="button" className="app-button app-button-primary" onClick={openWhatsApp} disabled={!message.trim()}>Preparar mensagem no WhatsApp</button></div>
      {feedback && <p role="status">{feedback}</p>}
    </div>}
  </AccessibleModal>;
}
