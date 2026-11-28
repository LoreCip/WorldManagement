import { useCallback, useEffect, useRef, useState } from "react";

const MIN = 0.4;
const MAX = 3;
const SENSITIVITY = 0.012; // reattivita del pinch trackpad / Ctrl+rotellina

// Zoom-to-cursor su un contenitore scrollabile: applica lo scale
// mantenendo il punto sotto il cursore fisso, throttlato via
// requestAnimationFrame per restare fluido durante il pinch continuo.
// Intercetta solo "wheel" con ctrlKey (pinch trackpad o Ctrl/Cmd + rotellina).
export function usePinchZoom() {
  const [scale, setScale] = useState(1);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let rafId: number | null = null;
    let pending: { scale: number; clientX: number; clientY: number } | null = null;

    const apply = () => {
      rafId = null;
      const prev = scaleRef.current;
      if (!pending || Math.abs(pending.scale - prev) < 0.001) return;
      const { scale: next, clientX, clientY } = pending;
      const rect = container.getBoundingClientRect();
      // Posizione del cursore relativa al contenuto scrollabile (prima dello zoom)
      const offsetX = clientX - rect.left + container.scrollLeft;
      const offsetY = clientY - rect.top + container.scrollTop;
      const ratio = next / prev;
      scaleRef.current = next;
      setScale(next);
      // Applica il nuovo scroll dopo che React ha ri-renderizzato con la nuova scala
      requestAnimationFrame(() => {
        container.scrollLeft = offsetX * ratio - (clientX - rect.left);
        container.scrollTop = offsetY * ratio - (clientY - rect.top);
      });
    };

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return; // lascia passare lo scroll normale a due dita
      e.preventDefault();
      const next = scaleRef.current * Math.exp(-e.deltaY * SENSITIVITY);
      pending = { scale: Math.min(MAX, Math.max(MIN, next)), clientX: e.clientX, clientY: e.clientY };
      rafId ??= requestAnimationFrame(apply);
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      container.removeEventListener("wheel", handleWheel);
      if (rafId != null) cancelAnimationFrame(rafId);
    };
  }, []);

  const zoomIn = useCallback(() => setScale((s) => Math.min(MAX, +(s + 0.15).toFixed(3))), []);
  const zoomOut = useCallback(() => setScale((s) => Math.max(MIN, +(s - 0.15).toFixed(3))), []);
  const zoomReset = useCallback(() => setScale(1), []);

  return { scale, containerRef, zoomIn, zoomOut, zoomReset };
}
