import { useEffect } from "react";
import { Link } from "react-router-dom";
import AutoLogoutProvider from "../components/AutoLogoutProvider";
import { useAuthLinkSession } from "./useAuthLinkSession";
import { clearAuthErrorHash, isExpiredRecoveryUrlError } from "./recoveryUrlError";

function PasswordRecoveryRoute({ children }) {
  const { loading, user } = useAuthLinkSession();

  if (loading) {
    return <div style={stateScreen}>Carregando recuperação...</div>;
  }

  if (!user) {
    return <InvalidRecoveryLink />;
  }

  return <AutoLogoutProvider key={user.id} user={user}>{children}</AutoLogoutProvider>;
}

export function InvalidRecoveryLink() {
  useEffect(() => {
    if (isExpiredRecoveryUrlError(window.location.hash)) clearAuthErrorHash();
  }, []);

    return (
      <main style={stateScreen}>
        <section style={messageBox}>
          <strong>Link invalido ou expirado</strong>
          <p style={messageText}>
            Solicite uma nova recuperação pela tela de login para redefinir sua senha.
          </p>
          <Link to="/login" style={requestLink}>
            Solicitar novo link
          </Link>
        </section>
      </main>
    );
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

const requestLink = {
  color: "#2563eb",
  fontWeight: "700",
};

export default PasswordRecoveryRoute;
