import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Dumbbell, UserRound, X } from "lucide-react";
import Sidebar from "../../../components/Sidebar";
import LoadingFallback from "../../../components/LoadingFallback";
import { useTreinosPage } from "../hooks/useTreinosPage";
import TreinosCards from "./TreinosCards";
import TreinoDetalhesModal from "./TreinoDetalhesModal";
import TreinosFilters from "./TreinosFilters";
import TreinosHeader from "./TreinosHeader";
import WorkoutLifecycleConfirmationModal from "./WorkoutLifecycleConfirmationModal";

const TreinoModal = lazy(() => import("../../../components/TreinoModal"));
const TreinoTemplatesModal = lazy(() => import("./TreinoTemplatesModal"));

function TreinosList() {
  const treinosPage = useTreinosPage();
  const [confirmacaoLifecycle, setConfirmacaoLifecycle] = useState(null);
  const [erroLifecycle, setErroLifecycle] = useState(null);
  const treinoSelecionadoId = treinosPage.treinoSelecionado?.id || "";
  const alternarTreino = (id) => {
    if (treinoSelecionadoId === id) {
      treinosPage.fecharDetalhes();
      return;
    }

    treinosPage.visualizarTreino(id);
  };
  const focarModelos = () => {
    document.getElementById("treinos-modelos-rapidos")?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  };
  const abrirConfirmacaoLifecycle = (action, treino) => {
    setErroLifecycle(null);
    setConfirmacaoLifecycle({ action, treino });
  };
  const fecharConfirmacaoLifecycle = () => {
    setErroLifecycle(null);
    setConfirmacaoLifecycle(null);
  };
  const revisarTreinoConfirmacao = () => {
    if (confirmacaoLifecycle?.treino) treinosPage.abrirEdicao(confirmacaoLifecycle.treino);
    fecharConfirmacaoLifecycle();
  };
  const confirmarLifecycle = async () => {
    if (!confirmacaoLifecycle) return;

    try {
      setErroLifecycle(null);
      if (confirmacaoLifecycle.action === "deliver") {
        await treinosPage.entregarTreino(confirmacaoLifecycle.treino);
      } else if (confirmacaoLifecycle.action === "complete") {
        await treinosPage.concluirTreino(confirmacaoLifecycle.treino);
      } else if (confirmacaoLifecycle.action === "archive") {
        await treinosPage.arquivarTreino(confirmacaoLifecycle.treino);
      }
      fecharConfirmacaoLifecycle();
    } catch (error) {
      setErroLifecycle(error);
    }
  };

  return (
    <div className="app-shell" style={{ display: "flex" }}>
      <Sidebar />

      <div
        className="treinos-page app-main page-container"
        data-testid="treinos-page"
        style={styles.conteudo}
      >
        <TreinosHeader
          quantidadeFiltrada={treinosPage.treinosFiltrados.length}
          quantidadeTotal={treinosPage.treinos.length}
          onNovoTreino={treinosPage.abrirNovoTreino}
          onGerarModelo={treinosPage.abrirBibliotecaModelos}
          styles={styles}
        />

        <TreinosContextoAluno
          contexto={treinosPage.contextoAluno}
          onCriarTreino={treinosPage.abrirNovoTreino}
          onLimparContexto={treinosPage.limparContextoAluno}
          styles={styles}
        />

        <section
          className="treinos-library-section"
          style={styles.librarySection}
          aria-busy={treinosPage.retryEmAndamento}
        >
          <div className="app-card-header" style={styles.libraryHeader}>
            <div>
              <span className="treinos-library-eyebrow" style={styles.libraryEyebrow}>Biblioteca</span>
              <h2 style={styles.libraryTitle}>Biblioteca de treinos</h2>
              <p style={styles.librarySubtitle}>
                Gerencie as rotinas criadas para seus alunos.
              </p>
            </div>
            <span className="treinos-library-counter" style={styles.libraryCounter}>
              {treinosPage.treinosFiltrados.length} rotinas
            </span>
          </div>

          <div className="treinos-filter-card" style={styles.filterCard}>
            <TreinosFilters
              busca={treinosPage.busca}
              filtroAluno={treinosPage.filtroAluno}
              filtroObjetivo={treinosPage.filtroObjetivo}
              filtroNivel={treinosPage.filtroNivel}
              filtroStatus={treinosPage.filtroStatus}
              opcoesFiltro={treinosPage.opcoesFiltro}
              onBuscaChange={treinosPage.setBusca}
              onFiltroAlunoChange={treinosPage.setFiltroAluno}
              onFiltroObjetivoChange={treinosPage.setFiltroObjetivo}
              onFiltroNivelChange={treinosPage.setFiltroNivel}
              onFiltroStatusChange={treinosPage.setFiltroStatus}
              onLimparFiltros={treinosPage.limparFiltros}
              styles={styles}
            />
          </div>

          {treinosPage.erro && (
            <TreinosErroBiblioteca
              erro={treinosPage.erro}
              onRetry={treinosPage.tentarCarregarNovamente}
              retryEmAndamento={treinosPage.retryEmAndamento}
              styles={styles}
            />
          )}

          {!(treinosPage.erro && !treinosPage.carregando && treinosPage.treinos.length === 0) && (
            <TreinosCards
              acaoTreino={treinosPage.acaoTreino}
              carregando={treinosPage.carregando}
              selectedId={treinoSelecionadoId}
              treinos={treinosPage.treinosFiltrados}
              onVisualizar={alternarTreino}
              onEditar={treinosPage.abrirEdicao}
              onLifecycleAction={abrirConfirmacaoLifecycle}
              alterandoEstadoTreinoId={treinosPage.alterandoEstadoTreinoId}
              entregandoTreinoId={treinosPage.entregandoTreinoId}
              lifecycleActionPending={confirmacaoLifecycle}
              alunoContextual={treinosPage.alunoContextual}
              onNovoTreino={treinosPage.abrirNovoTreino}
              onUsarModelo={focarModelos}
              styles={styles}
            />
          )}
        </section>

        <div className="treinos-detail-panel">
          <TreinoDetalhesModal
            treino={treinosPage.treinoSelecionado}
            workoutHistory={treinosPage.treinosDoAlunoSelecionado}
            alterandoEstadoTreinoId={treinosPage.alterandoEstadoTreinoId}
            entregandoTreinoId={treinosPage.entregandoTreinoId}
            onEnviarWhatsApp={treinosPage.copiarTreinoWhatsApp}
            onFechar={treinosPage.fecharDetalhes}
            onLifecycleAction={abrirConfirmacaoLifecycle}
            styles={styles}
          />
        </div>

        {!treinosPage.treinoSelecionado &&
          !treinosPage.carregando &&
          !(treinosPage.erro && treinosPage.treinos.length === 0) && (
          <section
            className="app-empty-state treinos-empty-card app-card"
            data-testid="treinos-empty-state"
            style={styles.semTreinoCard}
          >
            <div className="treino-library-icon" style={styles.semTreinoIcone}>
              <Dumbbell size={22} />
            </div>
            <div>
              <h2 style={styles.semTreinoTitulo}>Nenhum treino selecionado.</h2>
              <p className="app-muted" style={styles.semTreinoTexto}>
                Selecione uma rotina na biblioteca ou crie um novo treino para visualizar os detalhes.
              </p>
              <div style={styles.semTreinoAcoes}>
                <button className="app-button app-button-primary" onClick={treinosPage.abrirNovoTreino} style={styles.botaoPrimario}>
                  Novo treino
                </button>
                <button className="app-button app-button-secondary" onClick={focarModelos} style={styles.botaoSecundario}>
                  Usar modelo rápido
                </button>
              </div>
            </div>
          </section>
        )}

        {treinosPage.modalAberto && (
          <Suspense fallback={<LoadingFallback texto="Carregando editor de treino..." variant="modal" />}>
            <TreinoModal
              alunos={treinosPage.alunos}
              treino={treinosPage.treinoEditando || treinosPage.treinoBase}
              onClose={treinosPage.fecharModal}
              onSave={treinosPage.salvarTreino}
              onSaveTemplate={treinosPage.salvarModeloPessoal}
            />
          </Suspense>
        )}

        {treinosPage.modalModelosAberto && (
          <Suspense fallback={<LoadingFallback texto="Carregando biblioteca de treinos..." variant="modal" />}>
            <TreinoTemplatesModal
              alunos={treinosPage.alunos}
              alunoContextual={treinosPage.alunoContextual}
              carregandoModelos={treinosPage.carregandoModelos}
              erroModelos={treinosPage.erroModelos}
              modelosPessoais={treinosPage.modelosPessoais}
              onClose={treinosPage.fecharBibliotecaModelos}
              onDeleteCustom={treinosPage.removerModeloPessoal}
              onEditCustom={treinosPage.atualizarModeloPessoal}
              onSaveCustom={treinosPage.salvarModeloPessoal}
              onApply={treinosPage.aplicarModeloTreino}
              onGenerate={treinosPage.gerarTreinoBase}
            />
          </Suspense>
        )}
        {confirmacaoLifecycle && (
          <WorkoutLifecycleConfirmationModal
            action={confirmacaoLifecycle.action}
            error={erroLifecycle}
            loading={
              treinosPage.entregandoTreinoId === confirmacaoLifecycle.treino.id ||
              treinosPage.alterandoEstadoTreinoId === confirmacaoLifecycle.treino.id
            }
            treino={confirmacaoLifecycle.treino}
            onCancel={fecharConfirmacaoLifecycle}
            onConfirm={confirmarLifecycle}
            onReview={revisarTreinoConfirmacao}
          />
        )}
      </div>
    </div>
  );
}

function TreinosContextoAluno({ contexto, onCriarTreino, onLimparContexto, styles }) {
  if (contexto?.pendente) {
    return (
      <section
        className="app-alert"
        data-testid="treinos-context-loading"
        style={styles.contextoAluno}
        aria-live="polite"
      >
        Carregando contexto do aluno...
      </section>
    );
  }

  if (contexto?.invalido) {
    return (
      <section
        className="app-alert"
        data-testid="treinos-context-error"
        style={{ ...styles.contextoAluno, ...styles.contextoAlunoErro }}
      >
        <div style={styles.contextoAlunoTexto}>
          <strong>Aluno nao encontrado.</strong>
          <span>Confira o link recebido ou volte para a visao geral de treinos.</span>
        </div>
        <button
          type="button"
          className="app-button app-button-secondary"
          data-testid="treinos-context-clear"
          onClick={onLimparContexto}
          style={styles.botaoSecundario}
        >
          Ver todos os treinos
        </button>
      </section>
    );
  }

  if (!contexto?.temContexto) return null;

  return (
    <section
      className="app-alert"
      data-testid="treinos-context-banner"
      style={styles.contextoAluno}
      aria-labelledby="treinos-context-title"
    >
      <span data-testid="treinos-context-aluno" style={styles.contextoCompat} aria-hidden="true">
        Treinos contextualizados para {contexto.aluno.nome}.
      </span>
      <div style={styles.contextoAlunoTexto}>
        <span style={styles.contextoAlunoIcone} aria-hidden="true">
          <UserRound size={18} />
        </span>
        <div>
          <span id="treinos-context-title" style={styles.contextoAlunoLabel}>
            Treinos filtrados para
          </span>
          <strong data-testid="treinos-context-student-name" style={styles.contextoAlunoNome}>
            {contexto.aluno.nome}
          </strong>
        </div>
      </div>

      <div style={styles.contextoAlunoAcoes}>
        {contexto.returnTo && (
          <Link
            className="app-button app-button-secondary"
            data-testid="treinos-context-back"
            to={contexto.returnTo}
            style={styles.contextoLink}
          >
            <ArrowLeft size={15} />
            Voltar para o aluno
          </Link>
        )}
        <button
          type="button"
          className="app-button app-button-primary"
          data-testid="treinos-context-create"
          onClick={onCriarTreino}
          style={styles.botaoPrimario}
        >
          Criar treino para este aluno
        </button>
        <button
          type="button"
          className="app-button app-button-secondary"
          data-testid="treinos-context-clear"
          onClick={onLimparContexto}
          style={styles.contextoIconButton}
          aria-label="Ver todos os treinos"
          title="Ver todos os treinos"
        >
          <X size={15} />
        </button>
      </div>
    </section>
  );
}

function TreinosErroBiblioteca({ erro, onRetry, retryEmAndamento, styles }) {
  return (
    <div
      className="app-error treinos-library-error"
      data-testid="treinos-load-error"
      role="alert"
      aria-live="assertive"
      style={styles.libraryError}
    >
      <div style={styles.libraryErrorText}>
        <strong data-testid="treinos-load-error-title">{erro.title}</strong>
        <span data-testid="treinos-load-error-description">{erro.description}</span>
      </div>
      {erro.retryable && (
        <button
          type="button"
          className="app-button app-button-secondary"
          data-testid="treinos-retry-load"
          onClick={onRetry}
          disabled={retryEmAndamento}
          aria-busy={retryEmAndamento}
          style={styles.botaoSecundario}
        >
          {retryEmAndamento ? "Tentando novamente..." : "Tentar novamente"}
        </button>
      )}
    </div>
  );
}

const conteudo = {
  padding: "24px",
  marginLeft: "260px",
  width: "calc(100% - 260px)",
  background:
    "radial-gradient(circle at top right, rgba(37, 99, 235, 0.12), transparent 320px), linear-gradient(180deg, rgba(239, 246, 255, 0.84), rgba(245, 247, 251, 1) 300px)",
  minHeight: "100vh",
};

const listaCard = {
  background: "rgba(255, 255, 255, 0.86)",
  backdropFilter: "blur(14px)",
  border: "1px solid rgba(255, 255, 255, 0.72)",
  borderRadius: "8px",
  boxShadow: "0 22px 52px rgba(15, 23, 42, 0.08)",
  padding: "22px",
};

const listaTopo = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "end",
  gap: "20px",
  flexWrap: "wrap",
  marginBottom: "18px",
};

const modelosRapidos = {
  alignItems: "center",
  background:
    "linear-gradient(135deg, rgba(248, 250, 252, 0.96), rgba(219, 234, 254, 0.58))",
  boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.75)",
  borderRadius: "8px",
  display: "flex",
  gap: "16px",
  justifyContent: "space-between",
  marginBottom: "16px",
  padding: "14px",
};

const modelosTitulo = {
  color: "#111827",
  display: "block",
  fontSize: "13px",
  fontWeight: "850",
};

const modelosLegenda = {
  color: "#6b7280",
  fontSize: "12px",
  marginTop: "3px",
};

const modelosLinha = {
  display: "flex",
  gap: "8px",
  flexWrap: "wrap",
  justifyContent: "flex-end",
};

const librarySection = {
  background: "rgba(255, 255, 255, 0.9)",
  backdropFilter: "blur(16px)",
  border: "1px solid rgba(255, 255, 255, 0.76)",
  borderRadius: "8px",
  boxShadow: "0 24px 58px rgba(15, 23, 42, 0.09)",
  marginTop: "18px",
  padding: "22px",
};

const libraryHeader = {
  alignItems: "flex-start",
  display: "flex",
  gap: "16px",
  justifyContent: "space-between",
  marginBottom: "16px",
};

const libraryEyebrow = {
  color: "#2563eb",
  display: "block",
  fontSize: "12px",
  fontWeight: "850",
  marginBottom: "6px",
  textTransform: "uppercase",
};

const libraryTitle = {
  color: "#111827",
  fontSize: "24px",
  lineHeight: 1.15,
  margin: 0,
};

const librarySubtitle = {
  color: "#64748b",
  fontSize: "14px",
  marginTop: "7px",
};

const libraryCounter = {
  background: "#eff6ff",
  border: "1px solid #bfdbfe",
  borderRadius: "999px",
  color: "#1d4ed8",
  flex: "0 0 auto",
  fontSize: "12px",
  fontWeight: "850",
  padding: "8px 11px",
};

const filterCard = {
  background: "linear-gradient(180deg, rgba(248, 250, 252, 0.92), rgba(255, 255, 255, 0.94))",
  border: "1px solid rgba(226, 232, 240, 0.7)",
  borderRadius: "8px",
  boxShadow: "0 12px 28px rgba(15, 23, 42, 0.045)",
  marginBottom: "18px",
  padding: "14px",
};

const libraryError = {
  alignItems: "center",
  display: "flex",
  gap: "12px",
  justifyContent: "space-between",
  marginBottom: "18px",
};

const libraryErrorText = {
  display: "grid",
  gap: "4px",
  minWidth: 0,
};

const contextoAluno = {
  alignItems: "center",
  display: "flex",
  gap: "14px",
  justifyContent: "space-between",
  flexWrap: "wrap",
  fontSize: "14px",
  marginTop: "16px",
  minWidth: 0,
  padding: "12px 14px",
};

const contextoAlunoErro = {
  background: "#fff7ed",
  border: "1px solid #fed7aa",
  color: "#9a3412",
};

const contextoAlunoTexto = {
  alignItems: "center",
  display: "flex",
  gap: "10px",
  minWidth: 0,
};

const contextoAlunoIcone = {
  alignItems: "center",
  background: "#eff6ff",
  borderRadius: "8px",
  color: "#2563eb",
  display: "inline-flex",
  flex: "0 0 auto",
  height: "34px",
  justifyContent: "center",
  width: "34px",
};

const contextoAlunoLabel = {
  color: "#64748b",
  display: "block",
  fontSize: "12px",
  fontWeight: "850",
  textTransform: "uppercase",
};

const contextoAlunoNome = {
  color: "#0f172a",
  display: "block",
  fontSize: "15px",
  lineHeight: 1.25,
  overflowWrap: "anywhere",
};

const contextoAlunoAcoes = {
  alignItems: "center",
  display: "flex",
  flexWrap: "wrap",
  gap: "8px",
  justifyContent: "flex-end",
  minWidth: 0,
};

const contextoLink = {
  alignItems: "center",
  display: "inline-flex",
  gap: "7px",
  textDecoration: "none",
};

const contextoIconButton = {
  alignItems: "center",
  display: "inline-flex",
  justifyContent: "center",
  minHeight: "38px",
  padding: "9px 10px",
};

const contextoCompat = {
  height: 1,
  overflow: "hidden",
  position: "absolute",
  whiteSpace: "nowrap",
  width: 1,
};

const libraryGrid = {
  display: "grid",
  gap: "16px",
  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
};

const libraryLoading = {
  background: "rgba(248, 250, 252, 0.9)",
  border: "1px solid rgba(226, 232, 240, 0.7)",
  borderRadius: "8px",
  padding: "28px",
};

const treinoCard = {
  background: "linear-gradient(180deg, rgba(255,255,255,0.98), rgba(248,250,252,0.95))",
  border: "1px solid rgba(226, 232, 240, 0.7)",
  borderRadius: "8px",
  boxShadow: "0 18px 42px rgba(15, 23, 42, 0.075)",
  display: "grid",
  gap: "14px",
  minWidth: 0,
  padding: "16px",
  transition: "transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease",
};

const treinoCardSelecionado = {
  borderColor: "rgba(37, 99, 235, 0.55)",
  boxShadow: "0 24px 56px rgba(37, 99, 235, 0.16)",
};

const treinoCardTop = {
  alignItems: "center",
  display: "flex",
  gap: "12px",
  justifyContent: "space-between",
};

const treinoCardIcon = {
  alignItems: "center",
  background: "#eff6ff",
  borderRadius: "8px",
  color: "#2563eb",
  display: "inline-flex",
  height: "38px",
  justifyContent: "center",
  width: "38px",
};

const treinoCardTitulo = {
  color: "#0f172a",
  fontSize: "18px",
  lineHeight: 1.25,
  margin: 0,
};

const treinoCardAluno = {
  color: "#64748b",
  fontSize: "14px",
  marginTop: "5px",
};

const treinoBadges = {
  display: "flex",
  flexWrap: "wrap",
  gap: "8px",
};

const treinoMetaGrid = {
  display: "grid",
  gap: "10px",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
};

const treinoMetaItem = {
  alignItems: "center",
  background: "rgba(239, 246, 255, 0.62)",
  border: "1px solid rgba(191, 219, 254, 0.42)",
  borderRadius: "8px",
  display: "flex",
  gap: "9px",
  minHeight: "62px",
  minWidth: 0,
  padding: "10px",
};

const treinoMetaIcon = {
  color: "#2563eb",
  display: "inline-flex",
  flex: "0 0 auto",
};

const treinoMetaLabel = {
  color: "#64748b",
  display: "block",
  fontSize: "11px",
  fontWeight: "850",
  marginBottom: "3px",
  textTransform: "uppercase",
};

const treinoMetaValor = {
  color: "#111827",
  display: "block",
  fontSize: "13px",
  lineHeight: 1.25,
};

const treinoCardActions = {
  alignItems: "center",
  borderTop: "1px solid rgba(226, 232, 240, 0.72)",
  display: "flex",
  gap: "8px",
  justifyContent: "space-between",
  paddingTop: "14px",
};

const treinoVisualizar = {
  alignItems: "center",
  display: "inline-flex",
  gap: "7px",
  justifyContent: "center",
};

const filtros = {
  display: "grid",
  gridTemplateColumns:
    "minmax(220px, 1fr) repeat(4, minmax(150px, 190px)) auto",
  gap: "10px",
  alignItems: "center",
};

const resumoLista = {
  color: "#6b7280",
  fontSize: "14px",
  marginTop: "6px",
};

const campo = {
  width: "100%",
  minHeight: "42px",
  border: "1px solid #d1d5db",
  borderRadius: "8px",
  padding: "9px 11px",
  background: "white",
  color: "#111827",
  outline: "none",
};

const erroBox = {
  background: "#fef2f2",
  border: "1px solid #fecaca",
  borderRadius: "8px",
  color: "#991b1b",
  marginTop: "16px",
  padding: "12px",
};

const tabela = {
  width: "100%",
  borderCollapse: "collapse",
  background: "white",
  borderRadius: "8px",
  overflow: "hidden",
};

const linhaCabecalho = {
  background: "#111827",
  color: "white",
};

const tabelaHeader = {
  padding: "12px",
  textAlign: "left",
  fontSize: "13px",
};

const tabelaCelula = {
  padding: "12px",
  borderBottom: "1px solid #e5e7eb",
  fontSize: "14px",
};

const estadoVazio = {
  ...tabelaCelula,
  color: "#6b7280",
  textAlign: "center",
};

const detalhesAcoes = {
  display: "flex",
  gap: "8px",
  flexWrap: "wrap",
};

const botaoPrimario = {
  background: "#111827",
  color: "white",
  border: "none",
  padding: "11px 14px",
  borderRadius: "8px",
  cursor: "pointer",
  fontWeight: "700",
};

const botaoSecundario = {
  background: "#e5e7eb",
  color: "#111827",
  border: "none",
  padding: "8px 12px",
  borderRadius: "6px",
  cursor: "pointer",
};

const botaoPill = {
  alignItems: "center",
  background: "rgba(255, 255, 255, 0.82)",
  border: "1px solid rgba(191, 219, 254, 0.9)",
  borderRadius: "999px",
  color: "#1d4ed8",
  cursor: "pointer",
  display: "inline-flex",
  fontSize: "12px",
  gap: "6px",
  fontWeight: "850",
  minHeight: "34px",
  padding: "8px 12px",
};

const detalhesCard = {
  marginTop: "24px",
  background: "rgba(255, 255, 255, 0.88)",
  backdropFilter: "blur(16px)",
  border: "1px solid rgba(255, 255, 255, 0.72)",
  borderRadius: "8px",
  boxShadow: "0 28px 70px rgba(15, 23, 42, 0.13)",
  overflow: "hidden",
  padding: "0",
};

const detalhesHero = {
  background:
    "linear-gradient(135deg, rgba(15, 23, 42, 0.99), rgba(29, 78, 216, 0.94))",
  boxShadow: "0 18px 42px rgba(30, 64, 175, 0.22)",
  color: "white",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: "18px",
  padding: "28px",
  position: "relative",
  flexWrap: "wrap",
};

const detalhesTitulo = {
  margin: 0,
  fontSize: "28px",
  lineHeight: 1.15,
};

const detalhesEyebrow = {
  color: "#bfdbfe",
  display: "block",
  fontSize: "12px",
  fontWeight: "850",
  letterSpacing: "0.04em",
  marginBottom: "8px",
  textTransform: "uppercase",
};

const detalhesSubtitulo = {
  color: "rgba(255, 255, 255, 0.76)",
  fontSize: "15px",
  marginTop: "8px",
};

const heroBadges = {
  display: "flex",
  flexWrap: "wrap",
  gap: "8px",
  marginTop: "14px",
};

const infoGrid = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
  gap: "12px",
  background:
    "linear-gradient(180deg, rgba(248, 250, 252, 0.72), rgba(255, 255, 255, 0.88))",
  padding: "20px",
};

const infoItem = {
  alignItems: "center",
  background: "rgba(255, 255, 255, 0.78)",
  backdropFilter: "blur(10px)",
  border: "1px solid rgba(226, 232, 240, 0.48)",
  borderRadius: "8px",
  boxShadow: "0 12px 28px rgba(15, 23, 42, 0.055)",
  display: "flex",
  gap: "10px",
  minHeight: "74px",
  padding: "12px",
  transition: "transform 0.18s ease, box-shadow 0.18s ease",
};

const infoItemDestaque = {
  gridColumn: "span 2",
  alignItems: "flex-start",
};

const infoIcon = {
  alignItems: "center",
  background: "#eff6ff",
  borderRadius: "8px",
  color: "#2563eb",
  display: "inline-flex",
  flex: "0 0 auto",
  height: "34px",
  justifyContent: "center",
  width: "34px",
};

const infoLabel = {
  display: "block",
  color: "#6b7280",
  fontSize: "12px",
  fontWeight: "700",
  marginBottom: "4px",
  textTransform: "uppercase",
};

const infoValor = {
  color: "#111827",
  fontSize: "14px",
};

const botaoWhatsApp = {
  alignItems: "center",
  background: "#16a34a",
  border: "none",
  borderRadius: "8px",
  color: "white",
  cursor: "pointer",
  display: "inline-flex",
  gap: "8px",
  fontWeight: "850",
  minHeight: "38px",
  padding: "9px 13px",
};

const botaoFechar = {
  alignItems: "center",
  background: "rgba(255,255,255,0.12)",
  border: "1px solid rgba(255,255,255,0.16)",
  borderRadius: "8px",
  color: "white",
  cursor: "pointer",
  display: "inline-flex",
  gap: "7px",
  fontWeight: "800",
  minHeight: "38px",
  padding: "9px 12px",
};

const diasBloco = {
  background:
    "linear-gradient(180deg, rgba(241, 245, 249, 0.78), rgba(248, 250, 252, 0.96))",
  borderTop: "1px solid rgba(226, 232, 240, 0.42)",
  padding: "20px",
};

const feedbackBloco = {
  background: "#f8fafc",
  borderTop: "1px solid rgba(226, 232, 240, 0.72)",
  display: "grid",
  gap: "14px",
  padding: "20px",
};

const feedbackHeader = {
  alignItems: "flex-start",
  display: "flex",
  flexWrap: "wrap",
  gap: "12px",
  justifyContent: "space-between",
};

const feedbackTitulo = {
  color: "#111827",
  fontSize: "20px",
  margin: 0,
};

const feedbackDescricao = {
  color: "#6b7280",
  fontSize: "13px",
  lineHeight: 1.45,
  marginTop: "5px",
};

const feedbackGrid = {
  display: "grid",
  gap: "10px",
  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
};

const feedbackCard = {
  background: "white",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  display: "grid",
  gap: "7px",
  minWidth: 0,
  padding: "12px",
};

const feedbackCardTitulo = {
  color: "#111827",
  fontSize: "14px",
  lineHeight: 1.35,
};

const feedbackCardTexto = {
  color: "#4b5563",
  fontSize: "13px",
  lineHeight: 1.45,
  margin: 0,
};

const feedbackConfidence = {
  color: "#6b7280",
  fontSize: "12px",
  fontWeight: "800",
};

const feedbackEmpty = {
  borderRadius: "8px",
  padding: "12px",
};

const diasHeader = {
  alignItems: "flex-start",
  display: "flex",
  gap: "14px",
  justifyContent: "space-between",
  marginBottom: "14px",
};

const diasTitulo = {
  color: "#111827",
  fontSize: "20px",
  margin: 0,
};

const diasLegenda = {
  color: "#6b7280",
  fontSize: "13px",
  marginTop: "5px",
};

const diasContador = {
  background: "#dbeafe",
  borderRadius: "999px",
  color: "#1d4ed8",
  fontSize: "12px",
  fontWeight: "850",
  padding: "7px 10px",
};

const diasDetalhes = {
  display: "grid",
  gap: "12px",
};

const diaDetalhe = {
  background: "rgba(255, 255, 255, 0.82)",
  backdropFilter: "blur(10px)",
  border: "1px solid rgba(226, 232, 240, 0.42)",
  borderRadius: "8px",
  boxShadow: "0 14px 32px rgba(15, 23, 42, 0.06)",
  overflow: "hidden",
};

const diaResumo = {
  alignItems: "center",
  cursor: "pointer",
  display: "flex",
  gap: "12px",
  justifyContent: "space-between",
  listStyle: "none",
  padding: "16px",
};

const diaTitulo = {
  color: "#111827",
  margin: 0,
  fontSize: "16px",
};

const diaDescricao = {
  color: "#6b7280",
  fontSize: "13px",
  marginTop: "4px",
};

const diaBadge = {
  alignItems: "center",
  background: "#eef2ff",
  borderRadius: "999px",
  color: "#1d4ed8",
  display: "inline-flex",
  fontSize: "12px",
  fontWeight: "850",
  height: "30px",
  justifyContent: "center",
  minWidth: "30px",
  padding: "0 9px",
};

const exerciciosGrid = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
  gap: "12px",
  background: "rgba(248, 250, 252, 0.72)",
  padding: "0 16px 16px",
};

const estadoDiaVazio = {
  background: "#f8fafc",
  borderRadius: "8px",
  color: "#6b7280",
  fontSize: "13px",
  fontWeight: "700",
  padding: "14px",
};

const estadoTreinoVazio = {
  background: "white",
  borderRadius: "8px",
  color: "#6b7280",
  fontWeight: "750",
  padding: "18px",
  textAlign: "center",
};

const semTreinoCard = {
  alignItems: "center",
  background: "rgba(255, 255, 255, 0.78)",
  backdropFilter: "blur(12px)",
  border: "1px solid rgba(255, 255, 255, 0.72)",
  borderRadius: "8px",
  boxShadow: "0 18px 44px rgba(15, 23, 42, 0.075)",
  display: "flex",
  gap: "14px",
  marginTop: "24px",
  padding: "20px",
};

const semTreinoIcone = {
  alignItems: "center",
  background: "#eff6ff",
  borderRadius: "8px",
  color: "#2563eb",
  display: "inline-flex",
  flex: "0 0 auto",
  height: "46px",
  justifyContent: "center",
  width: "46px",
};

const semTreinoTitulo = {
  color: "#111827",
  fontSize: "18px",
  margin: 0,
};

const semTreinoTexto = {
  color: "#6b7280",
  fontSize: "14px",
  marginTop: "5px",
};

const semTreinoAcoes = {
  display: "flex",
  flexWrap: "wrap",
  gap: "8px",
  marginTop: "12px",
};

const styles = {
  botaoFechar,
  botaoPill,
  botaoPrimario,
  botaoSecundario,
  botaoWhatsApp,
  campo,
  contextoAluno,
  contextoAlunoAcoes,
  contextoAlunoErro,
  contextoAlunoIcone,
  contextoAlunoLabel,
  contextoAlunoNome,
  contextoAlunoTexto,
  contextoIconButton,
  contextoCompat,
  contextoLink,
  conteudo,
  detalhesAcoes,
  detalhesCard,
  detalhesEyebrow,
  detalhesHero,
  detalhesSubtitulo,
  detalhesTitulo,
  diaBadge,
  diaDescricao,
  diaDetalhe,
  diaResumo,
  diaTitulo,
  diasBloco,
  diasContador,
  diasDetalhes,
  diasHeader,
  diasLegenda,
  diasTitulo,
  erroBox,
  estadoDiaVazio,
  estadoTreinoVazio,
  estadoVazio,
  exerciciosGrid,
  feedbackBloco,
  feedbackCard,
  feedbackCardTexto,
  feedbackCardTitulo,
  feedbackConfidence,
  feedbackDescricao,
  feedbackEmpty,
  feedbackGrid,
  feedbackHeader,
  feedbackTitulo,
  filtros,
  heroBadges,
  infoGrid,
  infoIcon,
  infoItem,
  infoItemDestaque,
  infoLabel,
  infoValor,
  filterCard,
  linhaCabecalho,
  listaCard,
  listaTopo,
  libraryCounter,
  libraryEyebrow,
  libraryError,
  libraryErrorText,
  libraryGrid,
  libraryHeader,
  libraryLoading,
  librarySection,
  librarySubtitle,
  libraryTitle,
  modelosLegenda,
  modelosLinha,
  modelosRapidos,
  modelosTitulo,
  resumoLista,
  semTreinoCard,
  semTreinoAcoes,
  semTreinoIcone,
  semTreinoTexto,
  semTreinoTitulo,
  tabela,
  tabelaCelula,
  tabelaHeader,
  treinoBadges,
  treinoCard,
  treinoCardActions,
  treinoCardAluno,
  treinoCardIcon,
  treinoCardSelecionado,
  treinoCardTitulo,
  treinoCardTop,
  treinoMetaGrid,
  treinoMetaIcon,
  treinoMetaItem,
  treinoMetaLabel,
  treinoMetaValor,
  treinoVisualizar,
};

export default TreinosList;
