import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FileText, LogOut, Moon, MoreHorizontal, Smartphone, Sun, X } from "lucide-react";
import { visibleNavigationGroups, navigationItemIsActive } from "./professionalNavigation";
import { usePwaInstall } from "../features/pwa/PwaInstallContext";
import { encerrarSessao } from "../services/logoutService";
import { buscarPerfilUsuario } from "../services/perfisService";
import { isProfessionalProfile } from "../auth/professionalAccess";
import { useTheme } from "../theme/useTheme";

function MobileBottomNavigation() {
  const [maisAberto, setMaisAberto] = useState(false);
  const [usuarioAdmin, setUsuarioAdmin] = useState(false);
  const [usuarioProfissional, setUsuarioProfissional] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const { requestInstall, showInstallOption } = usePwaInstall();
  const { isDark, toggleTheme } = useTheme();
  const painelRef = useRef(null);
  const maisButtonRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  const activeSection = getActiveSection(location.pathname);
  const themeAction = isDark ? "Ativar tema claro" : "Ativar tema escuro";

  useEffect(() => {
    document.body.classList.add("mobile-bottom-nav-mounted");

    return () => {
      document.body.classList.remove("mobile-bottom-nav-mounted");
    };
  }, []);

  useEffect(() => {
    let ativo = true;

    async function verificarPermissao() {
      try {
        const perfil = await buscarPerfilUsuario();

        if (ativo) {
          setUsuarioAdmin(perfil?.role === "admin" || perfil?.tipoAcesso === "admin");
          setUsuarioProfissional(isProfessionalProfile(perfil));
        }
      } catch {
        if (ativo) {
          setUsuarioAdmin(false);
          setUsuarioProfissional(false);
        }
      }
    }

    verificarPermissao();

    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    if (!maisAberto) return undefined;

    const overflowAnterior = document.body.style.overflow;
    const maisButton = maisButtonRef.current;
    document.body.style.overflow = "hidden";

    function fecharComEscape(event) {
      if (event.key === "Escape") {
        setMaisAberto(false);
        restaurarFocoMais(maisButtonRef.current);
      }
    }

    document.addEventListener("keydown", fecharComEscape);
    window.setTimeout(() => {
      painelRef.current?.focus();
    }, 0);

    return () => {
      document.body.style.overflow = overflowAnterior;
      document.removeEventListener("keydown", fecharComEscape);
      restaurarFocoMais(maisButton);
    };
  }, [maisAberto]);

  async function sair() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");
    try {
      await encerrarSessao();
      setMaisAberto(false);
      navigate("/login", { replace: true });
    } catch {
      setLogoutError("Não foi possível sair. Sua sessão continua ativa.");
      setLoggingOut(false);
    }
  }

  function fecharMais() {
    setMaisAberto(false);
  }

  async function instalarAplicativo() {
    setMaisAberto(false);
    await requestInstall();
  }

  return (
    <>
      {maisAberto && (
        <div
          className="mobile-more-overlay"
          onMouseDown={fecharMais}
          role="presentation"
        >
          <section
            aria-label="Mais opcoes"
            aria-modal="true"
            className="mobile-more-panel"
            onMouseDown={(event) => event.stopPropagation()}
            ref={painelRef}
            role="dialog"
            tabIndex={-1}
          >
            <div className="mobile-more-header">
              <div>
                <span>Mais</span>
                <strong>Acessos adicionais</strong>
              </div>
              <div className="mobile-more-header-actions">
                <button
                  aria-label={themeAction}
                  className="mobile-more-theme"
                  onClick={toggleTheme}
                  title={themeAction}
                  type="button"
                >
                  {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
                </button>
                <button
                  aria-label="Fechar menu Mais"
                  className="mobile-more-close"
                  onClick={fecharMais}
                  type="button"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="mobile-more-list">
              {visibleNavigationGroups({ professional: usuarioProfissional, admin: usuarioAdmin }).slice(1).map(group => (
                <section className="mobile-more-group" key={group.label} aria-label={group.label}>
                  <h3>{group.label}</h3>
                  {group.items.map(({ to, label, icon: Icon }) => (
                    <MoreLink
                      key={to}
                      to={to}
                      icon={<Icon size={18} />}
                      label={label}
                      active={navigationItemIsActive(location.pathname, to)}
                      onNavigate={fecharMais}
                    />
                  ))}
                </section>
              ))}
              {showInstallOption && (
                <button className="mobile-more-item" onClick={instalarAplicativo} type="button">
                  <Smartphone size={18} />
                  <span>Instalar aplicativo</span>
                </button>
              )}
              <MoreLink
                to="/termos-de-uso"
                icon={<FileText size={18} />}
                label="Termos de Uso"
                onNavigate={fecharMais}
              />
              <MoreLink
                to="/politica-privacidade"
                icon={<FileText size={18} />}
                label="Política de Privacidade"
                onNavigate={fecharMais}
              />
              <button className="mobile-more-item mobile-more-danger" disabled={loggingOut} onClick={sair} type="button">
                <LogOut size={18} />
                <span>{loggingOut ? "Saindo..." : "Sair"}</span>
              </button>
              {logoutError && <p className="mobile-more-logout-error" role="alert">{logoutError}</p>}
            </div>
          </section>
        </div>
      )}

      <nav aria-label="Navegação principal" className="mobile-bottom-nav">
        {visibleNavigationGroups({ professional: usuarioProfissional, admin: usuarioAdmin })[0].items.map(({ to, label, icon: Icon }) => (
          <BottomLink key={to} active={navigationItemIsActive(location.pathname, to)} icon={<Icon size={20} />} label={label} to={to} />
        ))}
        <button
          aria-current={activeSection === "mais" ? "page" : undefined}
          aria-expanded={maisAberto}
          className={`mobile-bottom-nav-item${activeSection === "mais" ? " is-active" : ""}`}
          onClick={() => setMaisAberto((aberto) => !aberto)}
          ref={maisButtonRef}
          type="button"
        >
          <MoreHorizontal size={20} />
          <span>Mais</span>
        </button>
      </nav>
    </>
  );
}

function BottomLink({ active, icon, label, to }) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={`mobile-bottom-nav-item${active ? " is-active" : ""}`}
      to={to}
    >
      {icon}
      <span>{label}</span>
    </Link>
  );
}

function MoreLink({ active, icon, label, onNavigate, to }) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={`mobile-more-item${active ? " is-active" : ""}`}
      onClick={onNavigate}
      to={to}
    >
      {icon}
      <span>{label}</span>
    </Link>
  );
}

function getActiveSection(pathname) {
  if (pathname === "/dashboard" || pathname === "/") return "inicio";
  if (pathname.startsWith("/alunos")) return "alunos";
  if (pathname.startsWith("/agenda")) return "agenda";
  if (pathname.startsWith("/financeiro")) return "financeiro";
  return "mais";
}

function restaurarFocoMais(element) {
  element?.focus({ preventScroll: true });
}

export default MobileBottomNavigation;
