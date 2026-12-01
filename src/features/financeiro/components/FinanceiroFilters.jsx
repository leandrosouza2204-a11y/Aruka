function FinanceiroFilters({
  busca,
  contadoresAcompanhamento,
  filtroPagamento,
  filtroStatus,
  onAcompanhamentoViewChange,
  onBuscaChange,
  onFiltroPagamentoChange,
  onFiltroStatusChange,
  onLimpar,
  styles,
  visaoAcompanhamento,
}) {
  return (
    <section className="app-card financeiro-payments-filters" style={styles.filtrosCard}>
      <div>
        <h2 style={styles.secaoTitulo}>Controle de Pagamentos</h2>
        <p style={styles.secaoLegenda}>
          Registre pagamentos com data, valor, forma e parcela.
        </p>
        <p className="app-muted" style={styles.secaoAjuda}>
          Use os filtros para separar recebidos e pendentes no ciclo atual.
          Renovar plano deve ser usado quando o aluno iniciar um novo ciclo de
          acompanhamento.
        </p>
      </div>

      <div className="financeiro-payment-views" style={styles.segmentedControl} role="group" aria-label="Visão de acompanhamento">
        <button
          type="button"
          aria-pressed={visaoAcompanhamento === "em_acompanhamento"}
          onClick={() => onAcompanhamentoViewChange("em_acompanhamento")}
          style={{
            ...styles.segmentedButton,
            ...(visaoAcompanhamento === "em_acompanhamento" ? styles.segmentedButtonActive : {}),
          }}
        >
          Em acompanhamento ({contadoresAcompanhamento.emAcompanhamento})
        </button>
        <button
          type="button"
          aria-pressed={visaoAcompanhamento === "encerrados"}
          onClick={() => onAcompanhamentoViewChange("encerrados")}
          style={{
            ...styles.segmentedButton,
            ...(visaoAcompanhamento === "encerrados" ? styles.segmentedButtonActive : {}),
          }}
        >
          Encerrados ({contadoresAcompanhamento.encerrados})
        </button>
      </div>

      <div className="app-filter-grid financeiro-filtros" style={styles.filtros}>
        <input
          aria-label="Buscar por aluno"
          placeholder="Buscar por aluno"
          value={busca}
          onChange={(e) => onBuscaChange(e.target.value)}
          style={styles.campo}
        />

        <select
          aria-label="Filtrar pagamentos por status"
          value={filtroStatus}
          onChange={(e) => onFiltroStatusChange(e.target.value)}
          style={styles.campo}
        >
          <option value="todos">Todos os status</option>
          <option value="Ativo">Ativo</option>
          <option value="Vencendo">Vencendo</option>
          <option value="Aguardando renovação">Aguardando renovação</option>
          <option value="Não renovado">Não renovado</option>
          <option value="Encerrado">Encerrado</option>
        </select>

        <select
          aria-label="Filtrar pagamentos por situação"
          value={filtroPagamento}
          onChange={(e) => onFiltroPagamentoChange(e.target.value)}
          style={styles.campo}
        >
          <option value="todos">Todos os pagamentos</option>
          <option value="recebidos">Recebidos no ciclo</option>
          <option value="pendentes">Pendentes no ciclo</option>
        </select>

        <button onClick={onLimpar} style={styles.botaoNeutro}>
          Limpar
        </button>
      </div>
    </section>
  );
}

export default FinanceiroFilters;
