import test from "node:test";
import assert from "node:assert/strict";
import { filtrarPagamentosContratoAtual } from "./contractPayments.js";

const aluno = { inicio: "2026-07-12", vencimento: "2027-01-12" };
const anterior = { status: "renovado", inicio: "2026-01-12", vencimento: "2026-07-12" };
const atual = { status: "ativo", ...aluno, createdAt: "2026-07-12T14:00:00Z" };
const pagamentoAnterior = { vencimentoNovo: anterior.vencimento, dataPagamento: aluno.inicio };

test("conserva só a primeira parcela do novo ciclo quando houve recebimento anterior no mesmo dia", () => {
  const primeira = { vencimentoNovo: atual.vencimento, dataPagamento: aluno.inicio, vencimentoParcela: aluno.inicio };
  assert.deepEqual(filtrarPagamentosContratoAtual(aluno, [pagamentoAnterior], [atual, anterior]), []);
  assert.deepEqual(filtrarPagamentosContratoAtual(aluno, [pagamentoAnterior, primeira], [atual, anterior]), [primeira]);
  assert.deepEqual(filtrarPagamentosContratoAtual(aluno, [pagamentoAnterior]), []);
});

test("preserva pagamentos antecipados ou atrasados com vencimento inequívoco", () => {
  const antecipado = { vencimentoNovo: atual.vencimento, dataPagamento: "2026-07-10" };
  const atrasado = { vencimentoNovo: atual.vencimento, dataPagamento: "2027-01-18" };
  const atrasadoDoAnterior = { ...pagamentoAnterior, dataPagamento: "2026-07-18" };
  assert.deepEqual(filtrarPagamentosContratoAtual(aluno, [antecipado, atrasadoDoAnterior, atrasado], [atual, anterior]), [antecipado, atrasado]);
});

test("preserva o vencimento original do contrato ativo quando só a projeção do aluno mudou", () => {
  const editado = { ...aluno, vencimento: "2027-01-20" };
  const original = { vencimentoNovo: atual.vencimento, dataPagamento: aluno.inicio };
  const novo = { vencimentoNovo: editado.vencimento, dataPagamento: "2026-08-02" };
  assert.deepEqual(filtrarPagamentosContratoAtual(editado, [original, novo, pagamentoAnterior], [atual, anterior]), [original, novo]);
  assert.deepEqual(filtrarPagamentosContratoAtual(editado, [original], [{ ...atual, inicio: "2026-04-12" }]), []);
});

test("vencimento coincidente não transfere quitação anterior ou lançamento ambíguo", () => {
  const anteriorCoincidente = { ...anterior, vencimento: atual.vencimento };
  const registro = { vencimentoNovo: atual.vencimento, dataPagamento: aluno.inicio };
  const anteriorNoDia = { ...registro, createdAt: "2026-07-12T13:55:00Z" };
  const primeira = { ...registro, createdAt: atual.createdAt, vencimentoParcela: aluno.inicio };
  const atrasoAnterior = { ...registro, createdAt: "2026-07-12T15:30:00Z", vencimentoParcela: "2026-07-10" };
  assert.deepEqual(
    filtrarPagamentosContratoAtual(aluno, [registro, anteriorNoDia, primeira, atrasoAnterior], [atual, anteriorCoincidente]),
    [primeira],
  );
});

test("registros legados sem vencimento do contrato usam a competência da parcela ou a data de pagamento", () => {
  const aberto = { ...aluno, vencimento: "" };
  const comParcela = { vencimentoParcela: aluno.inicio, dataPagamento: "2026-07-10" };
  const avulso = { dataPagamento: "2026-08-10" };
  const anteriorAtrasado = { vencimentoParcela: "2026-07-10", dataPagamento: "2026-07-20" };
  assert.deepEqual(filtrarPagamentosContratoAtual(aluno, [comParcela, anteriorAtrasado, avulso]), [comParcela, avulso]);
  assert.deepEqual(filtrarPagamentosContratoAtual(aberto, [avulso]), [avulso]);
});
