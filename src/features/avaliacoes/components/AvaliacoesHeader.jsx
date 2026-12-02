import PageHero from "../../../components/PageHero";

function AvaliacoesHeader({
  abaAtiva,
  children,
  quantidadeAnamneses,
  quantidadeAvaliacoes,
  quantidadeExibida,
  onAbaChange,
  onNovaAvaliacao,
  onNovaAnamnese,
  styles,
}) {
  return (
    <>
      <PageHero
        variant="operational"
        eyebrow="AVALIAÇÕES"
        title="Avaliações e anamneses"
        description="Acompanhe medidas, composição corporal e o histórico de seus alunos."
        meta={`${quantidadeExibida} ${quantidadeExibida === 1 ? "registro exibido" : "registros exibidos"}`}
        actions={
          <>
            <button
              className={`app-button app-button-${abaAtiva === "avaliacoes" ? "primary" : "secondary"}`}
              onClick={onNovaAvaliacao}
              style={abaAtiva === "avaliacoes" ? styles.botaoPrimario : styles.botaoSecundario}
              type="button"
              data-testid="avaliacoes-create-assessment"
            >
              + Nova avaliação
            </button>
            <button
              className={`app-button app-button-${abaAtiva === "anamneses" ? "primary" : "secondary"}`}
              onClick={onNovaAnamnese}
              style={abaAtiva === "anamneses" ? styles.botaoPrimario : styles.botaoSecundario}
              type="button"
              data-testid="avaliacoes-create-anamnese"
            >
              + Nova anamnese
            </button>
          </>
        }
      />

      <section className="avaliacoes-list-card app-card" style={styles.listaCard}>
        <div className="avaliacoes-tabs" role="group" aria-label="Tipo de registro" style={styles.tabs}>
          <button
            type="button"
            aria-pressed={abaAtiva === "avaliacoes"}
            data-testid="avaliacoes-tab-assessments"
            onClick={() => onAbaChange("avaliacoes")}
            style={{
              ...styles.tabButton,
              ...(abaAtiva === "avaliacoes" ? styles.tabButtonActive : {}),
            }}
          >
            Avaliações físicas ({quantidadeAvaliacoes})
          </button>
          <button
            type="button"
            aria-pressed={abaAtiva === "anamneses"}
            data-testid="avaliacoes-tab-anamneses"
            onClick={() => onAbaChange("anamneses")}
            style={{
              ...styles.tabButton,
              ...(abaAtiva === "anamneses" ? styles.tabButtonActive : {}),
            }}
          >
            Anamneses ({quantidadeAnamneses})
          </button>
        </div>

        {children}
      </section>
    </>
  );
}

export default AvaliacoesHeader;
