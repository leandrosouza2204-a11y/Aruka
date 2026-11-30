export function montarAlertasConsultoria({
  alunosVencidos,
  alunosVencendo,
  parcelasVencendo = 0,
  receitaPendente,
}) {
  const alertas = [];

  if (alunosVencidos > 0) {
    alertas.push({
      titulo: "Regularizar alunos vencidos",
      texto: "Priorize contato e renegociação para evitar perda de acompanhamento.",
      rotulo: "Atenção",
      tom: "danger",
      acao: {
        label: "Ver vencidos",
        to: "/alunos?status=Vencido&origem=dashboard",
        ariaLabel: "Ver alunos filtrados por status vencido",
      },
    });
  }

  if (alunosVencendo > 0) {
    alertas.push({
      titulo: "Enviar lembretes de contrato",
      texto: "Há contratos próximos do vencimento que podem ser tratados com antecedência.",
      rotulo: "Agenda",
      tom: "warning",
      acao: {
        label: "Ver contratos",
        to: "/alunos?status=Vencendo&origem=dashboard",
        ariaLabel: "Ver alunos filtrados por contrato vencendo",
      },
    });
  }

  if (parcelasVencendo > 0) {
    alertas.push({
      titulo: "Cobrar parcelas em alerta",
      texto: "Há parcelas próximas do vencimento ou vencidas que precisam de contato financeiro.",
      rotulo: "Cobrança",
      tom: "warning",
      acao: {
        label: "Ver parcelas",
        to: "/alunos?status=Vencendo%20parcela&origem=dashboard",
        ariaLabel: "Ver alunos filtrados por parcela vencendo",
      },
    });
  }

  if (receitaPendente > 0) {
    alertas.push({
      titulo: "Revisar pagamentos pendentes",
      texto: "Confira o financeiro e registre recebimentos já confirmados.",
      rotulo: "Financeiro",
      tom: "info",
      acao: {
        label: "Ver pendentes",
        to: "/financeiro?pagamento=pendentes",
        ariaLabel: "Abrir financeiro para revisar pagamentos pendentes",
      },
    });
  }

  return alertas;
}

function formatarMoeda(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function statusEstaVencido(status) {
  if (typeof status === "object" && status !== null) {
    return Boolean(status.vencido);
  }

  return ["Vencido", "Parcela vencida", "Atrasado", "Parcela atrasada"].includes(status);
}

export function gerarResumoReceitaMensal(receitaMensal) {
  const mesesComReceita = receitaMensal.filter((mes) => mes.total > 0);
  const total = receitaMensal.reduce((soma, mes) => soma + mes.total, 0);
  const melhorMes = receitaMensal.reduce(
    (maior, mes) => (mes.total > maior.total ? mes : maior),
    receitaMensal[0] || { rotulo: "", total: 0 }
  );
  const primeiroMes = receitaMensal[0]?.rotulo || "";
  const ultimoMes = receitaMensal[receitaMensal.length - 1]?.rotulo || "";

  return {
    periodo: primeiroMes && ultimoMes ? `${primeiroMes} a ${ultimoMes}` : "",
    total,
    melhorMes,
    mesesSemReceita: receitaMensal.length - mesesComReceita.length,
    linhas: receitaMensal.map((mes) => ({
      ...mes,
      valorFormatado: formatarMoeda(mes.total),
    })),
  };
}

export function montarSinaisFitness({ alunos, avaliacoes, statusPorAluno, treinos }) {
  const alunosElegiveis = alunos.filter(
    (aluno) => !statusEstaVencido(statusPorAluno.get(aluno.id))
  );
  const treinosAtivosPorAluno = new Set(
    treinos
      .filter((treino) => (treino.status || "Ativo") === "Ativo")
      .map((treino) => treino.alunoId)
      .filter(Boolean)
  );
  const avaliacoesPorAluno = new Set(
    avaliacoes.map((avaliacao) => avaliacao.alunoId).filter(Boolean)
  );
  const hoje = new Date().toISOString().slice(0, 10);
  const treinosParaRevisar = treinos.filter(
    (treino) => treino.dataRevisao && treino.dataRevisao <= hoje
  );

  return [
    {
      titulo: "Sem treino ativo",
      valor: alunosElegiveis.filter((aluno) => !treinosAtivosPorAluno.has(aluno.id))
        .length,
      texto: "Acompanhamentos não encerrados, sem cobrança vencida e sem ficha com status ativo.",
      modulo: "Treinos",
      to: "/treinos",
    },
    {
      titulo: "Treinos a revisar",
      valor: treinosParaRevisar.length,
      texto: "Fichas com data de revisão vencida ou para hoje.",
      modulo: "Treinos",
      to: "/treinos",
    },
    {
      titulo: "Sem avaliação",
      valor: alunosElegiveis.filter((aluno) => !avaliacoesPorAluno.has(aluno.id)).length,
      texto: "Acompanhamentos não encerrados e sem cobrança vencida, sem avaliação física registrada.",
      modulo: "Avaliações",
      to: "/avaliacoes",
    },
  ];
}
