export function filtrarPagamentosContratoAtual(aluno = {}, pagamentos = [], contratos = []) {
  if (!aluno.inicio && !aluno.vencimento) return pagamentos;

  const atual = contratos.find(contrato => contrato.status === "ativo" && contrato.inicio === aluno.inicio);
  const anteriores = contratos.filter(contrato => contrato !== atual);
  const vencimentosAtuais = [aluno.vencimento, atual?.vencimento].filter(Boolean);

  return pagamentos.filter(pagamento => {
    if (pagamento.vencimentoNovo && vencimentosAtuais.length) {
      if (!vencimentosAtuais.includes(pagamento.vencimentoNovo)) return false;

      const outrosCiclos = anteriores.filter(contrato => contrato.vencimento === pagamento.vencimentoNovo);
      if (!outrosCiclos.length) return true;

      // A mesma data pode identificar mais de um ciclo. A data da parcela,
      // quando anterior ao novo início, prevalece sobre a data do lançamento.
      if (pagamento.vencimentoParcela && pagamento.vencimentoParcela < aluno.inicio) return false;
      const criadoNoCiclo = Date.parse(pagamento.createdAt) >= Date.parse(atual?.createdAt);
      return criadoNoCiclo && pagamento.dataPagamento >= aluno.inicio;
    }

    // Registros antigos sem vencimento do plano ainda podem ter competência
    // na parcela. Se ela existir, a data de pagamento não substitui esse vínculo.
    const competencia = pagamento.vencimentoParcela || pagamento.dataPagamento;
    if (!competencia || !aluno.inicio || competencia < aluno.inicio) return false;
    if (aluno.vencimento && competencia > aluno.vencimento) return false;
    return true;
  });
}
