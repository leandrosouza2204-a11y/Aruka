function AlunosFilters({
  busca,
  filtroPlano,
  filtroStatus,
  onBuscaChange,
  onFiltroPlanoChange,
  onFiltroStatusChange,
  onLimpar,
  planos,
  styles,
}) {
  return (
    <div className="app-filter-grid alunos-filtros" style={styles.filtros}>
      <input
        className="app-input"
        data-testid="alunos-search"
        aria-label="Buscar por nome"
        placeholder="Buscar por nome"
        value={busca}
        onChange={(e) => onBuscaChange(e.target.value)}
        style={{ ...styles.campo, ...styles.campoFiltro }}
      />

      <select
        className="app-select"
        data-testid="alunos-status-filter"
        aria-label="Filtrar alunos por status"
        value={filtroStatus}
        onChange={(e) => onFiltroStatusChange(e.target.value)}
        style={{ ...styles.campo, ...styles.campoFiltro }}
      >
        <option value="todos">Todos os status</option>
        <option value="Ativo">Ativo</option>
        <option value="Vencendo">Vencendo</option>
        <option value="Vencendo parcela">Vencendo parcela</option>
        <option value="Vencido">Vencido</option>
        <option value="Parcela vencida">Parcela vencida</option>
        <option value="Encerrado">Encerrado</option>
      </select>

      <select
        className="app-select"
        data-testid="alunos-plan-filter"
        aria-label="Filtrar alunos por plano"
        value={filtroPlano}
        onChange={(e) => onFiltroPlanoChange(e.target.value)}
        style={{ ...styles.campo, ...styles.campoFiltro }}
      >
        <option value="todos">Todos os planos</option>
        {planos.map((plano) => (
          <option key={plano.id} value={plano.id}>
            {plano.nome}
          </option>
        ))}
      </select>

      <button className="app-button app-button-neutral" onClick={onLimpar} style={styles.botaoSecundario}>
        Limpar
      </button>
    </div>
  );
}

export default AlunosFilters;
