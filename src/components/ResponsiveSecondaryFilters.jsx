import { useId, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";

export default function ResponsiveSecondaryFilters({ children, activeCount = 0, className = "", testId }) {
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();

  return (
    <>
      <button
        type="button"
        className="app-button app-button-secondary responsive-filter-toggle"
        aria-expanded={expanded}
        aria-controls={contentId}
        data-testid={testId}
        onClick={() => setExpanded((current) => !current)}
      >
        <SlidersHorizontal size={16} aria-hidden="true" />
        {activeCount ? `Filtros (${activeCount})` : "Filtros"}
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div
        id={contentId}
        className={`responsive-filter-panel ${className}`.trim()}
        data-expanded={expanded}
      >
        {children}
      </div>
    </>
  );
}
