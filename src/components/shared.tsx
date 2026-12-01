import { useEffect, useMemo, useState } from 'react';
import { useMap } from 'react-leaflet';

export function MapCamera({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => { if (target) map.flyTo(target, 15, { duration: 0.7 }); }, [map, target]);
  return null;
}

export function StatusChip({ children, tone = 'cyan' }: { children: React.ReactNode; tone?: 'cyan' | 'red' | 'orange' | 'green' | 'slate' }) {
  return <span className={`status-chip status-${tone}`}><span className="status-dot" />{children}</span>;
}

export function Skeleton({ style }: { style?: React.CSSProperties }) {
  return <span className="skeleton" style={style} />;
}

export function useAnimatedNumber(target: number, duration = 700): number {
  const [value, setValue] = useState(target);
  useEffect(() => {
    const start = value;
    const delta = target - start;
    if (delta === 0) return;
    const startTime = performance.now();
    let frame = 0;
    const tick = (time: number) => {
      const progress = Math.min(1, (time - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(start + delta * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

export function useDebounced<T>(value: T, delay = 180): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timeout);
  }, [value, delay]);
  return debounced;
}

export function useMounted(delay = 30): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const timeout = window.setTimeout(() => setMounted(true), delay);
    return () => window.clearTimeout(timeout);
  }, [delay]);
  return mounted;
}

export function useSortedFiltered<T>(items: T[], compare: (a: T, b: T) => number): T[] {
  return useMemo(() => [...items].sort(compare), [items, compare]);
}
