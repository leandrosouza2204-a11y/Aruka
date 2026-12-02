import { useEffect } from "react";

export default function useModalVisualViewport(ref) {
  useEffect(() => {
    const modal = ref.current;
    const viewport = window.visualViewport;
    if (!modal || !viewport) return undefined;

    function syncViewport() {
      modal.style.setProperty("--modal-visible-height", `${viewport.height}px`);
      modal.style.setProperty("--modal-visible-top", `${viewport.offsetTop}px`);
    }

    syncViewport();
    viewport.addEventListener("resize", syncViewport);
    viewport.addEventListener("scroll", syncViewport);
    return () => {
      viewport.removeEventListener("resize", syncViewport);
      viewport.removeEventListener("scroll", syncViewport);
    };
  }, [ref]);
}
