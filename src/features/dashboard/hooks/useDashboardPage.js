import { useCallback, useEffect, useMemo, useState } from "react";
import {
  formatarMoeda,
  normalizarAluno,
  statusEstaVencido,
} from "../../../data/alunosUtils";
import { buscarAlunosSupabase } from "../../../services/alunosService";
import { buscarContratosAlunosSupabase } from "../../../services/alunoContratosService";
import { buscarAvaliacoesSupabase } from "../../../services/avaliacoesService";
import { buscarPagamentosSupabase } from "../../../services/pagamentosService";
import { buscarPlanosSupabase } from "../../../services/planosService";
import { buscarTreinosSupabase } from "../../../services/treinosService";
import {
  gerarResumoReceitaMensal,
  montarSinaisFitness,
} from "../utils/dashboardInsights";
import {
  filtrarPagamentosContratoAtual,
  montarAtencaoCobranca,
} from "../../financeiro/utils/billingAttention";
import { acompanhamentoEstaOperacional } from "../../financeiro/utils/acompanhamento";
import {
  buildCoachAttentionQueue,
  getCoachAttentionQueueStats,
} from "../../alunos/utils/coachAttentionQueue";

export function useDashboardPage() {
  const [alunos, setAlunos] = useState([]);
  const [pagamentos, setPagamentos] = useState([]);
  const [contratos, setContratos] = useState([]);
  const [planos, setPlanos] = useState([]);
  const [treinos, setTreinos] = useState([]);
  const [avaliacoes, setAvaliacoes] = useState([]);
  const [modalCheckinAberto, setModalCheckinAberto] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [avisoSinais, setAvisoSinais] = useState("");
  const [errosFontes, setErrosFontes] = useState({ treinos: false, avaliacoes: false });
  const [acknowledgedCoachAttentionItemIds, setAcknowledgedCoachAttentionItemIds] = useState(new Set());

  const carregarDashboard = useCallback(async () => {
      setCarregando(true);
      setErro("");
      setAvisoSinais("");

      const [
        alunosResultado,
        pagamentosResultado,
        contratosResultado,
        planosResultado,
        treinosResultado,
        avaliacoesResultado,
      ] = await Promise.allSettled([
          buscarAlunosSupabase(),
          buscarPagamentosSupabase(),
          buscarContratosAlunosSupabase(),
          buscarPlanosSupabase(),
          buscarTreinosSupabase(),
          buscarAvaliacoesSupabase(),
      ]);

      if (
        alunosResultado.status === "fulfilled" &&
        pagamentosResultado.status === "fulfilled" &&
        contratosResultado.status === "fulfilled" &&
        planosResultado.status === "fulfilled"
      ) {
        setAlunos(alunosResultado.value.map(normalizarAluno));
        setPagamentos(pagamentosResultado.value);
        setContratos(contratosResultado.value);
        setPlanos(planosResultado.value);
      } else {
        setErro("Não foi possível carregar os dados principais do dashboard. Tente novamente em instantes.");
        setAlunos([]);
        setPagamentos([]);
        setContratos([]);
        setPlanos([]);
      }

      if (treinosResultado.status === "fulfilled") {
        setTreinos(treinosResultado.value);
      } else {
        setTreinos([]);
        setAvisoSinais("Sinais de treinos indisponíveis nesta carga.");
      }

      if (avaliacoesResultado.status === "fulfilled") {
        setAvaliacoes(avaliacoesResultado.value);
      } else {
        setAvaliacoes([]);
        setAvisoSinais((atual) =>
          atual
            ? `${atual} Sinais de avaliações indisponíveis nesta carga.`
            : "Sinais de avaliações indisponíveis nesta carga."
        );
      }

      setErrosFontes({ treinos: treinosResultado.status === "rejected", avaliacoes: avaliacoesResultado.status === "rejected" });
      setCarregando(false);
  }, []);

  useEffect(() => {
    async function carregarDashboardInicial() {
      await carregarDashboard();
    }

    carregarDashboardInicial();
  }, [carregarDashboard]);

  const receitaPrevista = useMemo(
    () => alunos.reduce((total, aluno) => total + Number(aluno.valor || 0), 0),
    [alunos]
  );

  const receitaRecebida = useMemo(
    () =>
      pagamentos.reduce(
        (total, pagamento) => total + Number(pagamento.valor || 0),
        0
      ),
    [pagamentos]
  );

  const planosPorId = useMemo(
    () => new Map(planos.map((plano) => [plano.id, plano])),
    [planos]
  );

  const pagamentosPorAluno = useMemo(() => {
    const mapa = new Map();

    pagamentos.forEach((pagamento) => {
      const pagamentosAluno = mapa.get(pagamento.alunoId) || [];
      pagamentosAluno.push(pagamento);
      mapa.set(pagamento.alunoId, pagamentosAluno);
    });

    return mapa;
  }, [pagamentos]);

  const pagamentosAtuaisPorAluno = useMemo(
    () => new Map(alunos.map(aluno => [
      aluno.id,
      filtrarPagamentosContratoAtual(
        aluno,
        pagamentosPorAluno.get(aluno.id) || [],
        contratos.filter(contrato => contrato.alunoId === aluno.id)
      ),
    ])),
    [alunos, contratos, pagamentosPorAluno]
  );

  const receitaPendente = useMemo(
    () =>
      alunos.reduce((total, aluno) => {
        const pagamentosContratoAtual = pagamentosAtuaisPorAluno.get(aluno.id) || [];
        const totalRecebidoContratoAtual = pagamentosContratoAtual.reduce(
          (subtotal, pagamento) => subtotal + Number(pagamento.valor || 0),
          0
        );

        return total + Math.max(Number(aluno.valor || 0) - totalRecebidoContratoAtual, 0);
      }, 0),
    [alunos, pagamentosAtuaisPorAluno]
  );

  const statusPorAluno = useMemo(
    () =>
      new Map(
        alunos.map((aluno) => [
          aluno.id,
          calcularStatusDashboard(
            aluno,
            pagamentosAtuaisPorAluno.get(aluno.id) || [],
            planosPorId.get(aluno.plano)
          ),
        ])
      ),
    [alunos, pagamentosAtuaisPorAluno, planosPorId]
  );

  const alunosOperacionais = useMemo(
    () => alunos.filter(acompanhamentoEstaOperacional),
    [alunos]
  );

  const contratosVencendo = useMemo(
    () =>
      alunosOperacionais.filter((aluno) => statusPorAluno.get(aluno.id)?.contrato?.vencendo)
        .length,
    [alunosOperacionais, statusPorAluno]
  );

  const parcelasVencendo = useMemo(
    () =>
      alunos.filter((aluno) => {
        const parcela = statusPorAluno.get(aluno.id)?.parcela;
        return parcela?.vencendo || parcela?.vencido;
      }).length,
    [alunos, statusPorAluno]
  );

  const alunosVencidos = useMemo(
    () =>
      alunosOperacionais.filter((aluno) =>
        statusPorAluno.get(aluno.id)?.contrato?.vencido ||
          statusEstaVencido(statusPorAluno.get(aluno.id)?.contrato?.status)
      ).length,
    [alunosOperacionais, statusPorAluno]
  );

  const alunosAtivosCheckin = useMemo(
    () =>
      alunosOperacionais
        .map(normalizarAluno)
        .filter(
          (aluno) =>
            !statusPorAluno.get(aluno.id)?.contrato?.vencido
        ),
    [alunosOperacionais, statusPorAluno]
  );

  const receitaMensal = useMemo(() => gerarReceitaMensal(pagamentos), [pagamentos]);
  const resumoReceitaMensal = useMemo(
    () => gerarResumoReceitaMensal(receitaMensal),
    [receitaMensal]
  );
  const maiorReceitaMensal = Math.max(
    ...receitaMensal.map((mes) => mes.total),
    0
  );

  const sinaisFitness = useMemo(
    () =>
      montarSinaisFitness({
        alunos: alunosOperacionais,
        avaliacoes,
        statusPorAluno,
        treinos,
      }),
    [alunosOperacionais, avaliacoes, statusPorAluno, treinos]
  );

  const alunosComAtencaoCobranca = useMemo(
    () =>
      alunos.map((aluno) => ({
        ...aluno,
        atencaoCobranca: statusPorAluno.get(aluno.id),
      })),
    [alunos, statusPorAluno]
  );

  const coachAttentionQueue = useMemo(
    () =>
      buildCoachAttentionQueue({
        students: alunosComAtencaoCobranca,
        workouts: treinos,
        excludedSignalTypes: ["STUDENT_ACCESS_ATTENTION"],
        acknowledgedItemIds: acknowledgedCoachAttentionItemIds,
        limit: Math.max(alunosComAtencaoCobranca.length, 5),
      }),
    [acknowledgedCoachAttentionItemIds, alunosComAtencaoCobranca, treinos]
  );

  const coachAttentionQueueStats = useMemo(
    () => getCoachAttentionQueueStats(coachAttentionQueue),
    [coachAttentionQueue]
  );

  const onboardingStatus = useMemo(
    () => ({
      temPlano: planos.length > 0,
      temAluno: alunos.length > 0,
      temPagamento: pagamentos.length > 0,
    }),
    [alunos.length, pagamentos.length, planos.length]
  );

  const metricas = useMemo(
    () => [
      {
        titulo: "Alunos ativos",
        valor: carregando ? "..." : alunosOperacionais.length,
        legenda: "Em acompanhamento",
        tipo: "alunos",
        prioritaria: true,
        acao: {
          label: "Ver alunos",
          to: "/alunos?origem=dashboard",
          ariaLabel: "Ver lista de alunos cadastrados",
        },
      },
      {
        titulo: "Receita Prevista",
        valor: carregando ? "..." : formatarMoeda(receitaPrevista),
        legenda: "Contratos atuais cadastrados",
        contexto: "Soma do valor vigente de cada aluno.",
        tipo: "prevista",
        prioritaria: false,
      },
      {
        titulo: "Receita Recebida",
        valor: carregando ? "..." : formatarMoeda(receitaRecebida),
        legenda: "Histórico carregado de pagamentos",
        contexto: "Inclui recebimentos confirmados registrados.",
        tipo: "recebida",
        prioritaria: false,
        destaque: "#16a34a",
      },
      {
        titulo: "Receita Pendente",
        valor: carregando ? "..." : formatarMoeda(receitaPendente),
        legenda: "Em aberto nos contratos atuais",
        contexto: "Desconta pagamentos vinculados ao contrato vigente.",
        tipo: "pendente",
        prioritaria: true,
        destaque: "#dc2626",
        acao: {
          label: "Revisar financeiro",
          to: "/financeiro?pagamento=pendentes",
          ariaLabel: "Abrir financeiro para revisar pagamentos pendentes",
        },
      },
      {
        titulo: "Contratos vencendo",
        valor: carregando ? "..." : contratosVencendo,
        legenda: "Próximos do vencimento",
        tipo: "vencendo",
        prioritaria: true,
        destaque: "#f59e0b",
        acao: {
          label: "Ver contratos",
          to: "/alunos?status=Vencendo&origem=dashboard",
          ariaLabel: "Ver alunos com contrato próximo do vencimento",
        },
      },
      {
        titulo: "Parcelas vencendo",
        valor: carregando ? "..." : parcelasVencendo,
        legenda: "Parcelas em alerta de cobrança",
        tipo: "vencendo",
        prioritaria: true,
        destaque: "#f97316",
        acao: {
          label: "Ver parcelas",
          to: "/alunos?status=Vencendo%20parcela&origem=dashboard",
          ariaLabel: "Ver alunos com parcela próxima do vencimento",
        },
      },
      {
        titulo: "Alunos Vencidos",
        valor: carregando ? "..." : alunosVencidos,
        legenda: "Necessitam atenção",
        tipo: "atrasados",
        prioritaria: false,
        destaque: "#dc2626",
        acao: {
          label: "Ver vencidos",
          to: "/alunos?status=Vencido&origem=dashboard",
          ariaLabel: "Ver alunos vencidos",
        },
      },
    ],
    [
      alunosVencidos,
      alunosOperacionais.length,
      contratosVencendo,
      carregando,
      parcelasVencendo,
      receitaPendente,
      receitaPrevista,
      receitaRecebida,
    ]
  );

  function abrirModalCheckin() {
    setModalCheckinAberto(true);
  }

  function fecharModalCheckin() {
    setModalCheckinAberto(false);
  }

  function toggleCoachAttentionAcknowledgement(itemId) {
    setAcknowledgedCoachAttentionItemIds((current) => {
      const next = new Set(current);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  return {
    alunos,
    pagamentos,
    errosFontes,
    treinos,
    avaliacoes,
    alunosAtivosCheckin,
    carregando,
    coachAttentionQueue,
    coachAttentionQueueStats,
    erro,
    maiorReceitaMensal,
    metricas,
    modalCheckinAberto,
    onboardingStatus,
    receitaMensal,
    recarregarDashboard: carregarDashboard,
    resumoReceitaMensal,
    sinaisFitness,
    toggleCoachAttentionAcknowledgement,
    avisoSinais,
    abrirModalCheckin,
    fecharModalCheckin,
  };
}

function calcularStatusDashboard(aluno, pagamentosAluno, plano) {
  return montarAtencaoCobranca({
    aluno,
    plano,
    pagamentos: pagamentosAluno,
  });
}

export function gerarReceitaMensal(pagamentos) {
  const hoje = new Date();

  const meses = Array.from({ length: 6 }, (_, index) => {
    const data = new Date(hoje.getFullYear(), hoje.getMonth() - (5 - index), 1);
    const chave = data.toISOString().slice(0, 7);
    const rotulo = data.toLocaleDateString("pt-BR", {
      month: "short",
      year: "2-digit",
    });

    return {
      chave,
      rotulo: rotulo.replace(".", ""),
      total: 0,
    };
  });

  const indicePorMes = new Map(meses.map((mes, index) => [mes.chave, index]));

  pagamentos.forEach((pagamento) => {
    if (!pagamento.dataPagamento) return;

    const chave = pagamento.dataPagamento.slice(0, 7);
    const indice = indicePorMes.get(chave);

    if (indice === undefined) return;

    meses[indice].total += Number(pagamento.valor || 0);
  });

  return meses;
}
