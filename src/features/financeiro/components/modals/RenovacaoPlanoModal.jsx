import { formatarData, formatarMoeda } from "../../../../data/alunosUtils";
import ModalBase from "./ModalBase";
import ResumoItem from "./ResumoItem";

function RenovacaoPlanoModal({
  registro,
  planos,
  form,
  dadosCalculados,
  atualizando,
  onChange,
  onClose,
  onSave,
  styles,
}) {
  function atualizar(campo, valor) {
    onChange({ ...form, [campo]: valor });
  }

  const planoAtual = registro.plano;
  const novoPlano = planos.find((plano) => plano.id === form.novoPlanoId);
  const novoPlanoPermitePagamento = Number(novoPlano?.valor || 0) > 0;
  const total = Number(novoPlano?.valor || 0);
  const quantidade = novoPlano?.permiteParcelamento ? Number(novoPlano.quantidadeParcelas || 1) : 1;
  const primeira = quantidade > 1 ? Number(novoPlano?.valorParcela || (total / quantidade).toFixed(2)) : total;
  const recebido = form.modoPagamento === "integral" ? total : form.modoPagamento === "primeira" ? primeira : 0;

  return (
    <ModalBase
      onClose={onClose}
      styles={styles}
      size="lg"
      contentClassName="renovacao-plano-modal"
    >
      <div className="financeiro-modal-topo" style={styles.modalTopo}>
        <div>
          <h2 style={styles.modalTitulo}>Renovar plano</h2>
          <p style={styles.secaoLegenda}>
            Confirme o contrato e o pagamento efetivamente recebido.
          </p>
        </div>
        <button onClick={onClose} style={styles.botaoNeutro}>Fechar</button>
      </div>

      <div className="renovacao-modal-scroll">
        <div className="renovacao-modal-grid" style={styles.modalGrid}>
          <ResumoItem label="Aluno" valor={registro.aluno.nome} styles={styles} />
          <ResumoItem label="Plano atual" valor={planoAtual?.nome || registro.nomePlano} styles={styles} />
          <ResumoItem label="Vencimento atual" valor={formatarData(registro.aluno.vencimento)} styles={styles} />

          <label className="renovacao-modal-field-wide" style={styles.campoGrupo}>
            <span style={styles.labelCampo}>Novo plano</span>
            <select
              value={form.novoPlanoId}
              onChange={(e) => {
                onChange({
                  ...form,
                  novoPlanoId: e.target.value,
                  modoPagamento: "nenhum",
                });
              }}
              style={styles.campo}
            >
              {planos.map((plano) => (
                <option key={plano.id} value={plano.id}>
                  {plano.nome}
                </option>
              ))}
            </select>
          </label>

          <label style={styles.campoGrupo}>
            <span style={styles.labelCampo}>Data de inicio da renovacao</span>
            <input
              type="date"
              value={form.dataInicio}
              onChange={(e) => atualizar("dataInicio", e.target.value)}
              style={styles.campo}
            />
          </label>

          <ResumoItem
            label="Novo vencimento calculado"
            valor={formatarData(dadosCalculados.novoVencimento)}
            styles={styles}
          />

          <ResumoItem
            label="Valor do novo plano"
            valor={formatarMoeda(dadosCalculados.valor || novoPlano?.valor || 0)}
            styles={styles}
          />
          <ResumoItem label="Quantidade de parcelas" valor={quantidade} styles={styles} />
          <ResumoItem label="Primeira parcela" valor={formatarMoeda(primeira)} styles={styles} />
          <ResumoItem label="Recebido agora" valor={formatarMoeda(recebido)} styles={styles} />
          <ResumoItem label="Saldo restante" valor={formatarMoeda(Math.max(0, total - recebido))} styles={styles} />

          {novoPlanoPermitePagamento ? (
            <>
              <label className="renovacao-modal-field-wide" style={{ ...styles.campoGrupo, justifyContent: "center" }}>
                <span style={styles.labelCampo}>Pagamento recebido agora</span>
                <select
                  value={form.modoPagamento}
                  onChange={(e) => atualizar("modoPagamento", e.target.value)}
                  style={styles.campo}
                >
                  <option value="nenhum">Nenhum pagamento</option>
                  {quantidade > 1 && <option value="primeira">Primeira parcela</option>}
                  <option value="integral">Pagamento integral</option>
                </select>
              </label>

              <label style={styles.campoGrupo}>
                <span style={styles.labelCampo}>Forma de pagamento</span>
                <select
                  value={form.formaPagamento}
                  onChange={(e) => atualizar("formaPagamento", e.target.value)}
                  style={styles.campo}
                  disabled={form.modoPagamento === "nenhum"}
                >
                  <option value="Pix">Pix</option>
                  <option value="Cartao">Cartao</option>
                  <option value="Dinheiro">Dinheiro</option>
                  <option value="Transferencia">Transferencia</option>
                  <option value="Boleto">Boleto</option>
                  <option value="Outro">Outro</option>
                </select>
              </label>
            </>
          ) : (
            <ResumoItem
              label="Cobranca"
              valor="Sem cobranca financeira"
              styles={styles}
            />
          )}

          <label style={{ ...styles.campoGrupo, gridColumn: "1 / -1" }}>
            <span style={styles.labelCampo}>Observacoes</span>
            <textarea
              rows="3"
              value={form.observacao}
              onChange={(e) => atualizar("observacao", e.target.value)}
              style={{ ...styles.campo, minHeight: "80px", resize: "vertical" }}
            />
          </label>
        </div>
      </div>

      <div className="financeiro-modal-footer renovacao-modal-footer" style={styles.rodapeModal}>
        <button onClick={onClose} style={styles.botaoNeutro}>Cancelar</button>
        <button onClick={onSave} style={styles.botaoReceber} disabled={atualizando}>
          {atualizando ? "Renovando..." : "Confirmar renovacao"}
        </button>
      </div>
    </ModalBase>
  );
}

export default RenovacaoPlanoModal;
