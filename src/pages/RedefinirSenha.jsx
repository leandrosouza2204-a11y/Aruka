import BrandLogo from "../components/BrandLogo";
import FooterLegal from "../components/FooterLegal";
import RedefinirSenhaForm from "../components/RedefinirSenhaForm";

function RedefinirSenha() {
  return (
    <div className="auth-security-page" style={pagina}>
      <main className="auth-security-card" style={card}>
        <BrandLogo variant="full" size="md" />

        <div style={topo}>
          <span className="auth-security-eyebrow" style={etiqueta}>Recuperação de senha</span>
          <h1 style={titulo}>Redefina sua senha</h1>
          <p style={descricao}>Informe uma nova senha para voltar a acessar sua conta.</p>
        </div>

        <RedefinirSenhaForm />

        <FooterLegal compact />
      </main>
    </div>
  );
}

const pagina = {
  minHeight: "100vh",
  background: "#f3f4f6",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "24px",
};

const card = {
  width: "min(520px, 100%)",
  background: "white",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  boxShadow: "0 24px 70px rgba(15, 23, 42, 0.12)",
  display: "grid",
  gap: "22px",
  padding: "28px",
};

const topo = {
  display: "grid",
  gap: "8px",
};

const etiqueta = {
  color: "#2563eb",
  fontSize: "13px",
  fontWeight: "800",
  textTransform: "uppercase",
};

const titulo = {
  color: "#111827",
  fontSize: "28px",
  margin: 0,
};

const descricao = {
  color: "#6b7280",
  lineHeight: 1.6,
  margin: 0,
};

export default RedefinirSenha;
