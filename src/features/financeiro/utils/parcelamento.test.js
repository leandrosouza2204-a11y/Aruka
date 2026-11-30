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
