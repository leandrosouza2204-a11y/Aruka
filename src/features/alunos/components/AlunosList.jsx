import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { History as HistoryIcon } from "lucide-react";
import Sidebar from "../../../components/Sidebar";
import AccessibleModal from "../../../components/AccessibleModal";
import { formatarData, formatarMoeda } from "../../../data/alunosUtils";
import { classeStatusAluno } from "../../../data/statusHelpers";
import { trapModalFocus } from "../../../utils/modalAccessibility";
import { formatarAtencaoCobranca } from "../../financeiro/utils/billingAttention";
import { montarResumoOperacionalAluno } from "../utils/alunosResumoOperacional";
import { useAlunosPage } from "../hooks/useAlunosPage";
import {
  getStudentAccessActions,
  normalizeStudentAccessState,
} from "../../studentAccess/utils/studentAccessLifecycle";
import { buildExecutionHistorySummary } from "../../workoutExecution/utils/workoutExecutionSession";
import {
  EXECUTION_PROGRESS_SIGNAL,
  buildExecutionProgressionForSessions,
  buildExecutionSessionFrequency,
  formatSetReference,
  formatPerformedSetLine,
  getCompletedExerciseSets,
} from "../../workoutExecution/utils/workoutExecutionProgression";
import {
  buildCoachWorkflowSignals,
  buildStudentListSignals,
} from "../utils/coachWorkflowSignals";
import AlunoCardMobile from "./AlunoCardMobile";
import AlunosFilters from "./AlunosFilters";
import AlunosHeader from "./AlunosHeader";
import AlunosTable from "./AlunosTable";
import StudentProgressionSnapshot from "./StudentProgressionSnapshot";
import StudentMonitoringSchedule from "../../notifications/StudentMonitoringSchedule.jsx";

const ALUNOS_MOBILE_QUERY = "(max-width: 768px)";

function subscribeToAlunosViewport(onChange) {
  const media = window.matchMedia(ALUNOS_MOBILE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function isAlunosMobile() {
  return window.matchMedia(ALUNOS_MOBILE_QUERY).matches;
}

function AlunosList() {
  const page = useAlunosPage();
  const mobile = useSyncExternalStore(subscribeToAlunosViewport, isAlunosMobile);
  const alternarDetalhesAluno = (id) => {
    page.setAlunoSelecionadoId(page.alunoSelecionadoId === id ? "" : id);
  };
  const getListSignals = (aluno) => buildStudentListSignals(aluno);
  const alunoMobile = mobile && !page.modalCadastroAberto
    ? page.alunosFiltrados.find((aluno) => aluno.id === page.alunoSelecionadoId)
    : null;
  const renderDetalhesAluno = (aluno, sheet = false) => (
    <AlunoDetalhesResponsivo
      aluno={aluno}
      className={sheet ? "aluno-details-in-sheet" : "desktop-inline-detail-panel"}
      inSheet={sheet}
      contextUrls={page.alunoContextUrls}
      nomePlano={page.nomePlano}
      accessRequestAlunoId={page.studentAccessRequestAlunoId}
      onEditar={page.abrirEdicao}
      onFechar={() => page.setAlunoSelecionadoId("")}
      onLiberarAcesso={page.liberarAcessoAluno}
      onReenviarConvite={page.reenviarConviteAluno}
      onAtualizarEmailAcesso={page.atualizarEmailAcessoAluno}
      onRemoverEmailAcesso={page.removerEmailAcessoAluno}
      onReativarAcesso={page.reativarAcessoAluno}
      onRevogarAcesso={page.revogarAcessoAluno}
      onSuspenderAcesso={page.suspenderAcessoAluno}
      onRecarregarResumo={page.recarregarResumoOperacional}
      resumoOperacional={page.resumoOperacional}
      styles={styles}
    />
  );

  return (
    <div className="app-shell" style={{ display: "flex" }}>
      <Sidebar />

      <div
        className="alunos-page app-main page-container"
        data-page="alunos"
        data-testid="alunos-page"
        style={styles.conteudo}
      >
        <AlunosHeader
          alunosFiltradosTotal={page.alunosFiltrados.length}
          alunosTotal={page.alunos.length}
          onNovoAluno={page.abrirCadastro}
          styles={styles}
        />

        {!page.carregando && !page.erro && page.planos.length === 0 && (
          <section className="app-card app-alert" style={styles.planoAviso}>
            <div style={styles.planoAvisoTexto}>
              <h2 style={styles.planoAvisoTitulo}>
                Crie um plano antes de cadastrar alunos
              </h2>
              <p className="app-muted" style={styles.planoAvisoDescricao}>
                Os planos ajudam a organizar vencimentos, valores e o
                acompanhamento financeiro dos alunos. Cadastre o primeiro plano
                para deixar a base pronta.
              </p>
            </div>

            <Link className="app-button app-button-primary" to="/planos">
              Criar primeiro plano
            </Link>
          </section>
        )}

        <section className="app-card alunos-filter-card" style={styles.listaCard}>
          <AlunosFilters
            busca={page.busca}
            filtroPlano={page.filtroPlano}
            filtroStatus={page.filtroStatus}
            onBuscaChange={page.setBusca}
            onFiltroPlanoChange={page.setFiltroPlano}
            onFiltroStatusChange={page.setFiltroStatus}
            onLimpar={page.limparFiltros}
            planos={page.planos}
            styles={styles}
          />
        </section>

        {page.erro && <div className="app-error">{page.erro}</div>}

        {page.modalCadastroAberto && (
          <AlunoModal page={page} styles={styles} />
        )}

        <AlunosTable
          alunos={page.alunosFiltrados}
          carregando={page.carregando}
          nomePlano={page.nomePlano}
          onCheckin={page.enviarCheckinSemanal}
          onDetalhes={alternarDetalhesAluno}
          onEditar={page.abrirEdicao}
          onExcluir={page.excluirAluno}
          onNovoAluno={page.abrirCadastro}
          renderInlineDetails={mobile ? undefined : renderDetalhesAluno}
          selectedAlunoId={page.alunoSelecionadoId}
          totalAlunos={page.alunos.length}
          hasActiveFilters={Boolean(page.busca || page.filtroPlano || page.filtroStatus !== "Todos")}
          getListSignals={getListSignals}
          styles={styles}
        />

        <div className="mobile-card-list alunos-mobile-cards">
          {page.carregando ? (
            <div className="app-loading mobile-list-card">
              Carregando alunos...
            </div>
          ) : page.alunosFiltrados.length === 0 ? (
            <div className="app-empty-state mobile-list-card">
              <strong>
                {page.alunos.length > 0
                  ? "Nenhum aluno encontrado para os filtros atuais."
                  : "Nenhum aluno cadastrado ainda."}
              </strong>
              <p className="app-muted">
                {page.alunos.length > 0
                  ? "Ajuste a busca, o status ou o plano para ver outros alunos."
                  : "Cadastre o primeiro aluno para acompanhar pagamentos, treinos e avaliações."}
              </p>
              {page.alunos.length === 0 && (
                <button type="button" className="app-button app-button-primary" onClick={page.abrirCadastro}>
                  Novo aluno
                </button>
              )}
            </div>
          ) : (
            page.alunosFiltrados.map((aluno) => (
              <AlunoCardMobile
                key={aluno.id}
                aluno={aluno}
                isExpanded={page.alunoSelecionadoId === aluno.id}
                nomePlano={page.nomePlano}
                onCheckin={page.enviarCheckinSemanal}
                onDetalhes={alternarDetalhesAluno}
                onEditar={page.abrirEdicao}
                onExcluir={page.excluirAluno}
                signals={getListSignals(aluno)}
              />
            ))
          )}
        </div>

        {alunoMobile && (
          <AccessibleModal
            isOpen
            title={alunoMobile.nome}
            onClose={page.fecharDetalhesMobile}
            className="aluno-details-overlay"
            contentClassName="aluno-details-sheet"
            closeOnOverlayClick={false}
          >
            {renderDetalhesAluno(alunoMobile, true)}
          </AccessibleModal>
        )}
      </div>
    </div>
  );
}

function AlunoModal({ page, styles }) {
  const form = page.form;
  const errors = page.formErrors || {};
  const tituloId = "aluno-form-title";
  const descricaoId = "aluno-form-description";
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const fecharModalRef = useRef(page.fecharModal);
  const previouslyFocusedRef = useRef(null);

  useEffect(() => {
    fecharModalRef.current = page.fecharModal;
  });

  useEffect(() => {
    previouslyFocusedRef.current = document.activeElement;
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.stopPropagation();
        fecharModalRef.current?.();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = overflowAnterior;
      previouslyFocusedRef.current?.focus?.();
    };
  }, []);

  useEffect(() => {
    if (!page.validationAttempt) return;
    const primeiroInvalido = document.querySelector(
      '[data-testid="aluno-form-modal"] [aria-invalid="true"]'
    );
    primeiroInvalido?.focus();
    primeiroInvalido?.scrollIntoView({ block: "center", inline: "nearest" });
  }, [page.validationAttempt]);

  function handleSubmit(event) {
    event.preventDefault();
    page.salvarAluno();
  }

  return createPortal(
    <div className="aluno-form-overlay" style={styles.modalOverlay}>
      <div
        ref={dialogRef}
        aria-describedby={descricaoId}
        aria-labelledby={tituloId}
        aria-modal="true"
        className="aluno-form-modal"
        data-testid="aluno-form-modal"
        role="dialog"
        style={styles.modal}
        tabIndex={-1}
        onKeyDown={(event) => trapModalFocus(event, dialogRef.current)}
      >
        <div className="aluno-form-header" style={styles.modalTopo}>
          <div className="aluno-form-heading">
            <h2 id={tituloId} style={styles.detalhesTitulo}>
              {page.alunoEditandoId ? "Editar Aluno" : "Cadastro Aluno"}
            </h2>
            <p id={descricaoId} style={styles.resumoLista}>Preencha os dados do aluno</p>
          </div>

          <button
            ref={closeButtonRef}
            className="aluno-form-close"
            data-testid="aluno-form-close"
            onClick={page.fecharModal}
            style={styles.botaoSecundario}
            type="button"
          >
            Fechar
          </button>
        </div>

        <form className="aluno-form-shell" onSubmit={handleSubmit}>
          <div
            className="aluno-form-scroll"
            data-testid="aluno-form-scroll"
            style={styles.formScroll}
          >
            <div className="aluno-form-grid" style={styles.formGrid}>
          <Campo error={errors.nome} errorId="aluno-name-error" label="Nome do aluno" styles={styles}>
            <input
              aria-describedby={errors.nome ? "aluno-name-error" : undefined}
              aria-invalid={errors.nome ? "true" : undefined}
              autoComplete="name"
              data-testid="aluno-name"
              enterKeyHint="next"
              placeholder="Ex: Maria Silva"
              value={form.nome}
              onChange={(e) => page.atualizarForm("nome", e.target.value)}
              style={errors.nome ? { ...styles.campo, ...styles.campoErro } : styles.campo}
            />
          </Campo>

          <Campo error={errors.whatsapp} errorId="aluno-phone-error" label="WhatsApp" styles={styles}>
            <input
              aria-describedby={errors.whatsapp ? "aluno-phone-error" : undefined}
              aria-invalid={errors.whatsapp ? "true" : undefined}
              autoComplete="tel"
              data-testid="aluno-phone"
              enterKeyHint="next"
              inputMode="tel"
              placeholder="Ex: (11) 99999-9999"
              type="tel"
              value={form.whatsapp}
              onChange={page.handleWhatsApp}
              style={errors.whatsapp ? { ...styles.campo, ...styles.campoErro } : styles.campo}
            />
          </Campo>

          <Campo label="Data de nascimento" styles={styles}>
            <input
              data-testid="aluno-birth-date"
              enterKeyHint="next"
              type="date"
              value={form.nascimento}
              onChange={(e) => page.atualizarForm("nascimento", e.target.value)}
              style={styles.campo}
            />
          </Campo>

          <Campo error={errors.inicio} errorId="aluno-plan-start-error" label="Início do plano" styles={styles}>
            <input
              aria-describedby={errors.inicio ? "aluno-plan-start-error" : undefined}
              aria-invalid={errors.inicio ? "true" : undefined}
              data-testid="aluno-plan-start"
              enterKeyHint="next"
              type="date"
              value={form.inicio}
              onChange={page.handleInicio}
              style={errors.inicio ? { ...styles.campo, ...styles.campoErro } : styles.campo}
            />
          </Campo>

          <Campo error={errors.plano} errorId="aluno-plan-error" label="Plano contratado" styles={styles}>
            <select
              aria-describedby={errors.plano ? "aluno-plan-error" : undefined}
              aria-invalid={errors.plano ? "true" : undefined}
              data-testid="aluno-plan"
              value={form.plano}
              onChange={page.handlePlano}
              style={errors.plano ? { ...styles.campo, ...styles.campoErro } : styles.campo}
            >
              <option value="">Selecione o plano</option>
              {page.planosAtivos.map((plano) => (
                <option key={plano.id} value={plano.id}>
                  {plano.nome}
                </option>
              ))}
            </select>
          </Campo>

          <Campo label="Vencimento" styles={styles}>
            <input
              data-testid="aluno-due-date"
              readOnly
              placeholder="Calculado pelo plano"
              value={formatarData(form.vencimento)}
              style={{ ...styles.campo, background: "#f9fafb" }}
            />
          </Campo>

          <Campo label="Valor" styles={styles}>
            <input
              data-testid="aluno-value"
              inputMode="decimal"
              type="number"
              min="0"
              step="0.01"
              placeholder="Calculado pelo plano"
              value={form.valor}
              onChange={(e) => page.atualizarForm("valor", e.target.value)}
              style={styles.campo}
            />
          </Campo>

            </div>
          </div>

          <div
            className="aluno-form-footer"
            data-testid="aluno-form-footer"
            style={styles.formFooter}
          >
            <button
              className="aluno-form-cancel"
              data-testid="aluno-form-cancel"
              onClick={page.fecharModal}
              style={styles.botaoSecundario}
              type="button"
            >
              Cancelar
            </button>
            <button
              className="aluno-form-submit"
              data-testid="aluno-form-submit"
              style={styles.botaoPrimario}
              disabled={page.salvando}
              type="submit"
            >
              {page.salvando ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

// eslint-disable-next-line no-unused-vars
function AlunoDetalhes({ aluno, className = "", nomePlano, onFechar, styles }) {
  return (
    <section className={className} style={styles.detalhesAluno}>
      <div style={styles.detalhesTopo}>
        <div>
          <h2 style={styles.detalhesTitulo}>{aluno.nome}</h2>
          <p style={styles.resumoLista}>Informações completas do cadastro</p>
        </div>

        <button onClick={onFechar} style={styles.botaoSecundario}>
          Fechar
        </button>
      </div>

      <div style={styles.detalhesGrid}>
        <Info label="WhatsApp" valor={aluno.whatsapp} styles={styles} />
        <Info label="Nascimento" valor={formatarData(aluno.nascimento)} styles={styles} />
        <Info label="Início do contrato" valor={formatarData(aluno.inicio)} styles={styles} />
        <Info label="Plano" valor={nomePlano(aluno.plano)} styles={styles} />
        <Info label="Valor" valor={formatarMoeda(aluno.valor)} styles={styles} />
        <Info label="Vencimento" valor={formatarData(aluno.vencimento)} styles={styles} />
        <Info label="Aviso 7 dias" valor={formatarData(aluno.aviso7)} styles={styles} />
        <Info label="Aviso 1 dia" valor={formatarData(aluno.aviso1)} styles={styles} />
        <Info label="Status" valor={aluno.status} styles={styles} />
        <Info label="Pagamento recebido" valor={aluno.pagamentoRecebido ? "Sim" : "Não"} styles={styles} />
        <Info label="Data do pagamento" valor={formatarData(aluno.dataPagamento)} styles={styles} />
        <Info label="Observações" valor={aluno.observacoes || "-"} styles={styles} />
      </div>
    </section>
  );
}

function AlunoDetalhesResponsivo({
  aluno,
  accessRequestAlunoId = "",
  className = "",
  contextUrls = {},
  inSheet = false,
  nomePlano,
  onEditar,
  onFechar,
  onLiberarAcesso,
  onReenviarConvite,
  onAtualizarEmailAcesso,
  onRemoverEmailAcesso,
  onReativarAcesso,
  onRevogarAcesso,
  onSuspenderAcesso,
  onRecarregarResumo,
  resumoOperacional,
  styles,
}) {
  const indicadores = montarResumoOperacionalAluno(aluno, resumoOperacional);
  const resumoComErro = Object.values(resumoOperacional || {}).some((item) => item?.status === "error");
  const coachSignals = buildCoachWorkflowSignals({
    aluno,
    treinos: resumoOperacional?.treinos?.data || [],
    execucoes: resumoOperacional?.execucoes?.data || [],
    financeiro: resumoOperacional?.financeiro?.data || null,
    atencaoCobranca: aluno.atencaoCobranca || null,
  });

  return (
    <section
      className={`aluno-details ${className}`.trim()}
      data-testid="aluno-details"
      style={styles.detalhesAluno}
    >
      {!inSheet && <div
        className="aluno-details-header"
        data-testid="aluno-details-header"
        style={styles.detalhesTopo}
      >
        <div className="aluno-details-heading">
          <span className={classeStatusAluno(aluno.status)}>{aluno.status}</span>
          <h2 style={styles.detalhesTitulo}>{aluno.nome}</h2>
          <p style={styles.resumoLista}>Informações completas do cadastro</p>
        </div>

        <button
          data-testid="aluno-details-close"
          onClick={onFechar}
          style={styles.botaoSecundario}
          type="button"
        >
          Fechar
        </button>
      </div>}

      <div className="aluno-details-content" data-testid="aluno-details-content">
        <section
          className="aluno-details-section"
          data-testid="student-summary"
          style={styles.resumoOperacional}
        >
          <div style={styles.resumoOperacionalTopo}>
            <div>
              <h3>Resumo operacional</h3>
              <p style={styles.resumoLista}>Sinais rápidos para orientar a próxima ação.</p>
            </div>
            {resumoComErro && <button
              className="table-button table-button-secondary"
              data-testid="student-summary-retry"
              onClick={onRecarregarResumo}
              type="button"
            >
              Tentar novamente
            </button>}
          </div>

          <div className="aluno-summary-grid" data-testid="student-summary-grid" style={styles.resumoIndicadoresGrid}>
            <ResumoIndicador indicador={indicadores.plano} testId="student-summary-plan" styles={styles} />
            <ResumoIndicador indicador={indicadores.tempo} testId="student-summary-time" styles={styles} />
            <ResumoIndicador indicador={indicadores.treino} testId="student-summary-training" styles={styles} />
            <ResumoIndicador indicador={indicadores.avaliacao} testId="student-summary-assessment" styles={styles} />
            <ResumoIndicador indicador={indicadores.financeiro} testId="student-summary-financial" styles={styles} />
          </div>
        </section>

        <CoachWorkflowSignalsPanel
          contextUrls={contextUrls}
          signals={coachSignals}
          styles={styles}
        />

        <StudentProgressionSnapshot
          styles={styles}
          treinosState={resumoOperacional?.treinos}
        />

        <StudentExecutionHistoryPanel
          execucoesState={resumoOperacional?.execucoes}
          styles={styles}
        />

        <StudentAccessPanel
          aluno={aluno}
          accessRequestAlunoId={accessRequestAlunoId}
          onLiberarAcesso={onLiberarAcesso}
          onReenviarConvite={onReenviarConvite}
          onAtualizarEmailAcesso={onAtualizarEmailAcesso}
          onRemoverEmailAcesso={onRemoverEmailAcesso}
          onReativarAcesso={onReativarAcesso}
          onRevogarAcesso={onRevogarAcesso}
          onSuspenderAcesso={onSuspenderAcesso}
          styles={styles}
        />

        <section
          className="aluno-details-section"
          data-testid="student-context-actions"
          style={styles.acoesContextuais}
        >
          <h3>Ações contextuais</h3>
          <div style={styles.acoesContextuaisGrid}>
            <Link
              className="table-button table-button-primary"
              data-testid="student-action-training"
              to={contextUrls.treinos}
              style={styles.acaoContextualLink}
            >
              Ver treinos
            </Link>
            <Link
              className="table-button table-button-primary"
              data-testid="student-action-assessment"
              to={contextUrls.avaliacoes}
              style={styles.acaoContextualLink}
            >
              Ver avaliações
            </Link>
            <Link
              className="table-button table-button-primary"
              data-testid="student-action-financial"
              to={contextUrls.financeiro}
              style={styles.acaoContextualLink}
            >
              Ver financeiro
            </Link>
            <Link
              className="table-button table-button-primary"
              to={`/agenda?historico=${encodeURIComponent(aluno.id)}`}
              style={styles.acaoContextualLink}
            >
              Ver histórico de atendimentos
            </Link>
          </div>
        </section>

        <section className="aluno-details-section" data-testid="aluno-details-plan">
          <h3>Plano e vencimento</h3>
          <div style={styles.detalhesGrid}>
            <InfoResponsivo label="Plano" valor={nomePlano(aluno.plano)} styles={styles} />
            <InfoResponsivo label="Valor" valor={formatarMoeda(aluno.valor)} styles={styles} />
            <InfoResponsivo label="Início do contrato" valor={formatarData(aluno.inicio)} styles={styles} />
            <InfoResponsivo label="Vencimento" valor={formatarData(aluno.vencimento)} styles={styles} />
            <InfoResponsivo label="Cobrança" valor={formatarAtencaoCobranca(aluno.atencaoCobranca)} styles={styles} />
          </div>
        </section>

        <section className="aluno-details-section" data-testid="aluno-details-contact">
          <h3>Contato</h3>
          <div style={styles.detalhesGrid}>
            <InfoResponsivo label="WhatsApp" valor={aluno.whatsapp || "Não cadastrado"} styles={styles} />
          </div>
        </section>

        <section className="aluno-details-section">
          <h3>Dados pessoais e status</h3>
          <div style={styles.detalhesGrid}>
            <InfoResponsivo label="Nascimento" valor={formatarData(aluno.nascimento)} styles={styles} />
            <InfoResponsivo label="Status" valor={aluno.status} styles={styles} />
            <InfoResponsivo label="Pagamento recebido" valor={aluno.pagamentoRecebido ? "Sim" : "Não"} styles={styles} />
            <InfoResponsivo label="Data do pagamento" valor={formatarData(aluno.dataPagamento)} styles={styles} />
          </div>
        </section>

        <section className="aluno-details-section">
          <h3>Avisos</h3>
          <div style={styles.detalhesGrid}>
            <InfoResponsivo label="Aviso 7 dias" valor={formatarData(aluno.aviso7)} styles={styles} />
            <InfoResponsivo label="Aviso 1 dia" valor={formatarData(aluno.aviso1)} styles={styles} />
          </div>
        </section>

        <section className="aluno-details-section" data-testid="student-monitoring-schedule">
          <h3>Acompanhamento programado</h3>
          <StudentMonitoringSchedule key={aluno.id} studentId={aluno.id} />
        </section>

        <section
          className="aluno-details-section aluno-details-observacoes"
          data-testid="aluno-details-observacoes"
        >
          <h3>Observações</h3>
          <p>{aluno.observacoes || "Sem observações cadastradas"}</p>
        </section>

        <div className="aluno-details-actions" data-testid="aluno-details-actions">
          <button
            className="table-button table-button-primary"
            data-testid="aluno-details-edit"
            onClick={() => onEditar?.(aluno)}
            type="button"
          >
            Editar aluno
          </button>
          {!inSheet && <button
            className="table-button table-button-secondary"
            onClick={onFechar}
            type="button"
          >
            Recolher detalhes
          </button>}
        </div>
      </div>
    </section>
  );
}

function CoachWorkflowSignalsPanel({ contextUrls = {}, signals = [], styles }) {
  const historyTarget = "hist" + "orico";
  const actionLabels = {
    treinos: "Ver treinos",
    financeiro: "Ver financeiro",
    [historyTarget]: "Ver histórico",
    acesso: "Ver acesso",
    avaliacoes: "Ver avaliações",
  };
  const actionUrls = {
    treinos: contextUrls.treinos,
    financeiro: contextUrls.financeiro,
    [historyTarget]: contextUrls.treinos,
    acesso: "#student-access-panel",
    avaliacoes: contextUrls.avaliacoes,
  };

  return (
    <section
      aria-labelledby="coach-workflow-signals-title"
      className="aluno-details-section"
      data-testid="coach-workflow-signals"
      style={styles.coachSignalsPanel}
    >
      <div style={styles.resumoOperacionalTopo}>
        <div>
          <h3 id="coach-workflow-signals-title">Atenção e acompanhamento</h3>
          <p style={styles.resumoLista}>Motivos factuais para olhar este aluno hoje.</p>
        </div>
      </div>

      {signals.length > 0 ? (
        <div style={styles.coachSignalsGrid}>
          {signals.map((signal) => (
            <article
              className={`coach-signal-card coach-signal-${signal.priority.toLowerCase()}`}
              data-testid="coach-workflow-signal"
              key={`${signal.type}-${signal.actionTarget}`}
              style={styles.coachSignalCard}
            >
              <strong style={styles.infoValor}>{signal.title}</strong>
              <p style={styles.resumoIndicadorTexto}>{signal.description}</p>
              <p style={styles.coachSignalReason}>{signal.reason}</p>
              {actionUrls[signal.actionTarget] && (
                <Link
                  className="table-button table-button-secondary"
                  data-testid={`coach-signal-action-${signal.actionTarget}`}
                  to={actionUrls[signal.actionTarget]}
                  style={styles.coachSignalAction}
                >
                  {actionLabels[signal.actionTarget] || "Ver contexto"}
                </Link>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="app-empty-state" data-testid="coach-workflow-signals-empty" style={executionHistoryStyles.stateBox}>
          Sem sinais de acompanhamento para este resumo.
        </div>
      )}
    </section>
  );
}

function StudentAccessPanel({
  aluno,
  accessRequestAlunoId = "",
  onLiberarAcesso,
  onReenviarConvite,
  onAtualizarEmailAcesso,
  onRemoverEmailAcesso,
  onReativarAcesso,
  onRevogarAcesso,
  onSuspenderAcesso,
  styles,
}) {
  const acesso = normalizeStudentAccessState({
    status: aluno.studentAccessStatus,
    email: aluno.studentAccessEmail,
    hasStudentUser: Boolean(aluno.studentUserId),
    invitedAt: aluno.studentAccessInvitedAt,
    activatedAt: aluno.studentAccessActivatedAt,
    suspendedAt: aluno.studentAccessSuspendedAt,
    revokedAt: aluno.studentAccessRevokedAt,
    reason: aluno.studentAccessReason,
  });
  const emailRef = useRef(null);
  const [editingEmail, setEditingEmail] = useState(false);
  const actions = getStudentAccessActions(acesso);
  const accessBusy = accessRequestAlunoId === aluno.id;

  return (
    <section
      className="aluno-details-section"
      data-testid="student-access-panel"
      id="student-access-panel"
      style={styles.studentAccessPanel}
    >
      <div style={styles.studentAccessHeader}>
        <div>
          <h3>Acesso ao Aruka</h3>
          <p style={styles.resumoLista}>Controle manual da área do aluno.</p>
        </div>
        <span style={{ ...styles.studentAccessBadge, ...studentAccessTone(acesso.tone) }}>
          {acesso.label}
        </span>
      </div>

      <label style={styles.studentAccessField}>
        <span>E-mail de acesso</span>
        <input
          aria-label="E-mail de acesso ao Aruka"
          defaultValue={acesso.email}
          disabled={!actions.includes("invite") && !actions.includes("activate") && !editingEmail}
          key={`${aluno.id}-${acesso.email}-${acesso.status}`}
          placeholder="aluno@email.com"
          ref={emailRef}
          style={styles.studentAccessInput}
          type="email"
        />
      </label>

      {acesso.reason && <p style={styles.studentAccessReason}>{acesso.reason}</p>}

      {acesso.status === "invited" && (
        <p data-testid="student-access-pending-note" style={styles.studentAccessReason}>
          Convite pendente. Reenvie se o aluno nao recebeu o e-mail ou se o convite expirou.
        </p>
      )}

      <div style={styles.studentAccessActions}>
        {actions.includes("invite") && (
          <button
            className="table-button table-button-primary"
            data-testid="student-access-invite"
            disabled={accessBusy}
            onClick={() => onLiberarAcesso?.(aluno, emailRef.current?.value || "")}
            type="button"
          >
            {accessBusy ? "Enviando..." : "Enviar convite"}
          </button>
        )}
        {actions.includes("resend_invite") && (
          <button
            className="table-button table-button-primary"
            data-testid="student-access-resend"
            disabled={accessBusy}
            onClick={() => onReenviarConvite?.(aluno)}
            type="button"
          >
            {accessBusy ? "Reenviando..." : "Reenviar convite"}
          </button>
        )}
        {actions.includes("edit_email") && !editingEmail && (
          <button className="table-button table-button-secondary" data-testid="student-access-edit-email" disabled={accessBusy} onClick={() => setEditingEmail(true)} type="button">Editar e-mail</button>
        )}
        {editingEmail && (
          <>
            <button className="table-button table-button-primary" data-testid="student-access-save-email" disabled={accessBusy} onClick={() => { onAtualizarEmailAcesso?.(aluno, emailRef.current?.value || ""); setEditingEmail(false); }} type="button">Salvar</button>
            <button className="table-button table-button-secondary" data-testid="student-access-cancel-email" disabled={accessBusy} onClick={() => { if (emailRef.current) emailRef.current.value = acesso.email; setEditingEmail(false); }} type="button">Cancelar</button>
          </>
        )}
        {actions.includes("remove_email") && (
          <button className="table-button table-button-secondary" data-testid="student-access-remove-email" disabled={accessBusy} onClick={() => onRemoverEmailAcesso?.(aluno)} type="button">Remover e-mail</button>
        )}
        {actions.includes("activate") && (
          <button
            className="table-button table-button-primary"
            data-testid="student-access-activate"
            onClick={() => onLiberarAcesso?.(aluno, emailRef.current?.value || "")}
            type="button"
          >
            Ativar acesso
          </button>
        )}
        {actions.includes("suspend") && (
          <button
            className="table-button table-button-secondary"
            data-testid="student-access-suspend"
            onClick={() => onSuspenderAcesso?.(aluno)}
            type="button"
          >
            Suspender acesso
          </button>
        )}
        {actions.includes("reactivate") && (
          <button
            className="table-button table-button-primary"
            data-testid="student-access-reactivate"
            onClick={() => onReativarAcesso?.(aluno)}
            type="button"
          >
            Reativar acesso
          </button>
        )}
        {actions.includes("revoke") && (
          <button
            className="table-button table-button-secondary"
            data-testid="student-access-revoke"
            onClick={() => onRevogarAcesso?.(aluno)}
            type="button"
          >
            Revogar acesso
          </button>
        )}
      </div>
    </section>
  );
}

function StudentExecutionHistoryPanel({ execucoesState, styles }) {
  if (!execucoesState || execucoesState.status === "idle" || execucoesState.status === "loading") {
    return (
      <section className="aluno-details-section" data-testid="student-execution-history" style={styles.resumoOperacional}>
        <ExecutionHistoryHeader />
        <div className="app-loading" data-testid="student-execution-history-loading" style={executionHistoryStyles.stateBox}>
          Carregando execuções...
        </div>
      </section>
    );
  }

  if (execucoesState.status === "error") {
    return (
      <section className="aluno-details-section" data-testid="student-execution-history" style={styles.resumoOperacional}>
        <ExecutionHistoryHeader />
        <div className="app-empty-state" data-testid="student-execution-history-error" style={executionHistoryStyles.stateBox}>
          Não foi possível carregar o histórico de execução agora.
        </div>
      </section>
    );
  }

  const history = buildExecutionHistorySummary(execucoesState.data || []);
  const progressionBySession = new Map(
    buildExecutionProgressionForSessions(execucoesState.data || []).map((item) => [item.sessionId, item])
  );
  const frequency = buildExecutionSessionFrequency(execucoesState.data || []);

  return (
    <section className="aluno-details-section" data-testid="student-execution-history" style={styles.resumoOperacional}>
      <ExecutionHistoryHeader />
      <div style={executionHistoryStyles.frequency} data-testid="student-execution-frequency">
        <span>{pluralizePt(frequency.completed7d, "sessão concluída nos últimos 7 dias", "sessões concluídas nos últimos 7 dias")}</span>
        <span>{pluralizePt(frequency.completed30d, "sessão concluída nos últimos 30 dias", "sessões concluídas nos últimos 30 dias")}</span>
      </div>
      {history.length ? (
        <div style={executionHistoryStyles.grid}>
          {(execucoesState.data || []).map((session) => {
            const item = buildExecutionHistorySummary(session);
            return (
            <article key={item.id} style={styles.resumoIndicador} data-testid="student-execution-history-item">
              <span style={styles.infoLabel}>{item.statusLabel}</span>
              <strong style={styles.infoValor}>{item.workoutTitle}</strong>
              <p style={styles.resumoIndicadorTexto}>
                {item.dayName} - {item.dateLabel}
              </p>
              <p style={styles.resumoIndicadorTexto}>
                {pluralizePt(item.exerciseCount, "exercício", "exercícios")}, {pluralizePt(item.completedSetCount, "série concluída", "séries concluídas")}
              </p>
              <details data-testid="professional-execution-history-details" style={executionHistoryStyles.details}>
                <summary style={executionHistoryStyles.summary}>Ver detalhes</summary>
                <ProfessionalExecutionSessionDetails session={session} styles={styles} />
              </details>
              <ExecutionProgressionDetails progression={progressionBySession.get(item.id)} styles={styles} />
            </article>
            );
          })}
        </div>
      ) : (
        <div className="app-empty-state" data-testid="student-execution-history-empty" style={executionHistoryStyles.stateBox}>
          Nenhuma execução registrada por este aluno ainda.
        </div>
      )}
    </section>
  );
}

function ExecutionProgressionDetails({ progression, styles }) {
  const exercises = (progression?.exercises || []).slice(0, 3);
  if (!exercises.length) return null;

  return (
    <div style={executionHistoryStyles.exerciseDetails} data-testid="professional-execution-progression">
      {exercises.map((exercise) => (
        <div key={exercise.exerciseId || exercise.exerciseName} style={executionHistoryStyles.exerciseDetail}>
          <strong style={styles.infoValor}>{exercise.exerciseName}</strong>
          <span style={styles.resumoIndicadorTexto}>Realizado: {formatSetReference(exercise.currentBestSet) || "sem série concluída"}</span>
          <span style={styles.resumoIndicadorTexto}>
            {formatProfessionalReference(exercise)}
          </span>
        </div>
      ))}
    </div>
  );
}

function ProfessionalExecutionSessionDetails({ session, styles }) {
  const exercises = (session?.exercises || []).filter((exercise) => getCompletedExerciseSets(exercise).length);
  if (!exercises.length) {
    return <p style={styles.resumoIndicadorTexto}>Sem séries realizadas para detalhar.</p>;
  }

  return (
    <div style={executionHistoryStyles.exerciseDetails} data-testid="professional-execution-set-details">
      {exercises.map((exercise) => (
        <div key={exercise.id || exercise.name} style={executionHistoryStyles.exerciseDetail}>
          <strong style={styles.infoValor}>{exercise.name}</strong>
          <span style={styles.resumoIndicadorTexto}>
            Prescrito: {[exercise.prescribedSeries ? `${exercise.prescribedSeries} séries` : "", exercise.prescribedReps ? `${exercise.prescribedReps} reps` : "", exercise.prescribedLoad ? `carga prescrita ${exercise.prescribedLoad}` : ""].filter(Boolean).join(" - ") || "não informado"}
          </span>
          <span style={styles.resumoIndicadorTexto}>Realizado:</span>
          {getCompletedExerciseSets(exercise).map((set) => (
            <span key={set.setNumber} style={styles.resumoIndicadorTexto} data-testid="professional-execution-set">
              Série {set.setNumber} - {formatPerformedSetLine(set)}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function formatProfessionalReference(exercise) {
  if (!exercise || exercise.signal === EXECUTION_PROGRESS_SIGNAL.FIRST_RECORD) {
    return "Primeiro registro deste exercício.";
  }
  if (!exercise.previousBestSet) {
    return "Sem execução anterior comparável.";
  }
  const pieces = [`Última execução registrada: ${formatSetReference(exercise.previousBestSet)}`];
  if (exercise.reason) pieces.push(exercise.reason);
  if (exercise.previousBestSet.rir !== "") pieces.push(`RIR ${exercise.previousBestSet.rir}`);
  if (exercise.previousBestSet.rpe !== "") pieces.push(`RPE ${exercise.previousBestSet.rpe}`);
  return pieces.join(" - ");
}

function ExecutionHistoryHeader() {
  return (
    <div style={executionHistoryStyles.header}>
      <div>
        <h3 style={executionHistoryStyles.title}>Histórico de execução</h3>
        <p style={executionHistoryStyles.description}>Leitura recente dos treinos registrados pelo aluno.</p>
      </div>
      <HistoryIcon size={20} aria-hidden="true" />
    </div>
  );
}

function pluralizePt(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function studentAccessTone(tone) {
  if (tone === "success") return { background: "#dcfce7", color: "#166534" };
  if (tone === "warning") return { background: "#fef3c7", color: "#92400e" };
  if (tone === "danger") return { background: "#fee2e2", color: "#991b1b" };
  if (tone === "info") return { background: "#dbeafe", color: "#1d4ed8" };
  return { background: "#f3f4f6", color: "#374151" };
}

function ResumoIndicador({ indicador, testId, styles }) {
  return (
    <article data-state={indicador.tom} data-testid={testId} style={styles.resumoIndicador}>
      <span style={styles.infoLabel}>{indicador.titulo}</span>
      <strong style={styles.infoValor}>{indicador.estado}</strong>
      <p style={styles.resumoIndicadorTexto}>{indicador.detalhe}</p>
    </article>
  );
}

function InfoResponsivo({ label, valor, styles }) {
  return (
    <div className="aluno-details-info" style={styles.infoItem}>
      <span style={styles.infoLabel}>{label}</span>
      <strong style={styles.infoValor}>{valor || "Não informado"}</strong>
    </div>
  );
}

function Campo({ error = "", errorId = "", label, children, styles }) {
  return (
    <label style={styles.campoGrupo}>
      <span style={styles.labelCampo}>{label}</span>
      {children}
      {error && (
        <span data-testid={errorId} id={errorId} style={styles.mensagemErroCampo}>
          {error}
        </span>
      )}
    </label>
  );
}

function Info({ label, valor, styles }) {
  return (
    <div style={styles.infoItem}>
      <span style={styles.infoLabel}>{label}</span>
      <strong style={styles.infoValor}>{valor || "-"}</strong>
    </div>
  );
}

const executionHistoryStyles = {
  header: {
    alignItems: "flex-start",
    display: "flex",
    gap: "12px",
    justifyContent: "space-between",
  },
  title: {
    fontSize: "16px",
    margin: 0,
  },
  description: {
    color: "#6b7280",
    fontSize: "14px",
    lineHeight: 1.45,
    margin: "5px 0 0",
  },
  grid: {
    display: "grid",
    gap: "10px",
    gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
  },
  frequency: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    color: "#374151",
    fontSize: "13px",
    fontWeight: 700,
  },
  exerciseDetails: {
    borderTop: "1px solid #e5e7eb",
    display: "grid",
    gap: "8px",
    marginTop: "10px",
    paddingTop: "10px",
  },
  details: {
    display: "grid",
    gap: "8px",
    marginTop: "8px",
  },
  summary: {
    color: "#1d4ed8",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: 800,
  },
  exerciseDetail: {
    display: "grid",
    gap: "3px",
  },
  stateBox: {
    borderRadius: "8px",
    padding: "12px",
  },
};

const styles = {
  formGrid: {
    display: "grid",
    gap: "14px",
    maxWidth: "620px",
    width: "100%",
  },
  formScroll: {
    minHeight: 0,
    overflowX: "clip",
    overflowY: "auto",
    padding: "20px 24px",
  },
  formFooter: {
    alignItems: "center",
    borderTop: "1px solid #e5e7eb",
    display: "flex",
    flex: "0 0 auto",
    gap: "10px",
    justifyContent: "flex-end",
    padding: "14px 24px",
  },
  conteudo: {
    padding: "24px",
    marginLeft: "260px",
    width: "calc(100% - 260px)",
  },
  listaCard: {
    background: "white",
    border: "1px solid #e5e7eb",
    borderRadius: "8px",
    padding: "22px",
  },
  planoAviso: {
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    gap: "14px",
    justifyContent: "space-between",
    padding: "16px",
  },
  planoAvisoTexto: {
    display: "grid",
    gap: "5px",
    minWidth: 0,
  },
  planoAvisoTitulo: {
    color: "#111827",
    fontSize: "16px",
    margin: 0,
  },
  planoAvisoDescricao: {
    fontSize: "14px",
    lineHeight: 1.5,
    margin: 0,
    maxWidth: "720px",
  },
  listaTopo: {
    display: "flex",
    justifyContent: "space-between",
    gap: "20px",
    alignItems: "end",
    flexWrap: "wrap",
    marginBottom: "18px",
  },
  resumoLista: {
    color: "#6b7280",
    fontSize: "14px",
    marginTop: "6px",
  },
  filtros: {
    display: "grid",
    gridTemplateColumns:
      "minmax(220px, 1fr) minmax(170px, 220px) minmax(170px, 220px) auto",
    gap: "10px",
    alignItems: "center",
    width: "100%",
    maxWidth: "820px",
  },
  campoFiltro: {
    minWidth: 0,
  },
  campoGrupo: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    minWidth: 0,
  },
  labelCampo: {
    color: "#374151",
    fontSize: "13px",
    fontWeight: "700",
  },
  campo: {
    width: "100%",
    maxWidth: "100%",
    minWidth: 0,
    minHeight: "42px",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    boxSizing: "border-box",
    padding: "9px 11px",
    background: "white",
    color: "#111827",
    outline: "none",
  },
  campoErro: {
    border: "1px solid #dc2626",
    boxShadow: "0 0 0 1px rgba(220, 38, 38, 0.18)",
  },
  mensagemErroCampo: {
    color: "#b91c1c",
    fontSize: "12px",
    fontWeight: "700",
    lineHeight: 1.35,
    overflowWrap: "anywhere",
  },
  tabela: {
    width: "100%",
    borderCollapse: "collapse",
    background: "white",
    borderRadius: "8px",
    overflow: "hidden",
  },
  linhaCabecalho: {
    background: "#111827",
    color: "white",
  },
  tabelaHeader: {
    padding: "12px",
    textAlign: "left",
    fontSize: "13px",
  },
  tabelaCelula: {
    padding: "12px",
    borderBottom: "1px solid #e5e7eb",
    fontSize: "14px",
  },
  estadoVazio: {
    padding: "12px",
    borderBottom: "1px solid #e5e7eb",
    fontSize: "14px",
    color: "#6b7280",
    textAlign: "center",
  },
  botaoPrimario: {
    background: "#111827",
    color: "white",
    border: "none",
    padding: "11px 14px",
    borderRadius: "8px",
    cursor: "pointer",
    fontWeight: "700",
  },
  botaoSecundario: {
    background: "#e5e7eb",
    color: "#111827",
    border: "none",
    padding: "8px 12px",
    borderRadius: "6px",
    cursor: "pointer",
  },
  erroBox: {
    background: "#fef2f2",
    border: "1px solid #fecaca",
    borderRadius: "8px",
    color: "#991b1b",
    fontSize: "14px",
    fontWeight: "700",
    marginTop: "16px",
    padding: "12px",
  },
  modalOverlay: {
    position: "fixed",
    inset: 0,
    zIndex: 1200,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "24px",
    background: "rgba(17, 24, 39, 0.55)",
  },
  modal: {
    width: "min(680px, 100%)",
    height: "min(760px, calc(100dvh - 48px))",
    maxHeight: "calc(100dvh - 48px)",
    overflow: "hidden",
    background: "white",
    borderRadius: "8px",
    boxShadow: "0 24px 70px rgba(15, 23, 42, 0.28)",
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
  },
  modalTopo: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: "16px",
    flex: "0 0 auto",
    padding: "24px 24px 0",
  },
  detalhesAluno: {
    marginTop: "24px",
    background: "white",
    border: "1px solid #e5e7eb",
    borderRadius: "8px",
    padding: "20px",
  },
  detalhesTopo: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "16px",
    marginBottom: "18px",
  },
  detalhesTitulo: {
    margin: 0,
    fontSize: "20px",
  },
  detalhesGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "12px",
  },
  resumoOperacional: {
    display: "grid",
    gap: "14px",
  },
  resumoOperacionalTopo: {
    alignItems: "flex-start",
    display: "flex",
    flexWrap: "wrap",
    gap: "12px",
    justifyContent: "space-between",
  },
  resumoIndicadoresGrid: {
    display: "grid",
    gap: "10px",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
  },
  resumoIndicador: {
    background: "#f9fafb",
    border: "1px solid #e5e7eb",
    borderRadius: "8px",
    minWidth: 0,
    padding: "12px",
  },
  resumoIndicadorTexto: {
    color: "#4b5563",
    fontSize: "13px",
    lineHeight: 1.4,
    margin: "6px 0 0",
    overflowWrap: "anywhere",
  },
  acoesContextuais: {
    display: "grid",
    gap: "12px",
  },
  coachSignalsPanel: {
    display: "grid",
    gap: "14px",
  },
  coachSignalsGrid: {
    display: "grid",
    gap: "10px",
    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
  },
  coachSignalCard: {
    background: "#f9fafb",
    border: "1px solid #e5e7eb",
    borderRadius: "8px",
    display: "grid",
    gap: "8px",
    minWidth: 0,
    padding: "12px",
  },
  coachSignalHeader: {
    alignItems: "flex-start",
    display: "grid",
    gap: "5px",
  },
  coachSignalReason: {
    color: "#6b7280",
    fontSize: "13px",
    lineHeight: 1.4,
    margin: 0,
    overflowWrap: "anywhere",
  },
  coachSignalAction: {
    justifySelf: "start",
    marginTop: "2px",
    textDecoration: "none",
  },
  acoesContextuaisGrid: {
    display: "grid",
    gap: "10px",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
  },
  acaoContextualLink: {
    alignItems: "center",
    display: "inline-flex",
    justifyContent: "center",
    minHeight: "42px",
    textAlign: "center",
    textDecoration: "none",
    whiteSpace: "normal",
  },
  studentAccessPanel: {
    display: "grid",
    gap: "14px",
  },
  studentAccessHeader: {
    alignItems: "flex-start",
    display: "flex",
    flexWrap: "wrap",
    gap: "12px",
    justifyContent: "space-between",
  },
  studentAccessBadge: {
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: "800",
    padding: "6px 10px",
  },
  studentAccessField: {
    display: "grid",
    gap: "8px",
    fontSize: "13px",
    fontWeight: "700",
  },
  studentAccessInput: {
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    boxSizing: "border-box",
    minHeight: "44px",
    padding: "10px 12px",
    width: "100%",
  },
  studentAccessReason: {
    background: "#f8fafc",
    border: "1px solid #e5e7eb",
    borderRadius: "8px",
    color: "#4b5563",
    margin: 0,
    padding: "10px 12px",
  },
  studentAccessActions: {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
  },
  infoItem: {
    border: "1px solid #eef2f7",
    borderRadius: "8px",
    padding: "12px",
    background: "#f9fafb",
  },
  infoLabel: {
    display: "block",
    color: "#6b7280",
    fontSize: "12px",
    fontWeight: "700",
    marginBottom: "4px",
    textTransform: "uppercase",
  },
  infoValor: {
    color: "#111827",
    fontSize: "14px",
  },
};

export default AlunosList;
