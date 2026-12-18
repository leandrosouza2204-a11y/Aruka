import AutoLogoutProvider from "../components/AutoLogoutProvider";
import { useAuthLinkSession } from "./useAuthLinkSession";

function InviteAccessRoute({ children }) {
  const { loading, user } = useAuthLinkSession();

  if (loading) {
    return <div style={stateScreen}>Carregando convite...</div>;
  }

  if (!user) {
    return (
      <main style={stateScreen}>
        <section style={messageBox}>
          <strong>Convite invalido ou expirado</strong>
          <p style={messageText}>
            Solicite um novo convite ao seu treinador para criar sua senha de acesso.
          </p>
        </section>
      </main>
    );
  }

  return <AutoLogoutProvider key={user.id} user={user}>{children}</AutoLogoutProvider>;
}

const stateScreen = {
  alignItems: "center",
  background: "#f3f4f6",
  color: "#111827",
  display: "flex",
  justifyContent: "center",
  minHeight: "100vh",
  padding: "24px",
};

const messageBox = {
  background: "#ffffff",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  boxShadow: "0 24px 70px rgba(15, 23, 42, 0.12)",
  display: "grid",
  gap: "10px",
  maxWidth: "460px",
  padding: "24px",
  textAlign: "center",
};

const messageText = {
  color: "#4b5563",
  lineHeight: 1.5,
  margin: 0,
};

export default InviteAccessRoute;
