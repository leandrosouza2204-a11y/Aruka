import { useState } from "react";
import AccessibleModal from "./AccessibleModal";
import { validateCommercialSubscriptionInput } from "../features/adminCommercial/utils/commercialAccountState";

const formInicial = {
  nome: "",
  role: "user",
  tipoAcesso: "pendente",
  status: "ativo",
  assinaturaPlano: "",
  assinaturaStatus: "pendente",
  dataInicio: "",
  dataVencimento: "",
  graceUntil: "",
  cancelAtPeriodEnd: false,
};

function AdminUsuarioModal({ usuario, onClose, onSave, salvando, erroExterno }) {
  const [form, setForm] = useState(() => ({
    ...formInicial,
    ...usuario,
    assinaturaStatus: usuario?.assinaturaStatus || "pendente",
  }));
  const [erro, setErro] = useState("");

  function atualizar(campo, valor) {
    setForm({ ...form, [campo]: valor });
  }

  function salvar() {
    setErro("");

    const validation = validateCommercialSubscriptionInput({
      plano: form.assinaturaPlano.trim() || "pendente",
      status: form.assinaturaStatus,
      dataInicio: form.dataInicio || null,
      dataVencimento: form.dataVencimento || null,
    });

    if (!validation.valid) {
      setErro(validation.errors[0]);
      return;
    }

    onSave({
      nome: form.nome.trim(),
      role: form.role,
      tipoAcesso: form.tipoAcesso,
      status: form.status,
      assinatura: {
        plano: form.assinaturaPlano.trim() || "pendente",
        status: form.assinaturaStatus,
        dataInicio: form.dataInicio || null,
        dataVencimento: form.dataVencimento || null,
        graceUntil: form.graceUntil || null,
        cancelAtPeriodEnd: Boolean(form.cancelAtPeriodEnd),
      },
    });
  }

  return (
    <AccessibleModal
      isOpen
      onClose={onClose}
      title="Editar usuário"
      description={usuario.email}
      size="lg"
      className="professional-form-overlay"
      contentClassName="professional-form-dialog admin-user-modal"
      closeOnOverlayClick={false}
      closeOnEscape={!salvando}
      showCloseButton={!salvando}
      data-testid="admin-user-edit"
      footer={
        <>
          <button className="app-button app-button-secondary" type="button" onClick={onClose} disabled={salvando}>Cancelar</button>
          <button className="app-button app-button-primary" type="button" onClick={salvar} disabled={salvando} aria-busy={salvando}>
            {salvando ? "Salvando..." : "Salvar alterações"}
          </button>
        </>
      }
    >
      {(erro || erroExterno) && <div className="app-error" role="alert">{erro || erroExterno}</div>}
      <div className="admin-form-section" style={secao}>
        <h3 style={secaoTitulo}>Perfil de acesso</h3>
        <div className="admin-modal-grid" style={grid}>
          <Campo label="Nome">
            <input
              value={form.nome}
              onChange={(e) => atualizar("nome", e.target.value)}
              placeholder="Nome do usuário"
              style={campo}
            />
          </Campo>

          <Campo label="Role">
            <select
              value={form.role}
              onChange={(e) => atualizar("role", e.target.value)}
              style={campo}
            >
              <option value="user">user</option>
              <option value="admin">admin</option>
            </select>
          </Campo>

          <Campo label="Tipo de acesso">
            <select
              value={form.tipoAcesso}
              onChange={(e) => atualizar("tipoAcesso", e.target.value)}
              style={campo}
            >
              <option value="admin">admin</option>
              <option value="beta">beta</option>
              <option value="assinante">assinante</option>
              <option value="pendente">pendente</option>
              <option value="bloqueado">bloqueado</option>
            </select>
          </Campo>

          <Campo label="Status">
            <select
              value={form.status}
              onChange={(e) => atualizar("status", e.target.value)}
              style={campo}
            >
              <option value="ativo">ativo</option>
              <option value="inativo">inativo</option>
            </select>
          </Campo>
        </div>
      </div>

      <div className="admin-form-section" style={secao}>
        <h3 style={secaoTitulo}>Assinatura</h3>
        <p style={secaoTexto}>
          Registre a situacao comercial depois da confirmacao externa. O Aruka nao
          processa pagamento automaticamente neste fluxo.
        </p>
        <div className="admin-modal-grid" style={grid}>
          <Campo label="Plano">
            <input
              value={form.assinaturaPlano}
              onChange={(e) => atualizar("assinaturaPlano", e.target.value)}
              placeholder="Mensal, Trimestral, Anual..."
              style={campo}
            />
          </Campo>

          <Campo label="Status da assinatura">
            <select
              value={form.assinaturaStatus}
              onChange={(e) => atualizar("assinaturaStatus", e.target.value)}
              style={campo}
            >
              <option value="pendente">pendente</option>
              <option value="ativo">ativo</option>
              <option value="vencido">vencido</option>
              <option value="cancelado">cancelado</option>
              <option value="teste">teste</option>
            </select>
          </Campo>

          <Campo label="Data de início">
            <input
              type="date"
              value={form.dataInicio || ""}
              onChange={(e) => atualizar("dataInicio", e.target.value)}
              style={campo}
            />
          </Campo>

          <Campo label="Data de vencimento">
            <input
              type="date"
              value={form.dataVencimento || ""}
              onChange={(e) => atualizar("dataVencimento", e.target.value)}
              style={campo}
            />
          </Campo>

          <Campo label="Tolerancia ate">
            <input
              type="date"
              value={form.graceUntil || ""}
              onChange={(e) => atualizar("graceUntil", e.target.value)}
              style={campo}
            />
          </Campo>

          <label style={checkboxCampo}>
            <input
              type="checkbox"
              checked={Boolean(form.cancelAtPeriodEnd)}
              onChange={(e) => atualizar("cancelAtPeriodEnd", e.target.checked)}
            />
            <span>Cancelar ao fim do periodo atual</span>
          </label>
        </div>
      </div>

      <div className="admin-operational-note" style={avisoAlunos}>
        O acesso dos alunos é gerenciado separadamente. Alterar a assinatura do
        profissional não suspende alunos automaticamente.
      </div>
    </AccessibleModal>
  );
}

function Campo({ label, children }) {
  return (
    <label style={campoGrupo}>
      <span style={labelCampo}>{label}</span>
      {children}
    </label>
  );
}

const secao = {
  borderTop: "1px solid #e5e7eb",
  marginTop: "18px",
  paddingTop: "18px",
};

const secaoTitulo = {
  color: "#111827",
  fontSize: "16px",
  margin: "0 0 12px",
};

const secaoTexto = {
  color: "#6b7280",
  fontSize: "13px",
  lineHeight: 1.5,
  margin: "0 0 12px",
};

const avisoAlunos = {
  background: "#f8fafc",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  color: "#374151",
  fontSize: "13px",
  fontWeight: "700",
  lineHeight: 1.5,
  marginTop: "18px",
  padding: "12px",
};

const grid = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: "12px",
};

const campoGrupo = {
  display: "flex",
  flexDirection: "column",
  gap: "6px",
};

const labelCampo = {
  color: "#374151",
  fontSize: "13px",
  fontWeight: "700",
};

const campo = {
  minHeight: "42px",
  border: "1px solid #d1d5db",
  borderRadius: "8px",
  padding: "9px 11px",
  outline: "none",
};

const checkboxCampo = {
  alignItems: "center",
  color: "#374151",
  display: "flex",
  fontSize: "13px",
  fontWeight: "700",
  gap: "8px",
  minHeight: "42px",
};

export default AdminUsuarioModal;
