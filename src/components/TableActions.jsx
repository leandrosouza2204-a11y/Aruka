import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";

const TableActionsContext = createContext(null);
const MENU_WIDTH = 240;
const MENU_OFFSET = 8;
const MENU_MARGIN = 16;

function TableActions({ children, label = "Mais ações", testIdPrefix = "aluno" }) {
  const [aberto, setAberto] = useState(false);
  const [posicao, setPosicao] = useState({
    left: MENU_MARGIN,
    top: MENU_MARGIN,
    maxHeight: 0,
  });
  const menuId = useId();
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  function calcularPosicao() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const viewportWidth = window.innerWidth;
    const bottomNav = document.querySelector(".mobile-bottom-nav");
    const viewportHeight = bottomNav?.getClientRects().length
      ? Math.min(window.innerHeight, bottomNav.getBoundingClientRect().top)
      : window.innerHeight;
    const menuWidth = Math.min(MENU_WIDTH, viewportWidth - MENU_MARGIN * 2);
    const left = Math.min(
      Math.max(MENU_MARGIN, rect.right - menuWidth),
      viewportWidth - menuWidth - MENU_MARGIN
    );
    const espacoAbaixo = Math.max(0, viewportHeight - rect.bottom - MENU_MARGIN - MENU_OFFSET);
    const espacoAcima = Math.max(0, rect.top - MENU_MARGIN - MENU_OFFSET);
    const alturaMenu = menuRef.current?.scrollHeight ?? Infinity;
    const abrirParaCima = alturaMenu > espacoAbaixo && espacoAcima > espacoAbaixo;
    const maxHeight = abrirParaCima ? espacoAcima : espacoAbaixo;
    const top = abrirParaCima
      ? Math.min(viewportHeight - MENU_MARGIN, rect.top - MENU_OFFSET)
      : Math.min(rect.bottom + MENU_OFFSET, viewportHeight - MENU_MARGIN - maxHeight);

    setPosicao({ left, top, maxHeight, transform: abrirParaCima ? "translateY(-100%)" : undefined });
  }

  useLayoutEffect(() => {
    if (aberto) calcularPosicao();
  }, [aberto]);

  function alternarMenu(event) {
    event.stopPropagation();
    calcularPosicao();
    setAberto((valor) => !valor);
  }

  function fecharMenu() {
    setAberto(false);
  }

  function fecharComTeclado(event) {
    if (event.key === "Escape" || event.key === "Tab") {
      event.stopPropagation();
      fecharMenu();
      triggerRef.current?.focus({ preventScroll: true });
      return;
    }

    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const items = [...menuRef.current.querySelectorAll('[role="menuitem"]:not(:disabled)')];
    if (!items.length) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement);
    if (event.key === "Home") items[0].focus();
    else if (event.key === "End") items.at(-1).focus();
    else if (event.key === "ArrowDown") items[(current + 1) % items.length].focus();
    else items[(current - 1 + items.length) % items.length].focus();
  }

  useEffect(() => {
    if (!aberto) return undefined;

    menuRef.current?.querySelector('[role="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });

    function fecharAoClicarFora(event) {
      if (
        triggerRef.current?.contains(event.target) ||
        menuRef.current?.contains(event.target)
      ) {
        return;
      }

      fecharMenu();
    }

    function fecharAoReposicionar(event) {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      fecharMenu();
    }

    function fecharAoPressionarEscape(event) {
      if (event.key === "Escape") {
        event.stopPropagation();
        fecharMenu();
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", fecharAoClicarFora);
    document.addEventListener("keydown", fecharAoPressionarEscape);
    window.addEventListener("resize", fecharAoReposicionar);
    window.addEventListener("scroll", fecharAoReposicionar, true);

    return () => {
      document.removeEventListener("mousedown", fecharAoClicarFora);
      document.removeEventListener("keydown", fecharAoPressionarEscape);
      window.removeEventListener("resize", fecharAoReposicionar);
      window.removeEventListener("scroll", fecharAoReposicionar, true);
    };
  }, [aberto]);

  return (
    <TableActionsContext.Provider value={{
      close: fecharMenu,
      focusTrigger: () => triggerRef.current?.focus({ preventScroll: true }),
    }}>
      <div className="table-actions-menu">
        <button
          ref={triggerRef}
          type="button"
          className="table-button table-button-secondary table-actions-trigger"
          data-testid={`${testIdPrefix}-actions-trigger`}
          aria-label={label}
          aria-expanded={aberto}
          aria-controls={aberto ? menuId : undefined}
          aria-haspopup="menu"
          title={label}
          onClick={alternarMenu}
        >
          <MoreHorizontal size={16} aria-hidden="true" />
        </button>

        {aberto &&
          createPortal(
            <div
              id={menuId}
              ref={menuRef}
              role="menu"
              data-testid={`${testIdPrefix}-actions-menu`}
              aria-label={label}
              className="table-actions-dropdown"
              onKeyDown={fecharComTeclado}
              style={{
                left: posicao.left,
                top: posicao.top,
                maxHeight: posicao.maxHeight,
                transform: posicao.transform,
              }}
            >
              {children}
            </div>,
            document.body
          )}
      </div>
    </TableActionsContext.Provider>
  );
}

export function TableActionItem({
  children,
  className = "",
  onClick,
  variant = "secondary",
  ...props
}) {
  const menu = useContext(TableActionsContext);

  function handleClick(event) {
    event.stopPropagation();
    menu?.focusTrigger();
    onClick?.(event);

    if (!event.defaultPrevented) {
      menu?.close();
    }
  }

  return (
    <button
      type="button"
      role="menuitem"
      className={`table-menu-item table-menu-item-${variant} ${className}`.trim()}
      onClick={handleClick}
      {...props}
    >
      {children}
    </button>
  );
}

export default TableActions;
