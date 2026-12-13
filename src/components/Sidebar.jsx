import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogOut, KeyRound, CircleUserRound, ShieldCheck, Moon, FileText, Sun, Smartphone, ChevronsLeft, ChevronsRight } from "lucide-react";
import BrandLogo from "./BrandLogo";
import { clearPushBinding } from "../features/notifications/pushDevice";
import NotificationButton from "../features/notifications/NotificationButton";
import { visibleNavigationGroups, navigationItemIsActive } from "./professionalNavigation";
import { usePwaInstall } from "../features/pwa/PwaInstallContext";
import { encerrarSessao } from "../services/logoutService";
import { supabase } from "../services/supabase";
import { buscarPerfilUsuario } from "../services/perfisService";
import { isProfessionalProfile } from "../auth/professionalAccess";
import { useTheme } from "../theme/useTheme";

// Sidebar visual aprovada no rebranding Aruka. Evitar alterações visuais sem nova validação.
function Sidebar() {
  const [menuAberto, setMenuAberto] = useState(false);
  const [recolhida, setRecolhida] = useState(() => localStorage.getItem("aruka-sidebar-collapsed") === "true");
  const [usuario, setUsuario] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const menuRef = useRef(null);
  const accountTriggerRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const { requestInstall, showInstallOption } = usePwaInstall();

  const isActive = (path) => navigationItemIsActive(location.pathname, path);
  const nomeUsuario =
    usuario?.user_metadata?.nome || usuario?.user_metadata?.name || "";
  const emailUsuario = usuario?.email || "";
  const usuarioAdmin = perfil?.role === "admin" || perfil?.tipoAcesso === "admin";
  const usuarioProfissional = isProfessionalProfile(perfil);

  useEffect(() => {
    document.body.classList.toggle("professional-sidebar-collapsed", recolhida);
    localStorage.setItem("aruka-sidebar-collapsed", String(recolhida));
    return () => document.body.classList.remove("professional-sidebar-collapsed");
  }, [recolhida]);

  useEffect(() => {
    let active = true;
    let revision = 0;
    let currentUserId;

    async function buscarUsuario() {
      const attempt = ++revision;
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!active || attempt !== revision) return;
        if (currentUserId !== user?.id) {
          currentUserId = user?.id;
          setPerfil(null);
          setUsuario(user);
        }
        void clearPushBinding(user?.id).catch(() => {});
        const perfilAtual = user ? await buscarPerfilUsuario() : null;
        if (active && attempt === revision) {
          setUsuario(user);
          setPerfil(perfilAtual);
        }
      } catch {
        if (active && attempt === revision) setPerfil(null);
      }
    }

    const { data: auth } = supabase.auth.onAuthStateChange((event, session) => {
      const id = session?.user?.id;
      if (event === "INITIAL_SESSION" || id === currentUserId) return;
      revision += 1;
      currentUserId = id;
      setUsuario(null);
      setPerfil(null);
      // Supabase holds its Auth lock during callbacks.
      window.setTimeout(() => { if (active) void buscarUsuario(); }, 0);
    });
    void buscarUsuario();

    return () => {
      active = false;
      auth.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMenuAberto(false);
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [location.pathname]);

  useEffect(() => {
    function fecharAoClicarFora(event) {
      if (!menuRef.current?.contains(event.target)) {
        setMenuAberto(false);
      }
    }

    function fecharComEscape(event) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setMenuAberto(false);
        accountTriggerRef.current?.focus();
      }
    }

    if (menuAberto) {
      document.addEventListener("mousedown", fecharAoClicarFora);
      document.addEventListener("keydown", fecharComEscape);
    }

    return () => {
      document.removeEventListener("mousedown", fecharAoClicarFora);
      document.removeEventListener("keydown", fecharComEscape);
    };
  }, [menuAberto]);

  async function sair() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");
    try {
      await encerrarSessao();
      setMenuAberto(false);
      navigate("/login", { replace: true });
    } catch {
      setLogoutError("Não foi possível sair. Sua sessão continua ativa.");
      setLoggingOut(false);
    }
  }

  function irParaAlterarSenha() {
    setMenuAberto(false);
    navigate("/alterar-senha");
  }

  function alternarTema() {
    toggleTheme();
    setMenuAberto(false);
  }

  async function instalarAplicativo() {
    setMenuAberto(false);
    await requestInstall();
  }

  return (
    <div className="app-sidebar" style={styles.sidebar}>
      <div className="app-sidebar-header" style={styles.header}>
        <button className="professional-sidebar-collapse" type="button" onClick={() => setRecolhida(value => !value)} title={recolhida ? "Expandir menu" : "Recolher menu"} aria-label={recolhida ? "Expandir menu" : "Recolher menu"} aria-expanded={!recolhida}>
          {recolhida ? <ChevronsRight size={20} aria-hidden="true" /> : <ChevronsLeft size={20} aria-hidden="true" />}
        </button>
        <div ref={menuRef} style={styles.menuArea}>
          <button
            ref={accountTriggerRef}
            type="button"
            className="app-sidebar-toggle"
            onClick={() => setMenuAberto((aberto) => !aberto)}
            style={styles.toggle}
            aria-label="Abrir menu da conta"
            title="Menu da conta"
            aria-expanded={menuAberto}
          >
            <CircleUserRound size={20} aria-hidden="true" />
          </button>

          {menuAberto && (
            <div
              className="app-sidebar-account-menu"
              style={styles.accountMenu}
              role="menu"
            >
              <div className="app-sidebar-user-box" style={styles.userBox}>
                <span style={styles.userLabel}>Usuário logado</span>
                {nomeUsuario && <strong style={styles.userName}>{nomeUsuario}</strong>}
                <span style={styles.userEmail}>{emailUsuario || "E-mail indisponível"}</span>
              </div>

              <button
                type="button"
                className="app-sidebar-menu-item"
                onClick={alternarTema}
                style={styles.menuItem}
              >
                {isDark ? <Sun size={16} /> : <Moon size={16} />}
                {isDark ? "Modo claro" : "Modo escuro"}
              </button>

              {showInstallOption && (
                <button
                  type="button"
                  className="app-sidebar-menu-item"
                  onClick={instalarAplicativo}
                  style={styles.menuItem}
                >
                  <Smartphone size={16} />
                  Instalar aplicativo
                </button>
              )}

              <button
                type="button"
                className="app-sidebar-menu-item"
                onClick={irParaAlterarSenha}
                style={styles.menuItem}
              >
                <KeyRound size={16} />
                Alterar senha
              </button>

              <Link
                to="/politica-privacidade"
                className="app-sidebar-menu-item app-sidebar-legal-mobile"
                style={styles.menuLink}
              >
                <FileText size={16} />
                Política de Privacidade
              </Link>

              <Link
                to="/termos-de-uso"
                className="app-sidebar-menu-item app-sidebar-legal-mobile"
                style={styles.menuLink}
              >
                <FileText size={16} />
                Termos de Uso
              </Link>

              <button
                type="button"
                className="app-sidebar-menu-item"
                disabled={loggingOut}
                onClick={sair}
                style={styles.menuItem}
              >
                <LogOut size={16} />
                {loggingOut ? "Saindo..." : "Sair"}
              </button>
              {logoutError && <span role="alert" style={styles.logoutError}>{logoutError}</span>}
            </div>
          )}
        </div>

        <div className="app-sidebar-brand" style={styles.brand}>
          <div style={styles.brandCopy}>
            <BrandLogo variant="full" size="sidebar" tone={isDark ? "white" : "primary"} />
          </div>
        </div>
        {usuarioProfissional && <NotificationButton key={usuario?.id} />}
      </div>

      <nav className="app-sidebar-nav app-sidebar-primary-nav" style={styles.nav} aria-label="Navegação profissional">
        {visibleNavigationGroups({ professional: usuarioProfissional, admin: usuarioAdmin }).map(group => (
          <div className="professional-nav-group" key={group.label}>
            <div className="nav-section-label" style={styles.navSection}>{group.label}</div>
            {group.items.map(({ to, label, icon: Icon }) => (
              <MenuLink key={to} to={to} active={isActive(to)} icon={<Icon size={21} />} label={label} />
            ))}
          </div>
        ))}
      </nav>

      <div className="app-sidebar-footer" style={styles.footer}>
        <div style={styles.footerLinks}>
          <Link to="/politica-privacidade" style={styles.footerLink} title="Política de Privacidade" aria-label="Política de Privacidade">
            <ShieldCheck className="sidebar-footer-icon" size={18} aria-hidden="true" /><span>Privacidade</span>
          </Link>
          <span style={styles.footerSeparator}>•</span>
          <Link to="/termos-de-uso" style={styles.footerLink} title="Termos de Uso" aria-label="Termos de Uso">
            <FileText className="sidebar-footer-icon" size={18} aria-hidden="true" /><span>Termos</span>
          </Link>
        </div>
        <span style={styles.footerVersion}>Versão 1.7</span>
      </div>
    </div>
  );
}

function MenuLink({ to, active, icon, label }) {
  return (
    <Link
      to={to}
      title={label}
      aria-current={active ? "page" : undefined}
      className={`app-sidebar-link${active ? " app-sidebar-link-active" : ""}`}
      style={{
        ...styles.link,
        ...(active ? styles.active : {}),
      }}
    >
      {icon}
      <span className="app-sidebar-label">{label}</span>
    </Link>
  );
}

const styles = {
  sidebar: {
    position: "fixed",
    top: 0,
    left: 0,
    height: "100vh",
    width: "var(--app-sidebar-width)",
    background: "linear-gradient(180deg, #08111f 0%, #0f172a 52%, #111827 100%)",
    color: "white",
    padding: "16px 16px 22px",
    display: "flex",
    flexDirection: "column",
    borderRight: "1px solid rgba(255,255,255,0.06)",
    transition: "all 0.25s ease",
    overflow: "visible",
  },

  header: {
    borderBottom: "1px solid rgba(255,255,255,0.08)",
    display: "block",
    marginBottom: "8px",
    minHeight: "40px",
    padding: "0 0 8px",
    position: "relative",
  },

  menuArea: {
    left: 0,
    position: "absolute",
    top: 0,
    zIndex: 2,
  },

  toggle: {
    background: "rgba(255,255,255,0.07)",
    border: "1px solid rgba(255,255,255,0.08)",
    color: "white",
    padding: "7px",
    borderRadius: "10px",
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "38px",
    transition: "all 0.2s ease",
    width: "38px",
  },

  accountMenu: {
    position: "absolute",
    top: "46px",
    left: 0,
    zIndex: 100,
    width: "238px",
    background: "#111827",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: "12px",
    boxShadow: "0 18px 42px rgba(0,0,0,0.32)",
    display: "grid",
    gap: "8px",
    padding: "10px",
  },

  userBox: {
    borderBottom: "1px solid rgba(255,255,255,0.08)",
    display: "grid",
    gap: "4px",
    padding: "4px 4px 10px",
  },

  userLabel: {
    color: "rgba(255,255,255,0.5)",
    fontSize: "11px",
    fontWeight: "700",
    textTransform: "uppercase",
  },

  userName: {
    color: "white",
    fontSize: "14px",
  },

  userEmail: {
    color: "rgba(255,255,255,0.72)",
    fontSize: "12px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },

  menuItem: {
    alignItems: "center",
    background: "rgba(255,255,255,0.07)",
    border: "none",
    borderRadius: "8px",
    color: "white",
    cursor: "pointer",
    display: "flex",
    gap: "9px",
    justifyContent: "flex-start",
    minHeight: "40px",
    padding: "10px 12px",
    textAlign: "left",
    width: "100%",
  },

  menuLink: {
    alignItems: "center",
    background: "rgba(255,255,255,0.07)",
    border: "none",
    borderRadius: "8px",
    color: "white",
    cursor: "pointer",
    display: "flex",
    gap: "9px",
    justifyContent: "flex-start",
    minHeight: "40px",
    padding: "10px 12px",
    textAlign: "left",
    textDecoration: "none",
    width: "100%",
  },

  logoutError: {
    color: "#fecaca",
    fontSize: "12px",
    lineHeight: 1.4,
    padding: "2px 4px",
  },

  brand: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    lineHeight: "1.15",
    minWidth: 0,
    padding: "0 0 0 42px",
  },

  brandCopy: {
    display: "grid",
    justifyItems: "center",
    minWidth: 0,
  },

  title: {
    margin: 0,
    fontSize: "19px",
    fontWeight: "900",
    letterSpacing: "0",
  },

  subtitle: {
    color: "rgba(255,255,255,0.58)",
    fontSize: "12px",
    fontWeight: "700",
    letterSpacing: "0",
  },

  nav: {
    display: "flex",
    flexDirection: "column",
    gap: "5px",
    paddingTop: "2px",
  },

  navSection: {
    color: "rgba(255,255,255,0.42)",
    fontSize: "11px",
    fontWeight: "900",
    letterSpacing: "0.06em",
    margin: "10px 4px 2px",
    textTransform: "uppercase",
  },

  link: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "42px",
    padding: "10px 12px",
    border: "1px solid transparent",
    borderRadius: "12px",
    color: "rgba(255,255,255,0.72)",
    textDecoration: "none",
    fontSize: "14px",
    fontWeight: "600",
    transition: "all 0.2s ease",
  },

  active: {
    background: "rgba(37,99,235,0.16)",
    borderColor: "rgba(147,197,253,0.18)",
    boxShadow:
      "inset 0 1px 0 rgba(255,255,255,0.05), 0 12px 26px rgba(37,99,235,0.12)",
    color: "#ffffff",
    fontWeight: "800",
    transform: "translateX(2px)",
  },

  footer: {
    marginTop: "auto",
    paddingTop: "16px",
    borderTop: "1px solid rgba(255,255,255,0.08)",
    display: "grid",
    alignItems: "center",
    gap: "8px",
    textAlign: "center",
  },

  footerLinks: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    width: "100%",
  },

  footerLink: {
    color: "rgba(255,255,255,0.46)",
    fontSize: "11px",
    fontWeight: "700",
    textDecoration: "none",
  },

  footerSeparator: {
    color: "rgba(255,255,255,0.22)",
    fontSize: "11px",
    lineHeight: 1,
  },

  footerVersion: {
    color: "rgba(255,255,255,0.26)",
    fontSize: "10px",
    fontWeight: "700",
  },
};

export default Sidebar;

