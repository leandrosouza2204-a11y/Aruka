import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { buscarAlunosSupabase } from "../../../services/alunosService";
import {
  atualizarCompromissoAgenda,
  atualizarStatusAgenda,
  buscarCompromissosAgenda,
  buscarCompromissoAgendaPorId,
  buscarPreviaSerieAgenda,
  cancelarCompromissoAgenda,
  criarCompromissoAgenda,
} from "../../../services/agendaService";
import { useConfirm } from "../../../hooks/useConfirm";
import { useToast } from "../../../hooks/useToast";
import {
  agendaRange,
  AGENDA_TIME_ZONE,
  eventDateKey,
  localDateTimeToIso,
  moveAgendaDate,
  todayKey,
} from "../utils/agendaDate";
import { DASHBOARD_AGENDA_UPDATED_EVENT } from "../../dashboard/hooks/useDashboardAgenda";
import {
  describeAgendaCancellationFailure,
  describeAgendaSaveFailure,
} from "../utils/agendaMutation";

export function useAgendaPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const handledIntent = useRef("");
  const [view, setView] = useState(() => window.matchMedia?.("(max-width: 767px)").matches ? "dia" : "semana");
  const [dateKey, setDateKey] = useState(() => todayKey());
  const [events, setEvents] = useState([]);
  const [students, setStudents] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [studentsStatus, setStudentsStatus] = useState("loading");
  const [studentsError, setStudentsError] = useState("");
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [details, setDetails] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [mutation, setMutation] = useState("");
  const [actionError, setActionError] = useState(null);
  const [communication, setCommunication] = useState(null);
  const mutationRef = useRef("");
  const toast = useToast();
  const { confirmar } = useConfirm();

  const range = useMemo(() => agendaRange(dateKey, view), [dateKey, view]);

  const loadStudents = useCallback(async () => {
    setStudentsStatus("loading");
    setStudentsError("");
    try {
      const loadedStudents = await buscarAlunosSupabase();
      setAllStudents(loadedStudents);
      setStudents(loadedStudents.filter((student) => student.status !== "Inativo"));
      setStudentsStatus("ready");
    } catch (loadError) {
      setStudentsError(loadError?.message || "Não foi possível carregar os alunos elegíveis.");
      setStudentsStatus("error");
    }
  }, []);

  const load = useCallback(async () => {
    setStatus("loading");
    setError("");
    void loadStudents();
    try {
      const loadedEvents = await buscarCompromissosAgenda(
        localDateTimeToIso(range.startKey, "00:00"),
        localDateTimeToIso(range.endKey, "00:00"),
      );
      setEvents(loadedEvents);
      setStatus("ready");
    } catch (loadError) {
      setError(loadError?.message || "Não foi possível carregar a agenda.");
      setStatus("error");
    }
  }, [loadStudents, range.endKey, range.startKey]);

  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (status !== "ready") return;
    const compromissoId = searchParams.get("compromisso") || "";
    const novaData = searchParams.get("novo") || "";
    const intent = compromissoId ? `compromisso:${compromissoId}` : novaData ? `novo:${novaData}` : "";
    if (!intent || handledIntent.current === intent) return;

    const event = compromissoId ? events.find((item) => item.id === compromissoId) : null;
    if (novaData && !/^\d{4}-\d{2}-\d{2}$/.test(novaData)) return;

    if (compromissoId && !event) {
      let active = true;
      handledIntent.current = intent;
      buscarCompromissoAgendaPorId(compromissoId).then((found) => {
        if (!active) return;
        if (found) {
          setDateKey(eventDateKey(found.inicio));
          setDetails(found);
          setFormOpen(false);
        } else {
          toast.erro("Compromisso não encontrado", "Ele pode não estar disponível para sua conta.");
        }
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete("compromisso");
        setSearchParams(nextParams, { replace: true });
      }).catch(() => {
        if (!active) return;
        handledIntent.current = "";
        toast.erro("Não foi possível abrir o compromisso", "Tente novamente.");
      });
      return () => {
        active = false;
        if (handledIntent.current === intent) handledIntent.current = "";
      };
    }

    const timer = window.setTimeout(() => {
      if (event) {
        setDetails(event);
        setFormOpen(false);
      } else {
        setDateKey(novaData);
        setEditing({ prefillDate: novaData });
        setDetails(null);
        setFormOpen(true);
      }

      handledIntent.current = intent;
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("compromisso");
      nextParams.delete("novo");
      setSearchParams(nextParams, { replace: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [events, searchParams, setSearchParams, status, toast]);

  function openNew(prefillDate = dateKey) {
    setActionError(null);
    setEditing({ prefillDate });
    setDetails(null);
    setFormOpen(true);
  }

  function openDetails(event) {
    setActionError(null);
    setDetails(event);
    setFormOpen(false);
  }

  function openEdit(event) {
    setActionError(null);
    setEditing(event);
    setDetails(null);
    setFormOpen(true);
  }

  function closeForm() {
    if (mutation) return;
    setFormOpen(false);
    setEditing(null);
  }

  async function save(form, scope) {
    if (!beginMutation("save")) return { ok: false, ignored: true };
    try {
      if (editing?.id) {
        let previa = null;
        if (scope === "serie") {
          previa = await buscarPreviaSerieAgenda(editing.id, "editar");
          if (previa.ancora_versao !== editing.versao) {
            return { ok: false, error: { field: "form", message: "Este compromisso foi alterado. Reabra a edição para revisar a versão atual." } };
          }
          const confirmed = await confirmar({ titulo: "Alterar série?", descricao: `${previa.afetados} ocorrências futuras serão alteradas; ${previa.preservados} serão preservadas.`, textoConfirmar: "Alterar série" });
          if (!confirmed) return { ok: false, ignored: true };
        }
        const updated = await atualizarCompromissoAgenda(editing.id, scope, form, editing.versao, previa);
        if (scope === "serie" && updated?.comunicacoes?.length) {
          setCommunication({ kind: "reagendamento", occurrences: updated.comunicacoes });
        }
        if (scope !== "serie" && form.tipo === "atendimento" && updated?.inicio &&
          (Date.parse(editing.inicio) !== Date.parse(updated.inicio) || Date.parse(editing.fim) !== Date.parse(updated.fim))) {
          const alunos = (form.alunoIds || []).map(id => allStudents.find(student => student.id === id) || editing.alunos.find(student => student.id === id)).filter(Boolean);
          setCommunication({ kind: "reagendamento", previous: editing, event: { ...editing, inicio: updated.inicio, fim: updated.fim, alunos } });
        }
      } else await criarCompromissoAgenda(form);
      toast.sucesso(editing?.id ? "Compromisso atualizado" : "Compromisso criado", "A agenda já está atualizada.");
      setFormOpen(false);
      setEditing(null);
      await load();
      window.dispatchEvent(new Event(DASHBOARD_AGENDA_UPDATED_EVENT));
      return { ok: true };
    } catch (saveError) {
      return { ok: false, error: describeAgendaSaveFailure(saveError) };
    } finally {
      finishMutation();
    }
  }

  async function changeStatus(event, nextStatus, motivo = null) {
    if (!beginMutation(`status-${event.id}`)) return;
    setActionError(null);
    try {
      if (nextStatus === "confirmado") {
        const confirmed = await confirmar({ titulo: "Registrar confirmação?", descricao: "Confirme que o aluno respondeu e confirmou presença neste horário.", textoConfirmar: "Registrar confirmação" });
        if (!confirmed) return;
      }
      await atualizarStatusAgenda(event.id, nextStatus, event.versao, motivo, nextStatus === "confirmado" ? "resposta do aluno registrada pelo profissional" : null);
      setDetails(null);
      toast.sucesso("Status atualizado", "O atendimento foi atualizado.");
      await load();
      window.dispatchEvent(new Event(DASHBOARD_AGENDA_UPDATED_EVENT));
    } catch (statusError) {
      toast.erro("Não foi possível atualizar", statusError?.message || "Tente novamente.");
    } finally {
      finishMutation();
    }
  }

  async function cancel(event, scope = "ocorrencia") {
    if (!beginMutation(`confirm-cancel-${event.id}`)) return;
    setActionError(null);
    try {
      const previa = scope === "serie" ? await buscarPreviaSerieAgenda(event.id, "cancelar") : null;
      const confirmed = await confirmar({
        titulo: scope === "serie" ? "Cancelar toda a série?" : "Cancelar este compromisso?",
        descricao: scope === "serie"
          ? `${previa.afetados} ocorrências futuras serão canceladas; ${previa.preservados} serão preservadas.`
          : event.serieId
            ? "Somente esta ocorrência será cancelada. As demais datas da série serão preservadas."
            : "O horário ficará disponível novamente.",
        textoConfirmar: "Cancelar compromisso",
        testIdPrefix: "agenda-cancel",
      });
      if (!confirmed) return;
      setMutation(`cancel-${event.id}`);
      const result = await cancelarCompromissoAgenda(event.id, scope, event.versao, previa);
      if (scope === "serie" && result?.comunicacoes?.length) {
        setCommunication({ kind: "cancelamento", occurrences: result.comunicacoes });
      }
      if (scope === "ocorrencia" && event.tipo === "atendimento" && event.alunos.length) setCommunication({ kind: "cancelamento", event });
      setDetails(null);
      toast.sucesso("Compromisso cancelado", scope === "serie" ? "A série foi cancelada." : "A ocorrência foi cancelada.");
      window.dispatchEvent(new Event(DASHBOARD_AGENDA_UPDATED_EVENT));
      await load();
    } catch (cancelError) {
      setActionError({ message: describeAgendaCancellationFailure(cancelError), scope });
    } finally {
      finishMutation();
    }
  }

  function beginMutation(key) {
    if (mutationRef.current) return false;
    mutationRef.current = key;
    setMutation(key);
    return true;
  }

  function finishMutation() {
    mutationRef.current = "";
    setMutation("");
  }

  return {
    view, setView, dateKey, setDateKey, events, students, allStudents, studentsStatus, studentsError, status, error, load, loadStudents,
    editing, details, formOpen, mutation, actionError, communication, openNew, openDetails, openEdit, closeForm,
    prepareConfirmation: (event) => { setDetails(null); setCommunication({ kind: "confirmacao", event }); },
    closeCommunication: () => setCommunication(null),
    closeDetails: () => { setActionError(null); setDetails(null); }, save, changeStatus, cancel,
    goToday: () => setDateKey(todayKey(new Date(), AGENDA_TIME_ZONE)),
    move: (direction) => setDateKey((current) => moveAgendaDate(current, view, direction)),
  };
}
