import { formatarMoeda } from "../../../data/alunosUtils";
import { financialSummaryValue } from "../utils/summaryState";

function FinanceiroCards({ resumo, styles, carregando = false, erroCarregamento = false }) {
  const mostrar = (valor) => financialSummaryValue(valor, { loading: carregando, loadError: erroCarregamento });
  return (
    <div className="financeiro-summary-grid" style={styles.cardsGrid} role="group" aria-label="Indicadores financeiros" aria-busy={carregando}>
      <Card
        descricao="Considera alunos ativos e seus planos no ciclo atual."
        titulo="Receita Prevista"
        valor={mostrar(formatarMoeda(resumo.receitaPrevista))}
        styles={styles}
      />
      <Card
        descricao="Considera pagamentos confirmados no ciclo atual."
        titulo="Receita Recebida"
        valor={mostrar(formatarMoeda(resumo.receitaRecebida))}
        styles={styles}
      />
      <Card
        descricao="Valores do ciclo atual ainda não registrados como recebidos."
        titulo="Receita Pendente"
        valor={mostrar(formatarMoeda(resumo.receitaPendente))}
        styles={styles}
      />
      <Card
        descricao="Alunos com acompanhamento ativo no período."
        titulo="Alunos Ativos"
        valor={mostrar(resumo.alunosAtivos)}
        styles={styles}
      />
      <Card
        descricao="Alunos com pagamento em atraso no ciclo atual."
        titulo="Alunos Vencidos"
        valor={mostrar(resumo.alunosVencidos)}
        destaque="#dc2626"
        styles={styles}
      />
    </div>
  );
}

function Card({ titulo, valor, descricao, destaque, styles }) {
  return (
    <div className={`financeiro-summary-card${destaque ? " has-alert" : ""}`} style={styles.card}>
      <h3>{titulo}</h3>
      <p className="financeiro-summary-value" style={{ ...styles.numeroCard, color: destaque || "#111827" }}>{valor}</p>
      <p className="app-muted" style={styles.cardDescricao}>{descricao}</p>
    </div>
  );
}

export default FinanceiroCards;
