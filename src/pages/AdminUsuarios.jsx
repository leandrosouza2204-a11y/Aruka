import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import Sidebar from "../components/Sidebar";
import EmptyState from "../components/EmptyState";
import LoadingState from "../components/LoadingState";
import LoadingFallback from "../components/LoadingFallback";
import PageHero from "../components/PageHero";
import AccessibleModal from "../components/AccessibleModal";
import TableActions, { TableActionItem } from "../components/TableActions";
import TableScrollFrame from "../components/TableScrollFrame";
import { useConfirm } from "../hooks/useConfirm";
import { formatarData } from "../data/alunosUtils";
import {
  COMMERCIAL_FILTERS,
  buildCommercialAccountState,
  buildCommercialSummary,
  usuarioMatchesCommercialFilter,
  validateCommercialSubscriptionInput,
} from "../features/adminCommercial/utils/commercialAccountState";
import {
  atualizarPerfilAdmin,
  bloquearUsuarioAdmin,
  executarLifecycleAssinaturaAdmin,
  liberarAssinanteAdmin,
  liberarBetaAdmin,
  listarUsuariosAdmin,
  transferirAcessoAdmin,
  upsertAssinaturaAdmin,
} from "../services/adminService";
import { useToast } from "../hooks/useToast";

const AdminUsuarioModal = lazy(() => import("../components/AdminUsuarioModal"));

function AdminUsuarios() {
  const [usuarios, setUsuarios] = useState([]);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [usuarioEditando, setUsuarioEditando] = useState(null);
  const [usuarioTransferindo, setUsuarioTransferindo] = useState(null);
  const toast = useToast();
  const { confirmar } = useConfirm();

  useEffect(() => {
    carregarUsuarios();
  }, []);

  async function carregarUsuarios() {
    setCarregando(true);
    setErro("");

    try {
      const lista = await listarUsuariosAdmin();
      setUsuarios(lista);
    } catch (error) {
      setErro(error.message || "Não foi possível carregar usuários.");
      setUsuarios([]);
    } finally {
      setCarregando(false);
    }
  }

  const resumo = useMemo(() => {
    return buildCommercialSummary(usuarios);
  }, [usuarios]);

  const usuariosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return usuarios.filter((usuario) => {
      const combinaBusca =
        usuario.nome.toLowerCase().includes(termo) ||
        usuario.email.toLowerCase().includes(termo);
      const combinaFiltro =
        filtro === "todos" || usuarioMatchesCommercialFilter(usuario, filtro);

      return combinaBusca && combinaFiltro;
    });
  }, [busca, filtro, usuarios]);

  async function executarAcao(acao, mensagemSucesso) {
    setErro("");
    setMensagem("");
    setSalvando(true);

    try {
      await acao();
      await carregarUsuarios();
      setMensagem(mensagemSucesso);
      toast.sucesso("Ação concluída", mensagemSucesso);
    } catch (error) {
      console.error(error);
      setErro(error.message || "Não foi possível concluir a ação.");
      toast.erro("Não foi possível concluir a ação", "Tente novamente em alguns instantes.");
    } finally {
      setSalvando(false);
    }
  }

  async function salvarEdicao(dados) {
    if (!usuarioEditando) return;

    const validation = validateCommercialSubscriptionInput(dados.assinatura || {});
    if (!validation.valid) {
      setErro(validation.errors[0]);
      return;
    }

    await executarAcao(async () => {
      await atualizarPerfilAdmin(usuarioEditando.userId, {
        nome: dados.nome,
        role: dados.role,
        tipoAcesso: dados.tipoAcesso,
        status: dados.status,
      });

      await upsertAssinaturaAdmin(usuarioEditando.userId, dados.assinatura);
      setUsuarioEditando(null);
    }, "Usuário atualizado com sucesso.");
  }

  async function liberarComoBeta(usuario) {
    const confirmado = await confirmar({
      titulo: "Liberar acesso beta?",
      descricao: "O usuário passará a acessar a Aruka como beta ativo.",
      textoConfirmar: "Liberar beta",
    });

    if (!confirmado) return;

    executarAcao(
      () => liberarBetaAdmin(usuario.userId),
      "Usuário liberado como beta."
    );
  }

  async function liberarComoAssinante(usuario) {
    const confirmado = await confirmar({
      titulo: "Liberar como assinante?",
      descricao: "O usuário terá assinatura ativa por um novo ciclo mensal.",
      textoConfirmar: "Liberar assinante",
    });

    if (!confirmado) return;

    const hoje = new Date();
    const vencimento = new Date(hoje);
    vencimento.setMonth(vencimento.getMonth() + 1);

    executarAcao(
      () =>
        liberarAssinanteAdmin(
          usuario.userId,
          usuario.assinaturaPlano || "Mensal",
          hoje.toISOString().split("T")[0],
          vencimento.toISOString().split("T")[0]
        ),
      "Usuário liberado como assinante."
    );
  }

  async function tornarAdmin(usuario) {
    const confirmado = await confirmar({
      titulo: "Promover usuário a admin?",
      descricao: "O usuário poderá gerenciar acessos, assinaturas e permissões administrativas.",
      textoConfirmar: "Promover admin",
    });

    if (!confirmado) return;

    executarAcao(
      () =>
        atualizarPerfilAdmin(usuario.userId, {
          nome: usuario.nome,
          role: "admin",
          tipoAcesso: "admin",
          status: "ativo",
        }),
      "Usuário promovido a admin."
    );
  }

  async function removerAdmin(usuario) {
    const confirmado = await confirmar({
      titulo: "Remover permissão de admin?",
      descricao: "O usuário perderá acesso às áreas administrativas.",
      textoConfirmar: "Remover admin",
    });

    if (!confirmado) return;

    executarAcao(
      () =>
        atualizarPerfilAdmin(usuario.userId, {
          nome: usuario.nome,
          role: "user",
          tipoAcesso: "pendente",
          status: "ativo",
        }),
      "Permissao de admin removida."
    );
  }

  async function bloquearUsuario(usuario) {
    const confirmado = await confirmar({
      titulo: "Bloquear usuário?",
      descricao: "O usuário perderá o acesso ao sistema até ser reativado.",
      textoConfirmar: "Bloquear",
    });

    if (!confirmado) return;

    executarAcao(
      () => bloquearUsuarioAdmin(usuario.userId),
      "Usuário bloqueado."
    );
  }

  async function reativarUsuario(usuario) {
    const confirmado = await confirmar({
      titulo: "Reativar usuário?",
      descricao: "O usuário voltará a ter status ativo no sistema.",
      textoConfirmar: "Reativar",
    });

    if (!confirmado) return;

    executarAcao(
      () =>
        atualizarPerfilAdmin(usuario.userId, {
          nome: usuario.nome,
          role: usuario.role,
          tipoAcesso: usuario.tipoAcesso === "bloqueado" ? "pendente" : usuario.tipoAcesso,
          status: "ativo",
        }),
      "Usuário reativado."
    );
  }

  async function cancelarAssinatura(usuario) {
    const confirmado = await confirmar({
      titulo: "Cancelar assinatura?",
      descricao: "A assinatura do usuário será marcada como cancelada.",
      textoConfirmar: "Cancelar assinatura",
    });

    if (!confirmado) return;

    executarAcao(
      () =>
        upsertAssinaturaAdmin(usuario.userId, {
          plano: usuario.assinaturaPlano || "pendente",
          status: "cancelado",
          dataInicio: usuario.dataInicio || null,
          dataVencimento: usuario.dataVencimento || null,
        }),
      "Assinatura cancelada."
    );
  }

  async function executarLifecycle(usuario, action, titulo, descricao, textoConfirmar, mensagemSucesso, extras = {}) {
    const confirmado = await confirmar({ titulo, descricao, textoConfirmar });
    if (!confirmado) return;

    const hoje = new Date();
    const vencimento = new Date(hoje);
    vencimento.setMonth(vencimento.getMonth() + 1);
    const grace = new Date(hoje);
    grace.setDate(grace.getDate() + 7);

    executarAcao(
      () =>
        executarLifecycleAssinaturaAdmin(usuario.userId, action, {
          plano: usuario.assinaturaPlano || "Mensal",
          dataInicio: hoje.toISOString().split("T")[0],
          dataVencimento: vencimento.toISOString().split("T")[0],
          graceUntil: grace.toISOString().split("T")[0],
          ...extras,
        }),
      mensagemSucesso
    );
  }

  function limparFiltros() {
    setBusca("");
    setFiltro("todos");
  }

  async function transferirAcesso({ novoEmail }) {
    if (!usuarioTransferindo) return;

    await executarAcao(async () => {
      await transferirAcessoAdmin(usuarioTransferindo.userId, novoEmail);
      setUsuarioTransferindo(null);
    }, "Acesso transferido com sucesso. O usuário deverá acessar usando o novo e-mail.");
  }

  return (
    <div className="app-shell" style={{ display: "flex" }}>
      <Sidebar />

      <main className="admin-users-page app-main page-container" style={conteudo}>
        <PageHero
          variant="operational"
          eyebrow="ADMINISTRAÇÃO"
          title="Operação comercial"
          description="Acompanhe liberações beta, assinaturas, vencimentos e bloqueios de profissionais."
          actions={
            <button type="button" className="app-button app-button-secondary" onClick={carregarUsuarios} disabled={carregando} aria-busy={carregando}>
              Atualizar lista
            </button>
          }
        />

        <div className="admin-summary-grid" style={cards} aria-label="Resumo das contas comerciais">
          <CardResumo titulo="Total" valor={resumo.total} />
          <CardResumo titulo="Aguardando" valor={resumo.aguardando} tone="warning" />
          <CardResumo titulo="Ativos" valor={resumo.ativos} tone="success" />
          <CardResumo titulo="Beta/Teste" valor={resumo.betaTeste} tone="info" />
          <CardResumo
            titulo="Próximos do vencimento"
            valor={resumo.proximosVencimento}
            tone="warning"
          />
          <CardResumo titulo="Em tolerância" valor={resumo.grace} tone="warning" />
          <CardResumo titulo="Suspensos" valor={resumo.suspensos} tone="danger" />
          <CardResumo
            titulo="Cancelamento agendado"
            valor={resumo.cancelamentoAgendado}
            tone="muted"
          />
          <CardResumo titulo="Vencidos" valor={resumo.vencidos} tone="danger" />
          <CardResumo titulo="Cancelados" valor={resumo.cancelados} tone="muted" />
          <CardResumo titulo="Bloqueados" valor={resumo.bloqueados} tone="danger" />
        </div>

        <div className="admin-operational-note" style={avisoOperacional}>
          Pagamentos SaaS são confirmados fora do Aruka. O acesso
          dos alunos continua independente do estado comercial do profissional.
        </div>

        {erro && <div className="app-error" role="alert">{erro}</div>}
        {mensagem && <div className="app-success" role="status">{mensagem}</div>}

        <section className="app-card admin-users-panel" style={painel} aria-busy={carregando}>
          <div style={listaTopo}>
            <div>
              <h2>Profissionais e contas comerciais</h2>
              <p style={subtituloLista}>
                {usuariosFiltrados.length} de {usuarios.length} usuários exibidos
              </p>
            </div>

            <div className="app-filter-grid admin-filters">
              <input
                className="app-input"
                aria-label="Buscar usuários por nome ou e-mail"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por nome ou e-mail"
                style={campoFiltro}
              />

              <select
                className="app-select"
                aria-label="Filtrar usuários por situação comercial"
                value={filtro}
                onChange={(e) => setFiltro(e.target.value)}
                style={campoFiltro}
              >
                {COMMERCIAL_FILTERS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {acentuarTextoComercial(item.label)}
                  </option>
                ))}
              </select>

              <button type="button" className="app-button app-button-secondary" onClick={limparFiltros}>
                Limpar
              </button>
            </div>
          </div>

          <TableScrollFrame className="admin-table-scroll app-table-scroll desktop-table" label="Tabela de usuários" style={tabelaScroll}>
            <table className="app-table" style={tabela}>
              <thead>
                <tr style={linhaCabecalho}>
                  <th style={th}>Profissional</th>
                  <th style={th}>Estado comercial</th>
                  <th style={th}>Assinatura</th>
                  <th style={th}>Atenção</th>
                  <th style={th}>Criado em</th>
                  <th style={th}>Início</th>
                  <th style={th}>Vencimento</th>
                  <th style={th}>Ações</th>
                </tr>
              </thead>

              <tbody>
                {carregando ? (
                  <tr>
                    <td style={estadoVazio} colSpan="8">
                      <LoadingState texto="Carregando usuários..." />
                    </td>
                  </tr>
                ) : erro && usuarios.length === 0 ? null : usuariosFiltrados.length === 0 ? (
                  <tr>
                    <td style={estadoVazio} colSpan="8">
                      <EmptyState
                        titulo="Nenhum usuário encontrado."
                        descricao="Ajuste a busca ou o filtro para localizar usuários cadastrados."
                      />
                    </td>
                  </tr>
                ) : (
                  usuariosFiltrados.map((usuario) => (
                    <UsuarioLinha
                      key={usuario.userId}
                      salvando={salvando}
                      usuario={usuario}
                      onAssinante={liberarComoAssinante}
                      onBeta={liberarComoBeta}
                      onBloquear={bloquearUsuario}
                      onCancelarAssinatura={cancelarAssinatura}
                      onEditar={(usuario) => { setErro(""); setUsuarioEditando(usuario); }}
                      onLifecycle={executarLifecycle}
                      onReativar={reativarUsuario}
                      onRemoverAdmin={removerAdmin}
                      onTornarAdmin={tornarAdmin}
                      onTransferir={(usuario) => { setErro(""); setUsuarioTransferindo(usuario); }}
                    />
                  ))
                )}
              </tbody>
            </table>
          </TableScrollFrame>

          <div className="mobile-card-list admin-users-mobile-list">
            {carregando ? (
              <div className="mobile-list-card">
                <LoadingState texto="Carregando usuários..." />
              </div>
            ) : erro && usuarios.length === 0 ? null : usuariosFiltrados.length === 0 ? (
              <div className="mobile-list-card">
                <EmptyState
                  titulo="Nenhum usuário encontrado."
                  descricao="Ajuste a busca ou o filtro para localizar usuários cadastrados."
                />
              </div>
            ) : (
              usuariosFiltrados.map((usuario) => (
                <UsuarioCard
                  key={usuario.userId}
                  salvando={salvando}
                  usuario={usuario}
                  onAssinante={liberarComoAssinante}
                  onBeta={liberarComoBeta}
                  onBloquear={bloquearUsuario}
                  onCancelarAssinatura={cancelarAssinatura}
                  onEditar={(usuario) => { setErro(""); setUsuarioEditando(usuario); }}
                  onLifecycle={executarLifecycle}
                  onReativar={reativarUsuario}
                  onRemoverAdmin={removerAdmin}
                  onTornarAdmin={tornarAdmin}
                  onTransferir={(usuario) => { setErro(""); setUsuarioTransferindo(usuario); }}
                />
              ))
            )}
          </div>
        </section>
      </main>

      {usuarioEditando && (
        <Suspense fallback={<LoadingFallback texto="Carregando formulário..." variant="modal" />}>
          <AdminUsuarioModal
            erroExterno={erro}
            usuario={usuarioEditando}
            onClose={() => setUsuarioEditando(null)}
            onSave={salvarEdicao}
            salvando={salvando}
          />
        </Suspense>
      )}

      {usuarioTransferindo && (
        <TransferirAcessoModal
          erroExterno={erro}
          usuario={usuarioTransferindo}
          onClose={() => setUsuarioTransferindo(null)}
          onSave={transferirAcesso}
          salvando={salvando}
        />
      )}
    </div>
  );
}

function UsuarioLinha({
  salvando,
  usuario,
  onAssinante,
  onBeta,
  onBloquear,
  onCancelarAssinatura,
  onEditar,
  onLifecycle,
  onReativar,
  onRemoverAdmin,
  onTornarAdmin,
  onTransferir,
}) {
  const estado = buildCommercialAccountState(usuario);
  const admin = estado.isAdmin;
  const bloqueado = estado.isBlocked;

  return (
    <tr>
      <td className="cell-wide" style={td}>
        <strong>{usuario.nome || "Sem nome"}</strong>
        <span style={email}>{usuario.email}</span>
      </td>
      <td style={td}>
        <span className={classeBadgeComercial(estado.commercialStatus)}>
          {acentuarTextoComercial(estado.commercialLabel)}
        </span>
        <span style={email}>{estado.accessLabel}</span>
      </td>
      <td style={td}>
        <strong>{estado.subscriptionLabel}</strong>
        <span style={email}>Plano: {estado.plan}</span>
      </td>
      <td style={td}>
        <span className={classeBadgeAtencao(estado.attentionTone)}>
          {acentuarTextoComercial(estado.attentionLabel)}
        </span>
      </td>
      <td style={td}>{formatarData(usuario.createdAt?.split("T")[0])}</td>
      <td style={td}>{estado.startsAt ? formatarData(estado.startsAt) : "-"}</td>
      <td style={td}>{estado.renewalDate ? formatarData(estado.renewalDate) : "-"}</td>
      <td style={td}>
        <div className="table-actions-inline">
          <button
            onClick={() => onEditar(usuario)}
            className="table-button table-button-primary"
          >
            Editar
          </button>
          <TableActions>
            <TableActionItem onClick={() => onBeta(usuario)} disabled={salvando} variant="primary">
              Beta
            </TableActionItem>
            <TableActionItem
              onClick={() => onAssinante(usuario)}
              disabled={salvando}
              variant="primary"
            >
              Liberar assinatura
            </TableActionItem>
            {admin ? (
              <TableActionItem onClick={() => onRemoverAdmin(usuario)} disabled={salvando}>
                Remover admin
              </TableActionItem>
            ) : (
              <TableActionItem
                onClick={() => onTornarAdmin(usuario)}
                disabled={salvando}
                variant="primary"
              >
                Admin
              </TableActionItem>
            )}
            {bloqueado ? (
              <TableActionItem
                onClick={() => onReativar(usuario)}
                disabled={salvando}
                variant="success"
              >
                Reativar
              </TableActionItem>
            ) : (
              <TableActionItem
                onClick={() => onBloquear(usuario)}
                disabled={salvando}
                variant="danger"
              >
                Bloquear
              </TableActionItem>
            )}
            <TableActionItem
              onClick={() => onCancelarAssinatura(usuario)}
              disabled={salvando}
              variant="danger"
            >
              Cancelar assinatura
            </TableActionItem>
            <TableActionItem onClick={() => onLifecycle(usuario, "mark_paid", "Registrar pagamento confirmado?", "Registra pagamento confirmado externamente e libera novo ciclo mensal.", "Registrar pagamento", "Pagamento externo registrado.")} disabled={salvando} variant="success">
              Registrar pagamento confirmado externamente
            </TableActionItem>
            <TableActionItem onClick={() => onLifecycle(usuario, "extend_grace", "Estender tolerância?", "Estende o período de tolerância por 7 dias corridos.", "Estender tolerância", "Período de tolerância estendido.")} disabled={salvando}>
              Estender período de tolerância
            </TableActionItem>
            <TableActionItem onClick={() => onLifecycle(usuario, "suspend_subscription", "Suspender acesso profissional?", "Suspende o acesso do profissional sem alterar acesso dos alunos.", "Suspender acesso", "Assinatura suspensa.")} disabled={salvando} variant="danger">
              Suspender acesso profissional
            </TableActionItem>
            <TableActionItem onClick={() => onLifecycle(usuario, "schedule_cancellation", "Cancelar ao fim do período?", "Agenda o cancelamento para o fim do período atual sem apagar dados.", "Agendar cancelamento", "Cancelamento ao fim do período agendado.")} disabled={salvando}>
              Cancelar ao fim do período
            </TableActionItem>
            <TableActionItem onClick={() => onLifecycle(usuario, "cancel_now", "Cancelar agora?", "Cancela a assinatura imediatamente sem apagar dados ou suspender alunos automaticamente.", "Cancelar agora", "Assinatura cancelada agora.")} disabled={salvando} variant="danger">
              Cancelar agora
            </TableActionItem>
            <TableActionItem onClick={() => onTransferir(usuario)} disabled={salvando}>
              Transferir acesso
            </TableActionItem>
          </TableActions>
        </div>
      </td>
    </tr>
  );
}

function UsuarioCard({
  salvando,
  usuario,
  onAssinante,
  onBeta,
  onBloquear,
  onCancelarAssinatura,
  onEditar,
  onLifecycle,
  onReativar,
  onRemoverAdmin,
  onTornarAdmin,
  onTransferir,
}) {
  const estado = buildCommercialAccountState(usuario);
  const admin = estado.isAdmin;
  const bloqueado = estado.isBlocked;

  return (
    <article className="mobile-list-card admin-user-card">
      <div className="mobile-card-header">
        <div>
          <span className="card-label">Nome</span>
          <strong className="card-value card-title">{usuario.nome || "Sem nome"}</strong>
        </div>
        <span className={classeBadgeComercial(estado.commercialStatus)}>
          {acentuarTextoComercial(estado.commercialLabel)}
        </span>
      </div>

      <div className="card-row card-row-block">
        <span className="card-label">E-mail</span>
        <strong className="card-value card-break">{usuario.email || "-"}</strong>
      </div>
      <div className="card-row">
        <span className="card-label">Acesso</span>
        <span className={classeBadgeAcesso(estado.profileAccess)}>
          {estado.accessLabel}
        </span>
      </div>
      <div className="card-row">
        <span className="card-label">Atenção</span>
        <span className={classeBadgeAtencao(estado.attentionTone)}>
          {acentuarTextoComercial(estado.attentionLabel)}
        </span>
      </div>
      <div className="card-row">
        <span className="card-label">Assinatura</span>
        <strong className="card-value">
          {estado.subscriptionLabel}
        </strong>
      </div>
      <div className="card-row">
        <span className="card-label">Vencimento</span>
        <strong className="card-value">
          {estado.renewalDate ? formatarData(estado.renewalDate) : "-"}
        </strong>
      </div>

      <div className="card-actions">
        <button
          type="button"
          onClick={() => onEditar(usuario)}
          className="table-button table-button-primary"
        >
          Editar
        </button>
        <TableActions label="Ações administrativas">
          <TableActionItem onClick={() => onBeta(usuario)} disabled={salvando} variant="primary">
            Beta
          </TableActionItem>
          <TableActionItem
            onClick={() => onAssinante(usuario)}
            disabled={salvando}
            variant="primary"
          >
            Liberar assinatura
          </TableActionItem>
          {admin ? (
            <TableActionItem onClick={() => onRemoverAdmin(usuario)} disabled={salvando}>
              Remover admin
            </TableActionItem>
          ) : (
            <TableActionItem
              onClick={() => onTornarAdmin(usuario)}
              disabled={salvando}
              variant="primary"
            >
              Admin
            </TableActionItem>
          )}
          {bloqueado ? (
            <TableActionItem
              onClick={() => onReativar(usuario)}
              disabled={salvando}
              variant="success"
            >
              Reativar
            </TableActionItem>
          ) : (
            <TableActionItem
              onClick={() => onBloquear(usuario)}
              disabled={salvando}
              variant="danger"
            >
              Bloquear
            </TableActionItem>
          )}
          <TableActionItem
            onClick={() => onCancelarAssinatura(usuario)}
            disabled={salvando}
            variant="danger"
          >
            Cancelar assinatura
          </TableActionItem>
          <TableActionItem onClick={() => onLifecycle(usuario, "mark_paid", "Registrar pagamento confirmado?", "Registra pagamento confirmado externamente e libera novo ciclo mensal.", "Registrar pagamento", "Pagamento externo registrado.")} disabled={salvando} variant="success">
            Registrar pagamento confirmado externamente
          </TableActionItem>
          <TableActionItem onClick={() => onLifecycle(usuario, "extend_grace", "Estender tolerância?", "Estende o período de tolerância por 7 dias corridos.", "Estender tolerância", "Período de tolerância estendido.")} disabled={salvando}>
            Estender período de tolerância
          </TableActionItem>
          <TableActionItem onClick={() => onLifecycle(usuario, "suspend_subscription", "Suspender acesso profissional?", "Suspende o acesso do profissional sem alterar acesso dos alunos.", "Suspender acesso", "Assinatura suspensa.")} disabled={salvando} variant="danger">
            Suspender acesso profissional
          </TableActionItem>
          <TableActionItem onClick={() => onLifecycle(usuario, "schedule_cancellation", "Cancelar ao fim do período?", "Agenda o cancelamento para o fim do período atual sem apagar dados.", "Agendar cancelamento", "Cancelamento ao fim do período agendado.")} disabled={salvando}>
            Cancelar ao fim do período
          </TableActionItem>
          <TableActionItem onClick={() => onLifecycle(usuario, "cancel_now", "Cancelar agora?", "Cancela a assinatura imediatamente sem apagar dados ou suspender alunos automaticamente.", "Cancelar agora", "Assinatura cancelada agora.")} disabled={salvando} variant="danger">
            Cancelar agora
          </TableActionItem>
          <TableActionItem onClick={() => onTransferir(usuario)} disabled={salvando}>
            Transferir acesso
          </TableActionItem>
        </TableActions>
      </div>
    </article>
  );
}

function TransferirAcessoModal({ usuario, onClose, onSave, salvando, erroExterno }) {
  const [novoEmail, setNovoEmail] = useState("");
  const [identidadeValidada, setIdentidadeValidada] = useState(false);
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState("");

  async function enviar(event) {
    event.preventDefault();
    setErro("");

    const emailNormalizado = novoEmail.trim().toLowerCase();
    const emailAtual = String(usuario.email || "").trim().toLowerCase();

    if (!emailNormalizado) {
      setErro("Informe o novo e-mail.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizado)) {
      setErro("Informe um e-mail válido.");
      return;
    }

    if (emailNormalizado === emailAtual) {
      setErro("O novo e-mail precisa ser diferente do e-mail atual.");
      return;
    }

    if (!identidadeValidada) {
      setErro("Confirme que a identidade do usuário foi validada.");
      return;
    }

    if (confirmacao !== "TRANSFERIR") {
      setErro("Digite TRANSFERIR para confirmar a operação.");
      return;
    }

    await onSave({ novoEmail: emailNormalizado });
  }

  return (
    <AccessibleModal
      isOpen
      onClose={onClose}
      title="Transferir acesso da conta"
      description="Altere o e-mail de login mantendo a conta e os dados vinculados."
      className="professional-form-overlay"
      contentClassName="professional-form-dialog admin-transfer-modal"
      closeOnOverlayClick={false}
      closeOnEscape={!salvando}
      showCloseButton={!salvando}
      data-testid="admin-transfer"
      footer={
        <>
          <button className="app-button app-button-secondary" type="button" onClick={onClose} disabled={salvando}>Cancelar</button>
          <button className="app-button app-button-danger" type="submit" form="admin-transfer-form" disabled={salvando} aria-busy={salvando}>
            {salvando ? "Transferindo..." : "Transferir acesso"}
          </button>
        </>
      }
    >
      <form id="admin-transfer-form" onSubmit={enviar} className="admin-transfer-form">
        {(erro || erroExterno) && <div className="app-error" role="alert">{erro || erroExterno}</div>}
        <div className="admin-transfer-summary" style={resumoTransferencia}>
          <InfoTransferencia label="Nome do usuário" valor={usuario.nome || "Sem nome"} />
          <InfoTransferencia label="E-mail atual" valor={usuario.email} />
          <InfoTransferencia
            label="Estado comercial"
            valor={buildCommercialAccountState(usuario).commercialLabel}
          />
        </div>

        <label style={campoTransferencia}>
          <span style={labelTransferencia}>Novo e-mail</span>
          <input
            type="email"
            value={novoEmail}
            onChange={(event) => setNovoEmail(event.target.value)}
            placeholder="novo@email.com"
            style={inputTransferencia}
            disabled={salvando}
          />
        </label>

        <label style={checkboxLinha}>
          <input
            type="checkbox"
            checked={identidadeValidada}
            onChange={(event) => setIdentidadeValidada(event.target.checked)}
            disabled={salvando}
          />
          <span>
            Confirmo que validei a identidade do usuário antes de transferir o acesso.
          </span>
        </label>

        <label style={campoTransferencia}>
          <span style={labelTransferencia}>Digite TRANSFERIR para confirmar.</span>
          <input
            value={confirmacao}
            onChange={(event) => setConfirmacao(event.target.value)}
            style={inputTransferencia}
            disabled={salvando}
          />
        </label>

      </form>
    </AccessibleModal>
  );
}

function InfoTransferencia({ label, valor }) {
  return (
    <div style={infoTransferencia}>
      <span style={labelTransferencia}>{label}</span>
      <strong style={valorTransferencia}>{valor || "-"}</strong>
    </div>
  );
}

function acentuarTextoComercial(texto) {
  return String(texto || "")
    .replaceAll("Proximos", "Próximos")
    .replaceAll("liberacao", "liberação")
    .replaceAll("Renovacao proxima", "Renovação próxima")
    .replaceAll("Periodo", "Período")
    .replaceAll("periodo", "período")
    .replaceAll("tolerancia", "tolerância")
    .replaceAll("revisao", "revisão")
    .replaceAll("acao", "ação");
}

function CardResumo({ titulo, valor, tone }) {
  return (
    <div className="app-card admin-summary-card" data-tone={tone} style={card}>
      <span style={cardTitulo}>{titulo}</span>
      <strong style={cardValor}>{valor}</strong>
    </div>
  );
}

function classeBadgeAcesso(valor) {
  if (valor === "admin") return "status-badge status-badge-info";
  if (valor === "assinante" || valor === "beta") {
    return "status-badge status-badge-success";
  }
  if (valor === "pendente") return "status-badge status-badge-warning";
  if (valor === "bloqueado") return "status-badge status-badge-danger";

  return "status-badge status-badge-muted";
}

function classeBadgeComercial(status) {
  if (status === "ativo" || status === "admin" || status === "beta_teste") {
    return "status-badge status-badge-success";
  }
  if (status === "aguardando" || status === "proximo_vencimento" || status === "atencao" || status === "grace" || status === "cancelamento_agendado") {
    return "status-badge status-badge-warning";
  }
  if (status === "vencido" || status === "bloqueado" || status === "suspenso") {
    return "status-badge status-badge-danger";
  }
  if (status === "cancelado") return "status-badge status-badge-muted";

  return "status-badge status-badge-info";
}

function classeBadgeAtencao(tone) {
  if (tone === "success") return "status-badge status-badge-success";
  if (tone === "warning") return "status-badge status-badge-warning";
  if (tone === "danger") return "status-badge status-badge-danger";
  return "status-badge status-badge-muted";
}

const conteudo = {
  padding: "24px",
  marginLeft: "260px",
  width: "calc(100% - 260px)",
};

const cards = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  gap: "14px",
  marginTop: "24px",
};

const avisoOperacional = {
  background: "#f8fafc",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  color: "#374151",
  fontSize: "14px",
  fontWeight: "700",
  lineHeight: 1.5,
  marginTop: "14px",
  padding: "14px",
};

const card = {
  background: "white",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  padding: "18px",
  boxShadow: "0 12px 30px rgba(15, 23, 42, 0.06)",
};

const cardTitulo = {
  color: "#4b5563",
  fontSize: "13px",
  fontWeight: "800",
};

const cardValor = {
  display: "block",
  fontSize: "30px",
  marginTop: "10px",
};

const painel = {
  background: "white",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  marginTop: "24px",
  padding: "20px",
};

const listaTopo = {
  display: "flex",
  justifyContent: "space-between",
  gap: "16px",
  alignItems: "flex-end",
  flexWrap: "wrap",
};

const subtituloLista = {
  color: "#6b7280",
  fontSize: "14px",
  marginTop: "5px",
};

const campoFiltro = {
  minHeight: "40px",
  minWidth: "190px",
  border: "1px solid #d1d5db",
  borderRadius: "8px",
  padding: "8px 10px",
};

const tabela = {
  width: "100%",
  borderCollapse: "collapse",
};

const tabelaScroll = {
  overflowX: "visible",
  marginTop: "18px",
  WebkitOverflowScrolling: "touch",
};

const linhaCabecalho = {
  background: "#111827",
  color: "white",
};

const th = {
  padding: "12px",
  textAlign: "left",
  fontSize: "13px",
};

const td = {
  borderBottom: "1px solid #e5e7eb",
  padding: "12px",
  verticalAlign: "top",
};

const email = {
  color: "#6b7280",
  display: "block",
  fontSize: "12px",
  marginTop: "4px",
};

const estadoVazio = {
  ...td,
  color: "#6b7280",
  textAlign: "center",
};

const resumoTransferencia = {
  background: "#f8fafc",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  display: "grid",
  gap: "10px",
  padding: "14px",
};

const infoTransferencia = {
  display: "grid",
  gap: "3px",
};

const labelTransferencia = {
  color: "#374151",
  fontSize: "12px",
  fontWeight: "800",
};

const valorTransferencia = {
  color: "#111827",
  fontSize: "14px",
  overflowWrap: "anywhere",
};

const campoTransferencia = {
  display: "grid",
  gap: "7px",
};

const inputTransferencia = {
  background: "white",
  border: "1px solid #d1d5db",
  borderRadius: "8px",
  color: "#111827",
  minHeight: "42px",
  padding: "9px 11px",
};

const checkboxLinha = {
  alignItems: "flex-start",
  color: "#374151",
  display: "flex",
  fontSize: "14px",
  fontWeight: "700",
  gap: "10px",
  lineHeight: 1.4,
};

export default AdminUsuarios;
