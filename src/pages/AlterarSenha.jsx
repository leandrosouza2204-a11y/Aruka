import Sidebar from "../components/Sidebar";
import AlterarSenhaForm from "../components/AlterarSenhaForm";
import PageHero from "../components/PageHero";

function AlterarSenha() {
  return (
    <div className="app-shell" style={{ display: "flex" }}>
      <Sidebar />

      <main className="app-main page-container professional-account-page" style={conteudo}>
        <PageHero
          variant="operational"
          eyebrow="SEGURANÇA"
          title="Alterar senha"
          description="Confirme sua senha atual e escolha uma nova senha que atenda aos requisitos."
        />
        <section className="app-card professional-password-panel" style={card}>
          <AlterarSenhaForm />
        </section>
      </main>
    </div>
  );
}

const conteudo = {
  padding: "24px",
  marginLeft: "260px",
  width: "calc(100% - 260px)",
};

const card = {
  background: "white",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  boxShadow: "0 2px 10px rgba(0,0,0,0.08)",
  display: "grid",
  gap: "24px",
  maxWidth: "720px",
  padding: "24px",
};

export default AlterarSenha;
