import test from "node:test";
import assert from "node:assert/strict";
import { calcularSituacaoParcelamento } from "./parcelamento.js";

test("parcelas pagas e pagamento integral respeitam o valor do contrato", () => {
  const aluno = { valor: 659.40, inicio: "2026-07-12" };
  const build = (pagamentos) => calcularSituacaoParcelamento({ aluno, totalParcelas: 6, pagamentos });
  const parcelas = Array.from({ length: 6 }, (_, i) => ({ parcela: i + 1, valor: 109.90 }));
  assert.equal(build(parcelas.slice(0, 1)).proximaParcela, 2);
  assert.equal(build(parcelas.slice(0, 5)).proximaParcela, 6);
  assert.equal(build(parcelas).quitado, true);
  assert.equal(build([{ parcela: 1, valor: 659.40 }]).quitado, true);
  assert.equal(build([]).quitado, false);
});

test("saldo de centavos não é quitado ao registrar todas as parcelas", () => {
  const aluno = { valor: 100, inicio: "2026-07-12" };
  const pagamentos = [1, 2, 3].map(parcela => ({ parcela, valor: 33.33 }));
  const situacao = calcularSituacaoParcelamento({ aluno, totalParcelas: 3, pagamentos });
  assert.equal(situacao.quitado, false);
  assert.equal(situacao.proximaParcela, 3);
  pagamentos.push({ parcela: 3, valor: 0.01 });
  assert.equal(calcularSituacaoParcelamento({ aluno, totalParcelas: 3, pagamentos }).quitado, true);
});

test("seis parcelas mantêm a próxima cobrança e o saldo em cada etapa", () => {
  const aluno = { valor: 659.40, inicio: "2026-07-12" };
  const pagamentos = [];
  for (let i = 1; i <= 6; i += 1) {
    pagamentos.push({ parcela: i, valor: 109.90 });
    const situacao = calcularSituacaoParcelamento({ aluno, totalParcelas: 6, pagamentos });
    const recebidoCentavos = pagamentos.reduce((sum, p) => sum + Math.round(p.valor * 100), 0);
    assert.equal(recebidoCentavos, 10990 * i);
    assert.equal(65940 - recebidoCentavos, 65940 - 10990 * i);
    assert.equal(situacao.proximaParcela, i === 6 ? null : i + 1);
    assert.equal(situacao.proximoVencimento, i === 6 ? "" : `2026-${String(7 + i).padStart(2, "0")}-12`);
    assert.equal(situacao.quitado, i === 6);
  }
});
