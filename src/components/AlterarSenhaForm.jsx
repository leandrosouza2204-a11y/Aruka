import { useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { supabase } from "../services/supabase";

const senhaForteRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{12,}$/;

function AlterarSenhaForm() {
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [mostrarSenhaAtual, setMostrarSenhaAtual] = useState(false);
  const [mostrarNovaSenha, setMostrarNovaSenha] = useState(false);
  const [mostrarConfirmacao, setMostrarConfirmacao] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [campoInvalido, setCampoInvalido] = useState("");
  const [sucesso, setSucesso] = useState("");

  const requisitos = useMemo(
    () => [
      {
        texto: "Mínimo de 12 caracteres",
        ok: novaSenha.length >= 12,
      },
      {
        texto: "Pelo menos 1 letra maiúscula",
        ok: /[A-Z]/.test(novaSenha),
      },
      {
        texto: "Pelo menos 1 letra minúscula",
        ok: /[a-z]/.test(novaSenha),
      },
      {
        texto: "Pelo menos 1 número",
        ok: /\d/.test(novaSenha),
      },
      {
        texto: "Pelo menos 1 caractere especial",
        ok: /[\W_]/.test(novaSenha),
      },
    ],
    [novaSenha]
  );

  const senhaValida = senhaForteRegex.test(novaSenha);
  const confirmacaoValida = novaSenha && novaSenha === confirmacao;
  const senhasDiferentes = Boolean(confirmacao) && novaSenha !== confirmacao;
  const mostrarAvisoSenhaFraca = Boolean(novaSenha) && !senhaValida;

  function atualizarCampo(campo, setter, valor) {
    setter(valor);
    if (campoInvalido === campo) {
      setCampoInvalido("");
      setErro("");
    }
    if (sucesso) setSucesso("");
  }

  async function alterarSenha(e) {
    e.preventDefault();
    setErro("");
    setCampoInvalido("");
    setSucesso("");
    const formElement = e.currentTarget;

    function informarErro(campo, mensagem) {
      setErro(mensagem);
      setCampoInvalido(campo);
      formElement.elements.namedItem(campo)?.focus();
    }

    if (!senhaAtual.trim()) {
      informarErro("current-password", "Informe sua senha atual.");
      return;
    }

    if (!senhaValida) {
      informarErro("new-password", "A nova senha ainda não atende aos requisitos de segurança.");
      return;
    }

    if (!confirmacaoValida) {
      informarErro("confirm-password", "A confirmação da nova senha não confere.");
      return;
    }

    setCarregando(true);

    try {
      const {
        data: { user },
        error: erroUsuario,
      } = await supabase.auth.getUser();

      if (erroUsuario) throw erroUsuario;
      if (!user?.email) throw new Error("Não foi possível identificar seu e-mail.");

      const { error: erroLogin } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: senhaAtual,
      });

      if (erroLogin) {
        informarErro("current-password", "Senha atual incorreta. Confira e tente novamente.");
        return;
      }

      const { error: erroAtualizacao } = await supabase.auth.updateUser({
        password: novaSenha,
      });

      if (erroAtualizacao) throw erroAtualizacao;

      setSenhaAtual("");
      setNovaSenha("");
      setConfirmacao("");
      setMostrarSenhaAtual(false);
      setMostrarNovaSenha(false);
      setMostrarConfirmacao(false);
      setSucesso("Senha alterada com sucesso.");
    } catch (error) {
      setErro(error.message || "Não foi possível alterar a senha.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <form className="professional-password-form" onSubmit={alterarSenha} style={form} aria-busy={carregando}>
      <h2 className="security-form-title">Alterar senha</h2>
      <CampoSenha
        className="security-current"
        id="current-password"
        autoComplete="current-password"
        label="Senha atual"
        value={senhaAtual}
        onChange={(valor) => atualizarCampo("current-password", setSenhaAtual, valor)}
        mostrar={mostrarSenhaAtual}
        onToggle={() => setMostrarSenhaAtual(!mostrarSenhaAtual)}
        erro={campoInvalido === "current-password"}
        describedBy={campoInvalido === "current-password" ? "password-submit-error" : undefined}
      />

      <CampoSenha
        className="security-new"
        id="new-password"
        label="Nova senha"
        value={novaSenha}
        onChange={(valor) => atualizarCampo("new-password", setNovaSenha, valor)}
        mostrar={mostrarNovaSenha}
        onToggle={() => setMostrarNovaSenha(!mostrarNovaSenha)}
        erro={mostrarAvisoSenhaFraca || campoInvalido === "new-password"}
        describedBy={campoInvalido === "new-password" ? "password-requirements password-submit-error" : "password-requirements"}
      />

      <section className="security-requirements-card" aria-labelledby="security-requirements-title">
      <h2 id="security-requirements-title">Requisitos de senha</h2>
      <ul id="password-requirements" className="professional-password-requirements" style={requisitosBox}>
        {requisitos.map((item) => (
          <li key={item.texto} style={requisitoItem}>
            <span aria-hidden="true" className={item.ok ? "security-requirement-ok" : "security-requirement-wait"}>
              {item.ok ? "✓" : "○"}
            </span>
            <span className={item.ok ? "password-requirement-met" : "password-requirement-pending"} style={{ color: item.ok ? "#166534" : "#6b7280" }}>
              <span className="sr-only">{item.ok ? "Atendido. " : "Pendente. "}</span>
              {item.texto}
            </span>
          </li>
        ))}
      </ul>
      </section>

      <section className="security-advice-card" aria-labelledby="security-advice-title">
        <h2 id="security-advice-title">Proteja sua conta</h2>
        <ul><li>Utilize uma senha exclusiva para o Aruka.</li><li>Evite compartilhar suas credenciais.</li><li>Considere utilizar um gerenciador de senhas.</li></ul>
      </section>

      <CampoSenha
        className="security-confirm"
        id="confirm-password"
        label="Confirmar nova senha"
        value={confirmacao}
        onChange={(valor) => atualizarCampo("confirm-password", setConfirmacao, valor)}
        mostrar={mostrarConfirmacao}
        onToggle={() => setMostrarConfirmacao(!mostrarConfirmacao)}
        erro={senhasDiferentes || campoInvalido === "confirm-password"}
        describedBy={campoInvalido === "confirm-password" ? "password-submit-error" : senhasDiferentes && !erro ? "password-confirm-warning" : undefined}
      />

      {senhasDiferentes && !erro && (
        <p className="password-validation" id="password-confirm-warning">A confirmação da nova senha não confere.</p>
      )}
      {erro && <div className="app-error password-validation" id="password-submit-error" role="alert">{erro}</div>}
      {sucesso && <div className="app-success password-success" role="status">{sucesso}</div>}

      <button type="submit" disabled={carregando} className="app-button app-button-primary">
        {carregando ? "Alterando..." : "Alterar senha"}
      </button>
    </form>
  );
}

function CampoSenha({ id, label, value, onChange, mostrar, onToggle, erro = false, describedBy, autoComplete = "new-password", className = "" }) {
  return (
    <div className={className} style={campoGrupo}>
      <label htmlFor={id} style={labelCampo}>{label}</label>
      <div className="professional-auth-password" style={senhaLinha}>
        <input
          id={id}
          name={id}
          type={mostrar ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={erro || undefined}
          aria-describedby={describedBy}
          style={{
            ...campo,
            borderColor: erro ? "#dc2626" : undefined,
            background: erro ? "#fef2f2" : campo.background,
          }}
          autoComplete={autoComplete}
        />
        <button
          type="button"
          className="password-visibility"
          onClick={onToggle}
          style={botaoIcone}
          aria-label={`${mostrar ? "Ocultar" : "Mostrar"} ${label.toLowerCase()}`}
          aria-controls={id}
          aria-pressed={mostrar}
        >
          {mostrar ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

const form = {
  display: "grid",
  gap: "16px",
};

const campoGrupo = {
  display: "grid",
  gap: "6px",
};

const labelCampo = {
  color: "#374151",
  fontSize: "13px",
  fontWeight: "700",
};

const senhaLinha = {
  display: "grid",
  gridTemplateColumns: "1fr auto",
  gap: "8px",
};

const campo = {
  width: "100%",
  minHeight: "44px",
  border: "1px solid #d1d5db",
  borderRadius: "8px",
  padding: "9px 11px",
  background: "white",
  color: "#111827",
  outline: "none",
};

const botaoIcone = {
  width: "44px",
  border: "1px solid #d1d5db",
  borderRadius: "8px",
  background: "#f9fafb",
  color: "#111827",
  cursor: "pointer",
  display: "grid",
  placeItems: "center",
};

const requisitosBox = {
  background: "#f9fafb",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  display: "grid",
  gap: "8px",
  margin: 0,
  padding: "12px",
};

const requisitoItem = {
  alignItems: "center",
  display: "flex",
  gap: "8px",
  fontSize: "13px",
};

export default AlterarSenhaForm;
