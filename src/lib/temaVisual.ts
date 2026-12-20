import { useEffect, useState } from 'react';

export type TemaVisualId = 'slate-indigo' | 'emerald-wealth' | 'ocean-night' | 'light-exec';

export interface TemaVisualDef {
  id: TemaVisualId;
  nombre: string;
  descripcion: string;
  esOscuro: boolean;
  muestraBg: string;
  muestraCard: string;
  muestraAccent: string;
  chartIngresos: string;
  chartGastos: string;
  chartHipoteca: string;
  chartCashflow: string;
  chartEquity: string;
}

export const TEMAS_VISUALES: TemaVisualDef[] = [
  {
    id: 'slate-indigo',
    nombre: 'Slate & Índigo',
    descripcion: 'Ejecutivo oscuro con acentos índigo y esmeralda',
    esOscuro: true,
    muestraBg: '#0b1020',
    muestraCard: '#12182d',
    muestraAccent: '#6366f1',
    chartIngresos: '#6366f1',
    chartGastos: '#f43f5e',
    chartHipoteca: '#f59e0b',
    chartCashflow: '#10b981',
    chartEquity: '#818cf8',
  },
  {
    id: 'emerald-wealth',
    nombre: 'Esmeralda Patrimonial',
    descripcion: 'Verde bosque profundo enfocado en patrimonio y flujo',
    esOscuro: true,
    muestraBg: '#071412',
    muestraCard: '#0d221f',
    muestraAccent: '#10b981',
    chartIngresos: '#10b981',
    chartGastos: '#fb7185',
    chartHipoteca: '#fbbf24',
    chartCashflow: '#34d399',
    chartEquity: '#2dd4bf',
  },
  {
    id: 'ocean-night',
    nombre: 'Océano Nocturno',
    descripcion: 'Azul marino con contrastes cian de alta legibilidad',
    esOscuro: true,
    muestraBg: '#071120',
    muestraCard: '#0f1f36',
    muestraAccent: '#0ea5e9',
    chartIngresos: '#0ea5e9',
    chartGastos: '#f97316',
    chartHipoteca: '#eab308',
    chartCashflow: '#22d3ee',
    chartEquity: '#38bdf8',
  },
  {
    id: 'light-exec',
    nombre: 'Claro Ejecutivo',
    descripcion: 'Fondo claro minimalista de alto contraste',
    esOscuro: false,
    muestraBg: '#f8fafc',
    muestraCard: '#ffffff',
    muestraAccent: '#4f46e5',
    chartIngresos: '#4f46e5',
    chartGastos: '#e11d48',
    chartHipoteca: '#d97706',
    chartCashflow: '#059669',
    chartEquity: '#0284c7',
  },
];

const STORAGE_KEY = 'rentselect_tema_visual_v1';

export function obtenerTemaGuardado(): TemaVisualId {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) as TemaVisualId | null;
    if (raw && TEMAS_VISUALES.some((t) => t.id === raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return 'slate-indigo';
}

export function obtenerDefTema(id: TemaVisualId): TemaVisualDef {
  return TEMAS_VISUALES.find((t) => t.id === id) || TEMAS_VISUALES[0];
}

export function aplicarTemaVisual(id: TemaVisualId): void {
  const def = obtenerDefTema(id);
  const root = document.documentElement;
  root.setAttribute('data-tema', def.id);
  if (def.esOscuro) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, def.id);
  } catch {
    // ignore storage errors
  }
}

export function useTemaVisual() {
  const [temaId, setTemaIdState] = useState<TemaVisualId>(() =>
    typeof window !== 'undefined' ? obtenerTemaGuardado() : 'slate-indigo'
  );

  useEffect(() => {
    aplicarTemaVisual(temaId);
  }, [temaId]);

  const setTemaId = (nuevo: TemaVisualId) => {
    setTemaIdState(nuevo);
    aplicarTemaVisual(nuevo);
  };

  return {
    temaId,
    setTemaId,
    tema: obtenerDefTema(temaId),
    temas: TEMAS_VISUALES,
  };
}
