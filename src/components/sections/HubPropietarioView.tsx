import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  History,
  Plus,
  Search,
} from 'lucide-react';
import type {
  Candidato,
  CobroPeriodo,
  ContratoFormalizacion,
  Gasto,
  Incidencia,
  Inmueble,
  PolizaSeguro,
  Prestamo,
  Propietario,
  SectionType,
  SolicitudSeguroImpago,
} from '../../types';
import {
  type HubPropietarioId,
  type ModuloHubDef,
  obtenerHubPropietario,
} from '../../navegacion/hubsPropietario';
import { formatEuro } from '../../utils/formatters';
import { generarTablaAmortizacion } from '../../utils/prestamosEngine';
import { inmuebleDadoDeBaja } from '../../utils/cicloPatrimonialEngine';
import { incidenciasNoCerradas } from '../../utils/operacionesEngine';

interface HubPropietarioViewProps {
  hubId: Exclude<HubPropietarioId, 'dashboard'>;
  onSelectSection: (section: SectionType) => void;
  onOpenBuscador?: () => void;
  onOpenNuevoMovimiento?: () => void;
  onOpenNuevoContratoAnterior?: () => void;
  onOpenNuevoCandidato?: () => void;
  inmuebles: Inmueble[];
  contratos: ContratoFormalizacion[];
  cobros: CobroPeriodo[];
  gastos: Gasto[];
  prestamos?: Prestamo[];
  titulares: Propietario[];
  candidatos: Candidato[];
  preseleccionadosCount: number;
  solicitudesSeguro: SolicitudSeguroImpago[];
  incidencias: Incidencia[];
  polizas: PolizaSeguro[];
  cobrosPendientesCount: number;
}

interface KpiHubItem {
  label: string;
  valor: string;
  sub: string;
  nota?: string;
  tono?: 'default' | 'emerald' | 'amber' | 'rose' | 'indigo';
}

const TONO_VALOR: Record<NonNullable<KpiHubItem['tono']>, string> = {
  default: 'text-slate-900',
  emerald: 'text-emerald-700',
  amber: 'text-amber-700',
  rose: 'text-rose-700',
  indigo: 'text-indigo-700',
};

function anioDeGasto(g: Gasto): number | null {
  if (
    typeof g.ejercicioFiscal === 'number' &&
    Number.isInteger(g.ejercicioFiscal) &&
    g.ejercicioFiscal > 1990 &&
    g.ejercicioFiscal < 2100
  ) {
    return g.ejercicioFiscal;
  }
  const f = g.fechaDevengo || g.fechaPago || g.periodoMesAnio || g.fecha || '';
  if (f.length >= 4) {
    const y = Number(f.slice(0, 4));
    if (Number.isInteger(y) && y > 1990 && y < 2100) return y;
  }
  return null;
}

function esPolizaProximaAVencer(p: PolizaSeguro): boolean {
  const f = p.fechaVencimiento;
  if (!f) return false;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const venc = new Date(f);
  if (Number.isNaN(venc.getTime())) return false;
  const diffDias = (venc.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24);
  return diffDias >= -30 && diffDias <= 60;
}

export const HubPropietarioView: React.FC<HubPropietarioViewProps> = ({
  hubId,
  onSelectSection,
  onOpenBuscador,
  onOpenNuevoMovimiento,
  onOpenNuevoContratoAnterior,
  onOpenNuevoCandidato,
  inmuebles,
  contratos,
  cobros,
  gastos,
  prestamos = [],
  titulares,
  candidatos,
  preseleccionadosCount,
  solicitudesSeguro,
  incidencias,
  polizas,
  cobrosPendientesCount,
}) => {
  const [mostrarAvanzados, setMostrarAvanzados] = useState(false);
  const hub = obtenerHubPropietario(hubId);

  const anioActual = new Date().getFullYear();

  const inmueblesActivos = useMemo(
    () => inmuebles.filter((i) => !inmuebleDadoDeBaja(i)),
    [inmuebles]
  );

  const contratosActivos = useMemo(
    () =>
      contratos.filter(
        (c) =>
          c.esVigente !== false &&
          c.estado !== 'FINALIZADO' &&
          c.estado !== 'CANCELADO' &&
          c.estado !== 'RESCINDIDO'
      ),
    [contratos]
  );

  const contratosHistoricos = useMemo(
    () => contratos.length - contratosActivos.length,
    [contratos.length, contratosActivos.length]
  );

  const incidenciasAbiertas = useMemo(
    () => incidenciasNoCerradas(incidencias).length,
    [incidencias]
  );

  const polizasProximas = useMemo(
    () => polizas.filter(esPolizaProximaAVencer).length,
    [polizas]
  );

  const badges: Record<NonNullable<ModuloHubDef['badgeKey']>, number> = useMemo(
    () => ({
      inmuebles: inmueblesActivos.length,
      contratos: contratos.length,
      candidatos: candidatos.length,
      preseleccionados: preseleccionadosCount,
      solicitudesSeguro: solicitudesSeguro.length,
      cobrosPendientes: cobrosPendientesCount,
      incidenciasAbiertas,
      polizasProximas,
    }),
    [
      inmueblesActivos.length,
      contratos.length,
      candidatos.length,
      preseleccionadosCount,
      solicitudesSeguro.length,
      cobrosPendientesCount,
      incidenciasAbiertas,
      polizasProximas,
    ]
  );

  const kpis = useMemo<KpiHubItem[]>(() => {
    if (hubId === 'hub_viviendas') {
      const patrimonio = inmueblesActivos.reduce(
        (acc, i) => acc + (Number(i.valoracionEstimada) || Number(i.valorAdquisicion) || 0),
        0
      );
      const inmueblesAlquilados = new Set(contratosActivos.map((c) => c.inmuebleId)).size;
      return [
        {
          label: 'Viviendas activas',
          valor: String(inmueblesActivos.length),
          sub: `${inmueblesAlquilados} con contrato en vigor`,
          tono: 'emerald',
        },
        {
          label: 'Patrimonio estimado',
          valor: formatEuro(patrimonio),
          sub: 'Valoración total de cartera',
          tono: 'default',
        },
        {
          label: 'Titulares registrados',
          valor: String(titulares.length),
          sub: titulares.length === 1 ? 'Propietario / arrendador' : 'Arrendadores e IBAN',
          tono: 'indigo',
        },
      ];
    }

    if (hubId === 'hub_economico') {
      const ingresosAnio = cobros
        .filter(
          (c) =>
            c.anio === anioActual &&
            c.estado !== 'ANULADO' &&
            c.estado !== 'DEVUELTO'
        )
        .reduce((acc, c) => acc + (Number(c.importeRecibido) || 0), 0);

      let gastosOperativos = 0;
      let cuotaHipotecaTotal = 0;
      let interesesHipotecaTotal = 0;

      for (const inm of inmuebles) {
        const gastosInmAnio = gastos.filter(
          (g) => g.inmuebleId === inm.id && anioDeGasto(g) === anioActual && g.estado === 'PAGADO'
        );
        gastosOperativos += gastosInmAnio
          .filter((g) => g.tipo !== 'FINANCIACION' && g.aCargoDe !== 'arrendatario')
          .reduce((acc, g) => acc + (Number(g.importe) || 0), 0);

        const financiacionRegistrada = gastosInmAnio
          .filter((g) => g.tipo === 'FINANCIACION')
          .reduce((acc, g) => acc + (Number(g.importe) || 0), 0);

        const prestamosInm = inmuebleDadoDeBaja(inm)
          ? []
          : prestamos.filter((p) => p.inmuebleId === inm.id && p.activo);

        let cuotaTabla = 0;
        let interesesTabla = 0;
        for (const p of prestamosInm) {
          const tabla = generarTablaAmortizacion(p);
          for (const fila of tabla) {
            if (fila.periodo.startsWith(`${anioActual}-`)) {
              cuotaTabla += fila.cuota;
              interesesTabla += fila.intereses;
            }
          }
        }

        cuotaHipotecaTotal += financiacionRegistrada > 0 ? financiacionRegistrada : cuotaTabla;
        interesesHipotecaTotal += interesesTabla;
      }

      // Gastos pagados de financiación sin inmueble vinculado (si existiera alguno)
      const idsInmuebles = new Set(inmuebles.map((i) => i.id));
      for (const g of gastos) {
        if (!idsInmuebles.has(g.inmuebleId) && anioDeGasto(g) === anioActual && g.estado === 'PAGADO') {
          if (g.tipo === 'FINANCIACION') {
            cuotaHipotecaTotal += Number(g.importe) || 0;
          } else if (g.aCargoDe !== 'arrendatario') {
            gastosOperativos += Number(g.importe) || 0;
          }
        }
      }

      const gastosConHipoteca = gastosOperativos + cuotaHipotecaTotal;
      const netoConHipoteca = ingresosAnio - gastosConHipoteca;
      const netoSinHipoteca = ingresosAnio - gastosOperativos;
      const hayHipoteca = cuotaHipotecaTotal > 0;

      return [
        {
          label: `Ingresos cobrados ${anioActual}`,
          valor: formatEuro(ingresosAnio),
          sub: cobrosPendientesCount > 0 ? `${cobrosPendientesCount} pendiente(s) de confirmar` : 'Al día en cobros',
          tono: 'emerald',
        },
        {
          label: `Gastos pagados ${anioActual}`,
          valor: formatEuro(gastosConHipoteca),
          sub: hayHipoteca
            ? `Cuotas de hipoteca incluidas (${formatEuro(cuotaHipotecaTotal)})`
            : 'Explotación (sin cuotas de hipoteca)',
          nota: hayHipoteca
            ? `Sin hipotecas: ${formatEuro(gastosOperativos)}${
                interesesHipotecaTotal > 0
                  ? ` · IRPF solo deduce intereses (${formatEuro(interesesHipotecaTotal)})`
                  : ''
              }`
            : undefined,
          tono: 'amber',
        },
        {
          label: `Resultado neto ${anioActual}`,
          valor: formatEuro(netoConHipoteca),
          sub: hayHipoteca ? 'Tras cuotas de hipoteca · Antes de IRPF' : 'Antes de intereses e IRPF',
          nota: hayHipoteca ? `Sin hipotecas: ${formatEuro(netoSinHipoteca)}` : undefined,
          tono: netoConHipoteca >= 0 ? 'indigo' : 'rose',
        },
      ];
    }

    if (hubId === 'hub_alquiler') {
      const candidatosActivos = candidatos.filter(
        (c) => c.estado !== 'no_seleccionado' && c.estado !== 'formalizado'
      ).length;
      return [
        {
          label: 'Contratos en vigor',
          valor: String(contratosActivos.length),
          sub:
            contratosHistoricos > 0
              ? `+ ${contratosHistoricos} contrato(s) anterior(es)`
              : 'Sin históricos registrados aún',
          tono: 'emerald',
        },
        {
          label: 'Candidatos activos',
          valor: String(candidatosActivos),
          sub: `${preseleccionadosCount} en visita / preselección`,
          tono: 'indigo',
        },
        {
          label: 'Estudios seguro impago',
          valor: String(solicitudesSeguro.length),
          sub: 'Viabilidad con aseguradoras',
          tono: 'default',
        },
      ];
    }

    // hub_operaciones
    return [
      {
        label: 'Incidencias abiertas',
        valor: String(incidenciasAbiertas),
        sub: incidenciasAbiertas === 0 ? 'Todo en orden' : 'Pendientes de resolución',
        tono: incidenciasAbiertas > 0 ? 'rose' : 'emerald',
      },
      {
        label: 'Pólizas registradas',
        valor: String(polizas.length),
        sub: polizasProximas > 0 ? `${polizasProximas} vence(n) pronto` : 'Sin renovaciones inmediatas',
        tono: polizasProximas > 0 ? 'amber' : 'default',
      },
      {
        label: 'Viviendas cubiertas',
        valor: String(inmueblesActivos.length),
        sub: 'Incidencias, reformas y actas',
        tono: 'indigo',
      },
    ];
  }, [
    hubId,
    anioActual,
    inmueblesActivos,
    contratosActivos,
    contratosHistoricos,
    titulares.length,
    inmuebles,
    cobros,
    gastos,
    prestamos,
    cobrosPendientesCount,
    candidatos,
    preseleccionadosCount,
    solicitudesSeguro.length,
    incidenciasAbiertas,
    polizas,
    polizasProximas,
  ]);

  if (!hub) return null;

  const IconHub = hub.icono;
  const principales = hub.modulos.filter((m) => !m.secundario);
  const secundarios = hub.modulos.filter((m) => m.secundario);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Cabecera visual del área */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${hub.acentoClase}`}>
            <IconHub className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{hub.titulo}</h1>
            <p className="text-sm text-slate-500 mt-0.5">{hub.descripcion}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hubId === 'hub_economico' && onOpenNuevoMovimiento && (
            <button
              type="button"
              onClick={onOpenNuevoMovimiento}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Añadir gasto o ingreso</span>
            </button>
          )}
          {hubId === 'hub_alquiler' && onOpenNuevoContratoAnterior && (
            <button
              type="button"
              onClick={onOpenNuevoContratoAnterior}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <History className="w-4 h-4" />
              <span>Añadir contrato anterior</span>
            </button>
          )}
          {hubId === 'hub_alquiler' && onOpenNuevoCandidato && (
            <button
              type="button"
              onClick={onOpenNuevoCandidato}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo candidato</span>
            </button>
          )}
          {onOpenBuscador && (
            <button
              type="button"
              onClick={onOpenBuscador}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-sm font-medium transition-colors cursor-pointer"
              title="Buscar cualquier acción (Ctrl+K)"
            >
              <Search className="w-4 h-4 text-slate-500" />
              <span>Buscar acción</span>
            </button>
          )}
        </div>
      </div>

      {/* 3 KPIs rápidos del área */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5 flex flex-col justify-between"
          >
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{kpi.label}</p>
            <p className={`text-2xl sm:text-3xl font-bold mt-1.5 tabular-nums tracking-tight ${TONO_VALOR[kpi.tono ?? 'default']}`}>
              {kpi.valor}
            </p>
            <p className="text-xs text-slate-500 mt-1">{kpi.sub}</p>
            {kpi.nota && (
              <p className="text-[11px] text-slate-400 mt-1 pt-1 border-t border-slate-100 leading-snug">
                {kpi.nota}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Tarjetas principales grandes */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
          ¿Qué quieres abrir?
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {principales.map((mod) => {
            const IconMod = mod.icono;
            const badge = mod.badgeKey ? badges[mod.badgeKey] : 0;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onSelectSection(mod.id)}
                className="group text-left bg-white rounded-2xl border border-slate-200/80 hover:border-blue-300 hover:shadow-md shadow-xs p-5 transition-all flex flex-col justify-between min-h-[148px] cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${mod.colorIcono}`}>
                    <IconMod className="w-5 h-5" />
                  </div>
                  {badge > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 tabular-nums">
                      {badge}
                    </span>
                  )}
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                      {mod.titulo}
                    </h3>
                    <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{mod.descripcion}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Opciones secundarias / avanzadas desplegables */}
      {secundarios.length > 0 && (
        <div className="bg-slate-50/90 rounded-2xl border border-slate-200/80 overflow-hidden">
          <button
            type="button"
            onClick={() => setMostrarAvanzados((v) => !v)}
            aria-expanded={mostrarAvanzados}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-100/80 transition-colors cursor-pointer"
          >
            <div>
              <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Otras opciones / Avanzado ({secundarios.length})
              </span>
              <p className="text-xs text-slate-400 mt-0.5">
                {secundarios.map((s) => s.titulo).join(' · ')}
              </p>
            </div>
            {mostrarAvanzados ? (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {mostrarAvanzados && (
            <div className="px-4 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-200/60">
              {secundarios.map((mod) => {
                const IconMod = mod.icono;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => onSelectSection(mod.id)}
                    className="group text-left bg-white rounded-xl border border-slate-200 hover:border-blue-300 p-4 transition-all flex items-start gap-3 cursor-pointer"
                  >
                    <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${mod.colorIcono}`}>
                      <IconMod className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-800 group-hover:text-blue-700 truncate">
                          {mod.titulo}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 shrink-0" />
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 leading-snug">{mod.descripcion}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
