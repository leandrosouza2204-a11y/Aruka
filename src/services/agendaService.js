import { buscarUsuarioLogado } from "./authSessionService";
import { supabase } from "./supabase";
import { AGENDA_TIME_ZONE, localDateTimeToIso } from "../features/agenda/utils/agendaDate";

export async function buscarCompromissosAgenda(startIso, endIso) {
  const user = await buscarUsuarioLogado();
  const { data: rows, error } = await supabase
    .from("agenda_compromissos")
    .select("*")
    .eq("profissional_id", user.id)
    .lt("inicio", endIso)
    .gt("fim", startIso)
    .order("inicio", { ascending: true });
  if (error) throw error;
  if (!rows?.length) return [];

  const ids = rows.map((row) => row.id);
  const { data: participants, error: participantsError } = await supabase
    .from("agenda_participantes")
    .select("compromisso_id, aluno_id, alunos(id, nome)")
    .eq("profissional_id", user.id)
    .in("compromisso_id", ids);
  if (participantsError) throw participantsError;

  const byCommitment = (participants || []).reduce((map, item) => {
    map[item.compromisso_id] ||= [];
    map[item.compromisso_id].push({ id: item.aluno_id, nome: item.alunos?.nome || "Aluno" });
    return map;
  }, {});
  return rows.map((row) => mapCommitment(row, byCommitment[row.id] || []));
}

export async function buscarCompromissoAgendaPorId(id) {
  const user = await buscarUsuarioLogado();
  const { data: row, error } = await supabase.from("agenda_compromissos")
    .select("*").eq("profissional_id", user.id).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!row) return null;
  const { data: participants, error: participantsError } = await supabase.from("agenda_participantes")
    .select("aluno_id, alunos(id, nome)").eq("profissional_id", user.id).eq("compromisso_id", id);
  if (participantsError) throw participantsError;
  return mapCommitment(row, (participants || []).map(item => ({ id: item.aluno_id, nome: item.alunos?.nome || "Aluno" })));
}

export async function criarCompromissoAgenda(form, requestId = crypto.randomUUID()) {
  const recurrence = form.frequencia === "nenhuma" ? null : {
    frequencia: form.frequencia,
    intervalo: Number(form.intervalo || 1),
    dias_semana: form.diasSemana || [],
    ...(form.terminoRecorrencia === "quantidade"
      ? { quantidade: Number(form.quantidade) }
      : { termina_em: form.terminaEm }),
  };
  const { data, error } = await supabase.rpc("agenda_criar_compromisso", {
    p_titulo: form.titulo.trim(),
    p_tipo: form.tipo,
    p_inicio: localDateTimeToIso(form.data, form.inicio),
    p_fim: localDateTimeToIso(form.data, form.fim),
    p_observacoes: form.observacoes?.trim() || "",
    p_aluno_ids: form.alunoIds || [],
    p_recorrencia: recurrence,
    p_client_request_id: requestId,
    p_fuso_horario: AGENDA_TIME_ZONE,
  });
  if (error) throw normalizeAgendaError(error);
  return data;
}

export async function buscarPreviaSerieAgenda(id, operacao) {
  const { data, error } = await supabase.rpc("agenda_previa_serie", { p_compromisso_id: id, p_operacao: operacao });
  if (error) throw normalizeAgendaError(error);
  return data;
}

export async function buscarHistoricoAlunoAgenda(alunoId, mes) {
  const { data, error } = await supabase.rpc("agenda_historico_aluno", {
    p_aluno_id: alunoId,
    p_mes: `${mes}-01`,
  });
  if (error) throw normalizeAgendaError(error);
  if (!data) throw new Error("Aluno não disponível para a sua conta.");
  return data;
}

export async function atualizarCompromissoAgenda(id, scope, form, version, previa, requestId = crypto.randomUUID()) {
  const args = {
    p_compromisso_id: id,
    p_request_id: requestId,
    p_titulo: form.titulo.trim(),
    p_tipo: form.tipo,
    p_inicio: localDateTimeToIso(form.data, form.inicio),
    p_fim: localDateTimeToIso(form.data, form.fim),
    p_observacoes: form.observacoes?.trim() || "",
    p_aluno_ids: form.alunoIds || [],
    p_motivo: null,
    ...(scope === "serie" ? { p_previa: previa } : { p_versao: version }),
  };
  const { data, error } = await supabase.rpc(scope === "serie" ? "agenda_editar_serie_protegida" : "agenda_editar_ocorrencia", args);
  if (error) throw normalizeAgendaError(error);
  return data;
}

export async function atualizarStatusAgenda(id, status, version, motivo = null, origem = null, requestId = crypto.randomUUID()) {
  const { data, error } = await supabase.rpc("agenda_transicionar_status", {
    p_compromisso_id: id,
    p_novo_status: status,
    p_versao: version,
    p_request_id: requestId,
    p_motivo: motivo,
    p_origem_confirmacao: origem,
  });
  if (error) throw normalizeAgendaError(error);
  return data;
}

export async function cancelarCompromissoAgenda(id, scope = "ocorrencia", version, previa, requestId = crypto.randomUUID()) {
  if (scope !== "serie") return atualizarStatusAgenda(id, "cancelado", version, null, null, requestId);
  const { data, error } = await supabase.rpc("agenda_cancelar_serie_protegida", {
    p_compromisso_id: id, p_previa: previa, p_request_id: requestId,
  });
  if (error) throw normalizeAgendaError(error);
  if (!data || Number(data.cancelados) < 1) {
    throw Object.assign(new Error("O cancelamento não foi confirmado."), { code: "AGENDA_CANCEL_NOT_APPLIED" });
  }
  return data;
}

export async function buscarCompromissosDoDia(dateKey) {
  return buscarCompromissosAgenda(
    localDateTimeToIso(dateKey, "00:00"),
    localDateTimeToIso(nextDateKey(dateKey), "00:00"),
  );
}

export async function buscarProximosAtendimentos(startIso, limit = 5, compromissosCarregados = null) {
  const end = new Date(new Date(startIso).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const commitments = compromissosCarregados || await buscarCompromissosAgenda(startIso, end);
  const start = new Date(startIso).getTime();
  return commitments
    .filter((item) => item.tipo === "atendimento" && ["agendado", "confirmado"].includes(item.status) && new Date(item.fim).getTime() >= start)
    .slice(0, limit);
}

export async function buscarResumoAgenda(dateKey, compromissosCarregados = null) {
  const commitments = compromissosCarregados || await buscarCompromissosDoDia(dateKey);
  return {
    total: commitments.length,
    agendados: commitments.filter((item) => item.status === "agendado").length,
    concluidos: commitments.filter((item) => item.status === "concluido").length,
    faltas: commitments.filter((item) => item.status === "falta").length,
  };
}

export async function buscarPainelAgendaHoje(dateKey, startIso, limit = 3) {
  const compromissos = await buscarCompromissosDoDia(dateKey);
  const [proximosAtendimentos, resumo] = await Promise.all([
    buscarProximosAtendimentos(startIso, limit, compromissos),
    buscarResumoAgenda(dateKey, compromissos),
  ]);
  return { compromissos, proximosAtendimentos, resumo };
}

export function normalizeAgendaError(error) {
  const detail = `${error?.message || ""} ${error?.details || ""}`;
  if (error?.code === "PGRST202") {
    return Object.assign(new Error("Esta operação está indisponível nesta versão da Agenda. Atualize o aplicativo e tente novamente."), { code: "AGENDA_CLIENT_UPDATE_REQUIRED" });
  }
  if (error?.code === "23P01" || detail.includes("AGENDA_CONFLICT")) {
    return Object.assign(new Error("Já existe um compromisso nesse horário. Escolha outro intervalo."), { code: "AGENDA_CONFLICT" });
  }
  if (detail.includes("AGENDA_STUDENT_OWNER_MISMATCH")) {
    return Object.assign(new Error("Um dos alunos selecionados não pertence à sua conta."), { code: "AGENDA_FORBIDDEN_STUDENT" });
  }
  if (detail.includes("AGENDA_RECURRENCE")) {
    return Object.assign(new Error("Revise os limites da recorrência."), { code: "AGENDA_INVALID_RECURRENCE" });
  }
  if (detail.includes("AGENDA_STALE_PREVIEW") || detail.includes("AGENDA_STALE_VERSION")) {
    return Object.assign(new Error("A agenda foi alterada. Atualize e revise a operação antes de tentar novamente."), { code: "AGENDA_STALE" });
  }
  if (error?.code === "P0002" || detail.includes("AGENDA_COMMITMENT_NOT_FOUND")) {
    return Object.assign(new Error("Compromisso não encontrado."), { code: "AGENDA_COMMITMENT_NOT_FOUND" });
  }
  return error instanceof Error ? error : new Error("Não foi possível concluir a operação na agenda.");
}

function mapCommitment(row, alunos) {
  return {
    id: row.id,
    profissionalId: row.profissional_id,
    serieId: row.serie_id || "",
    ocorrenciaOriginal: row.ocorrencia_original || "",
    titulo: row.titulo,
    tipo: row.tipo,
    inicio: row.inicio,
    fim: row.fim,
    status: row.status,
    versao: row.updated_at,
    observacoes: row.observacoes || "",
    isException: Boolean(row.is_exception),
    alunos,
  };
}

function nextDateKey(dateKey) {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}
