import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  FileWarning,
  Receipt,
  Wrench,
  CalendarClock,
} from 'lucide-react';
import type {
  CobroPeriodo,
  ContratoFormalizacion,
  Incidencia,
  SectionType,
} from '../../types';
import { formatEuro } from '../../utils/formatters';

export interface NotificacionAppItem {
  id: string;
  tipo: 'PAGO_JUSTIFICANTE' | 'INCIDENCIA' | 'COBRO_RETRASADO' | 'VENCIMIENTO';
  titulo: string;
  detalle: string;
  destino: SectionType;
  cobro?: CobroPeriodo;
  urgencia: 'alta' | 'media' | 'info';
}

const STORAGE_KEY = 'rentselect_notif_leidas_v1';

function leerIdsLeidas(): Set<string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr) : new Set();
  } catch {
    return new Set();
  }
}

function guardarIdsLeidas(ids: Set<string>) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(ids).slice(-200)));
  } catch {
    // ignore storage errors
  }
}

export function construirNotificacionesApp(params: {
  cobros: CobroPeriodo[];
  incidencias: Incidencia[];
  contratos: ContratoFormalizacion[];
}): NotificacionAppItem[] {
  const items: NotificacionAppItem[] = [];
  const hoyMs = Date.now();

  // 1. Pagos recibidos con justificante pendientes de corroborar con el banco (máxima prioridad)
  for (const c of params.cobros) {
    if (c.pendienteCorroborarBanco) {
      items.push({
        id: `notif_banco_${c.id}`,
        tipo: 'PAGO_JUSTIFICANTE',
        titulo: `Pago recibido · Falta corroborar banco`,
        detalle: `${c.inmuebleDireccion || 'Vivienda'} (${c.inquilinoNombre || 'Inquilino'}) · ${c.nombreMes} · ${formatEuro(c.importeRecibido || c.importePrevisto)}`,
        destino: 'cobros',
        cobro: c,
        urgencia: 'alta',
      });
    }
  }

  // 2. Incidencias abiertas / en curso
  for (const inc of params.incidencias) {
    const est = String(inc.estado || '').toUpperCase();
    if (est !== 'RESUELTA' && est !== 'CERRADA' && est !== 'CANCELADA') {
      items.push({
        id: `notif_inc_${inc.id}`,
        tipo: 'INCIDENCIA',
        titulo: `Incidencia abierta: ${inc.titulo || 'Aviso de mantenimiento'}`,
        detalle: `${inc.inmuebleDireccion || inc.categoria || 'Vivienda'} · Estado: ${inc.estado}`,
        destino: 'operaciones',
        urgencia: 'alta',
      });
    }
  }

  // 3. Cobros retrasados o impagados
  for (const c of params.cobros) {
    if (c.pendienteCorroborarBanco) continue;
    if (c.estado === 'IMPAGADO' || c.estado === 'RETRASADO') {
      items.push({
        id: `notif_mora_${c.id}`,
        tipo: 'COBRO_RETRASADO',
        titulo: c.estado === 'IMPAGADO' ? 'Alquiler impagado' : 'Cobro retrasado',
        detalle: `${c.inmuebleDireccion || 'Vivienda'} · ${c.nombreMes} · ${formatEuro(Math.max(0, c.importePrevisto - c.importeRecibido))}`,
        destino: 'cobros',
        urgencia: 'media',
      });
    }
  }

  // 4. Contratos próximos a vencer (<= 60 días)
  for (const ctr of params.contratos) {
    if (ctr.esVigente === false || !ctr.fechaFinContrato) continue;
    const finMs = Date.parse(ctr.fechaFinContrato);
    if (Number.isNaN(finMs)) continue;
    const dias = Math.ceil((finMs - hoyMs) / (1000 * 60 * 60 * 24));
    if (dias >= 0 && dias <= 60) {
      items.push({
        id: `notif_venc_${ctr.id}_${ctr.fechaFinContrato}`,
        tipo: 'VENCIMIENTO',
        titulo: `Contrato vence en ${dias} día(s)`,
        detalle: `${ctr.candidatoNombre} · ${ctr.inmuebleNombre} (${ctr.fechaFinContrato})`,
        destino: 'formalizacion',
        urgencia: 'info',
      });
    }
  }

  return items.slice(0, 25);
}

interface NotificacionesBellProps {
  items: NotificacionAppItem[];
  onSelectSection: (section: SectionType) => void;
  onConfirmarCobroBanco?: (cobro: CobroPeriodo) => Promise<void> | void;
  tema?: 'claro' | 'oscuro';
}

export const NotificacionesBell: React.FC<NotificacionesBellProps> = ({
  items,
  onSelectSection,
  onConfirmarCobroBanco,
  tema = 'claro',
}) => {
  const [abierto, setAbierto] = useState(false);
  const [leidas, setLeidas] = useState<Set<string>>(() =>
    typeof window !== 'undefined' ? leerIdsLeidas() : new Set()
  );
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const manejarClickFuera = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setAbierto(false);
      }
    };
    const manejarEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(false);
    };
    if (abierto) {
      document.addEventListener('mousedown', manejarClickFuera);
      document.addEventListener('keydown', manejarEsc);
    }
    return () => {
      document.removeEventListener('mousedown', manejarClickFuera);
      document.removeEventListener('keydown', manejarEsc);
    };
  }, [abierto]);

  const noLeidasCount = useMemo(
    () => items.filter((it) => !leidas.has(it.id)).length,
    [items, leidas]
  );

  const marcarLeida = (id: string) => {
    const next = new Set<string>(leidas);
    next.add(id);
    setLeidas(next);
    guardarIdsLeidas(next);
  };

  const marcarTodasLeidas = () => {
    const next = new Set<string>(leidas);
    items.forEach((it) => next.add(it.id));
    setLeidas(next);
    guardarIdsLeidas(next);
  };

  const iconoDe = (tipo: NotificacionAppItem['tipo']) => {
    switch (tipo) {
      case 'PAGO_JUSTIFICANTE':
        return <Receipt className="w-4 h-4 text-amber-500 shrink-0" />;
      case 'INCIDENCIA':
        return <Wrench className="w-4 h-4 text-rose-500 shrink-0" />;
      case 'COBRO_RETRASADO':
        return <FileWarning className="w-4 h-4 text-orange-500 shrink-0" />;
      case 'VENCIMIENTO':
        return <CalendarClock className="w-4 h-4 text-indigo-500 shrink-0" />;
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-label={`Notificaciones (${noLeidasCount} sin leer)`}
        aria-expanded={abierto}
        className={`relative p-2 rounded-xl border transition-colors cursor-pointer ${
          tema === 'oscuro'
            ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
        }`}
      >
        <Bell className="w-4 h-4" />
        {noLeidasCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
            {noLeidasCount > 99 ? '99+' : noLeidasCount}
          </span>
        )}
      </button>

      {abierto && (
        <div
          className="absolute right-0 mt-2 w-[min(92vw,24rem)] rounded-2xl border shadow-2xl overflow-hidden z-50 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
        >
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold">Notificaciones</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {items.length === 0 ? 'Todo al día' : `${noLeidasCount} sin leer de ${items.length}`}
              </p>
            </div>
            {items.length > 0 && noLeidasCount > 0 && (
              <button
                type="button"
                onClick={marcarTodasLeidas}
                className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Marcar leídas
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {items.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No tienes avisos pendientes de incidencias ni de pagos.
              </div>
            ) : (
              items.map((item) => {
                const esNoLeida = !leidas.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 space-y-2 transition-colors ${
                      esNoLeida ? 'bg-indigo-50/50 dark:bg-indigo-950/25' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        marcarLeida(item.id);
                        setAbierto(false);
                        onSelectSection(item.destino);
                      }}
                      className="w-full text-left flex items-start gap-2.5 cursor-pointer"
                    >
                      <span className="mt-0.5">{iconoDe(item.tipo)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold flex items-center gap-1.5">
                          <span className="truncate">{item.titulo}</span>
                          {esNoLeida && (
                            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                          )}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                          {item.detalle}
                        </p>
                      </div>
                    </button>

                    {item.cobro && onConfirmarCobroBanco && (
                      <div className="pl-6">
                        <button
                          type="button"
                          disabled={confirmandoId === item.cobro.id}
                          onClick={async (e) => {
                            e.stopPropagation();
                            setConfirmandoId(item.cobro!.id);
                            try {
                              await onConfirmarCobroBanco(item.cobro!);
                              marcarLeida(item.id);
                            } finally {
                              setConfirmandoId(null);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>
                            {confirmandoId === item.cobro.id
                              ? 'Confirmando…'
                              : 'Confirmar en banco'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
