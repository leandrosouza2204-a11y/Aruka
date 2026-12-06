import { useEffect, useRef, useState } from "react";

// A segunda barra espelha apenas a região da tabela, sem interferir na página.
export default function TableScrollFrame({ children, className, label, ...props }) {
  const viewport = useRef(null);
  const top = useRef(null);
  const [widths, setWidths] = useState({ content: 0, viewport: 0, overflow: false });

  useEffect(() => {
    const node = viewport.current;
    if (!node) return undefined;
    const update = () => setWidths({ content: node.scrollWidth, viewport: node.clientWidth, overflow: node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1 });
    const resize = new ResizeObserver(update);
    resize.observe(node);
    const table = node.querySelector("table");
    if (table) resize.observe(table);
    const mutation = new MutationObserver(update);
    mutation.observe(node, { childList: true, subtree: true, characterData: true });
    update();
    return () => { resize.disconnect(); mutation.disconnect(); };
  }, []);

  function sync(source, target) {
    if (target.current && Math.abs(target.current.scrollLeft - source.scrollLeft) > 1) target.current.scrollLeft = source.scrollLeft;
  }

  return (
    <div className="table-scroll-frame">
      <div ref={top} className="table-scroll-top" style={{ width: widths.viewport }} hidden={!widths.overflow} tabIndex={widths.overflow ? 0 : -1} role="region" aria-label={`Rolagem horizontal superior: ${label}`} onScroll={event => sync(event.currentTarget, viewport)}>
        <div style={{ width: widths.content, height: 1 }} />
      </div>
      <div ref={viewport} className={className} role="region" aria-label={label} tabIndex={0} onScroll={event => sync(event.currentTarget, top)} {...props}>
        {children}
      </div>
    </div>
  );
}
