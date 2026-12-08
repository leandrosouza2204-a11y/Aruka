export const TYPE_LABELS = {
  atendimento: "Atendimento",
  pessoal: "Pessoal",
  bloqueio: "Indisponível",
  outro: "Outro",
};

export const STATUS_LABELS = {
  agendado: "Agendado",
  confirmado: "Confirmado",
  concluido: "Realizado",
  falta: "Falta",
  cancelado: "Cancelado",
};

export const PENDING_STATUS_LABEL = "Pendente";

export function isPendingAgendaClassification(event, referenceTime) {
  return ["agendado", "confirmado"].includes(event.status) && Date.parse(event.fim) <= referenceTime;
}
