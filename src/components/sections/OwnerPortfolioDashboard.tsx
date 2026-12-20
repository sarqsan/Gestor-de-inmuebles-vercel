import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Palette,
  Plus,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  Wallet,
  Scale,
  Landmark,
  Users,
} from 'lucide-react';
import type {
  CobroPeriodo,
  ContratoFormalizacion,
  Gasto,
  Inmueble,
  Prestamo,
  Propietario,
  SectionType,
  Titularidad,
} from '../../types';
import { formatEuro } from '../../utils/formatters';
import { generarTablaAmortizacion } from '../../utils/prestamosEngine';
import { inmuebleDadoDeBaja } from '../../utils/cicloPatrimonialEngine';
import { TEMAS_VISUALES, TemaVisualId, useTemaVisual } from '../../lib/temaVisual';

interface Props {
  inmuebles: Inmueble[];
  contratos: ContratoFormalizacion[];
  cobros: CobroPeriodo[];
  gastos: Gasto[];
  prestamos: Prestamo[];
  titulares: Propietario[];
  titularidades?: Titularidad[];
  onSelectSection: (section: SectionType) => void;
  onOpenNuevoMovimiento?: () => void;
  onConfirmarCobroBanco?: (cobro: CobroPeriodo) => Promise<void> | void;
  loadingMain?: boolean;
  /** Barra «¿Qué quieres hacer?» + accesos favoritos configurables por el propietario. */
  favoritosSlot?: React.ReactNode;
}

const REVALORIZACION_ANUAL_PCT = 3.5;

const round2 = (v: number) => Math.round(v * 100) / 100;

function formatEuroFiscal(amount: number): string {
  const redondeado = round2(amount);
  const tieneCentimos = Math.abs(redondeado - Math.round(redondeado)) >= 0.005;
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: tieneCentimos ? 2 : 0,
    maximumFractionDigits: tieneCentimos ? 2 : 0,
  }).format(redondeado);
}

function esGastoFinanciacion(g: Gasto): boolean {
  return g.tipo === 'FINANCIACION';
}

function anioDeFecha(fecha?: string): number | null {
  if (!fecha || fecha.length < 4) return null;
  const y = Number(fecha.slice(0, 4));
  return Number.isInteger(y) && y > 1990 && y < 2100 ? y : null;
}

export function anioDeGastoPortfolio(g: Gasto): number | null {
  if (
    typeof g.ejercicioFiscal === 'number' &&
    Number.isInteger(g.ejercicioFiscal) &&
    g.ejercicioFiscal > 1990 &&
    g.ejercicioFiscal < 2100
  ) {
    return g.ejercicioFiscal;
  }
  return (
    anioDeFecha(g.fechaDevengo) ||
    anioDeFecha(g.fechaPago) ||
    anioDeFecha(g.periodoMesAnio) ||
    anioDeFecha(g.fecha)
  );
}

function normalizarNifPortfolio(nif?: string): string {
  return (nif || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

function normalizarNombrePortfolio(nombre?: string): string {
  return (nombre || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function contratoEsHabitaciones(c?: ContratoFormalizacion): boolean {
  if (!c) return false;
  return c.modalidadAlquiler === 'habitaciones' || c.modalidadContractual === 'HABITACION';
}

function pctReduccionIrpf(contrato?: ContratoFormalizacion): number {
  if (!contrato) return 0;
  // Alquiler por habitaciones: 0% de reducción por vivienda habitual.
  if (contratoEsHabitaciones(contrato)) return 0;
  // Vivienda completa: 60% si contrato anterior a 2024-01-01; 50% en general a partir de 2024.
  const inicio = contrato.fechaInicioContrato || '';
  if (inicio && inicio < '2024-01-01') return 0.6;
  return 0.5;
}

function valorActualInmueble(inm: Inmueble, anio?: number): number {
  if (anio && Array.isArray(inm.valoracionesAnuales) && inm.valoracionesAnuales.length > 0) {
    const exacta = inm.valoracionesAnuales.find((v) => v.anio === anio && (v.valorMercado ?? 0) > 0);
    if (exacta?.valorMercado) return exacta.valorMercado;
    const previa = [...inm.valoracionesAnuales]
      .filter((v) => v.anio <= anio && (v.valorMercado ?? 0) > 0)
      .sort((a, b) => b.anio - a.anio)[0];
    if (previa?.valorMercado) return previa.valorMercado;
  }
  return Number(inm.valoracionEstimada) || Number(inm.valorAdquisicion) || 0;
}

function inversionTotalInmueble(inm: Inmueble): number {
  return (Number(inm.valorAdquisicion) || 0) + (Number(inm.gastosCompra) || 0);
}

function calcularDeudaYAnualidadPrestamos(
  prestamosInm: Prestamo[],
  anio: number
): { deudaPendiente: number; cuotaAnual: number; interesesAnuales: number } {
  let deudaPendiente = 0;
  let cuotaAnual = 0;
  let interesesAnuales = 0;
  const periodoCorte = `${anio}-12`;

  for (const p of prestamosInm) {
    if (!p.activo) continue;
    const tabla = generarTablaAmortizacion(p);
    if (tabla.length > 0) {
      const filasAnio = tabla.filter((f) => f.periodo.startsWith(`${anio}-`));
      for (const f of filasAnio) {
        cuotaAnual += f.cuota;
        interesesAnuales += f.intereses;
      }
      const hastaCorte = tabla.filter((f) => f.periodo <= periodoCorte);
      if (hastaCorte.length > 0) {
        deudaPendiente += hastaCorte[hastaCorte.length - 1].saldoFinal;
      } else {
        deudaPendiente += Number(p.saldoPendienteActual ?? p.capitalInicial) || 0;
      }
    } else {
      deudaPendiente += Number(p.saldoPendienteActual ?? p.capitalInicial) || 0;
    }
  }

  return {
    deudaPendiente: round2(deudaPendiente),
    cuotaAnual: round2(cuotaAnual),
    interesesAnuales: round2(interesesAnuales),
  };
}

interface ResumenInmuebleAnio {
  inmueble: Inmueble;
  valorActual: number;
  inversion: number;
  deuda: number;
  equity: number;
  pctLibre: number;
  ingresosAnuales: number;
  gastosOperativos: number;
  cuotaHipotecaAnual: number;
  interesesAnuales: number;
  noi: number;
  cashflowAnual: number;
  cashflowMensual: number;
  rentabilidadBrutaPct: number;
  rentabilidadNetaPct: number;
  esHabitaciones: boolean;
  porcentajeReduccionIrpf: number;
}

export interface ResumenTitularFiscal {
  id: string;
  nombre: string;
  nif: string;
  brutoAnual: number;
  gastosOperativos: number;
  interesesAnuales: number;
  netoFiscal: number;
  tributable: number;
  reduccionAplicada: number;
  numInmuebles: number;
  tieneHabitaciones: boolean;
}

export function calcularCarteraPortfolioAnio(params: {
  anio: number;
  inmuebles: readonly Inmueble[];
  contratos: readonly ContratoFormalizacion[];
  cobros: readonly CobroPeriodo[];
  gastos: readonly Gasto[];
  prestamos: readonly Prestamo[];
}) {
  const { anio, inmuebles, contratos, cobros, gastos, prestamos } = params;
  const filas: ResumenInmuebleAnio[] = [];

  for (const inm of inmuebles) {
    const cobrosInmAnio = cobros.filter((c) => c.inmuebleId === inm.id && c.anio === anio);
    const ingresosAnuales = round2(
      cobrosInmAnio.reduce((acc, c) => {
        if (c.estado === 'ANULADO' || c.estado === 'DEVUELTO') return acc;
        return acc + (Number(c.importeRecibido) || 0);
      }, 0)
    );

    const gastosInmAnio = gastos.filter(
      (g) => g.inmuebleId === inm.id && anioDeGastoPortfolio(g) === anio && g.estado === 'PAGADO'
    );
    const gastosOperativos = round2(
      gastosInmAnio
        .filter((g) => !esGastoFinanciacion(g) && g.aCargoDe !== 'arrendatario')
        .reduce((acc, g) => acc + (Number(g.importe) || 0), 0)
    );
    const gastosFinanciacionRegistrados = round2(
      gastosInmAnio
        .filter((g) => esGastoFinanciacion(g))
        .reduce((acc, g) => acc + (Number(g.importe) || 0), 0)
    );

    const esBaja = inmuebleDadoDeBaja(inm);
    if (esBaja && ingresosAnuales === 0 && gastosOperativos === 0 && gastosFinanciacionRegistrados === 0) {
      continue;
    }

    const ctrsInm = contratos.filter((c) => c.inmuebleId === inm.id);
    const ctrVigente =
      ctrsInm.find((c) => c.esVigente !== false && c.estado !== 'FINALIZADO' && c.estado !== 'CANCELADO' && c.estado !== 'RESCINDIDO') ||
      ctrsInm[0];
    const esHab = ctrsInm.some((c) => contratoEsHabitaciones(c)) || inm.modalidadAlquiler === 'habitaciones';

    const prestamosInm = esBaja ? [] : prestamos.filter((p) => p.inmuebleId === inm.id);
    const infoHip = calcularDeudaYAnualidadPrestamos(prestamosInm, anio);
    const cuotaHipotecaAnual =
      gastosFinanciacionRegistrados > 0 ? gastosFinanciacionRegistrados : infoHip.cuotaAnual;
    const interesesAnuales = infoHip.interesesAnuales;

    const valorActual = esBaja ? 0 : valorActualInmueble(inm, anio);
    const inversion = esBaja ? 0 : inversionTotalInmueble(inm);
    const baseRentabilidad = inversion > 0 ? inversion : valorActual;
    const deuda = infoHip.deudaPendiente;
    const equity = round2(Math.max(valorActual - deuda, 0));
    const pctLibre = valorActual > 0 ? Math.round((equity / valorActual) * 100) : 0;

    const noi = round2(ingresosAnuales - gastosOperativos);
    const cashflowAnual = round2(noi - cuotaHipotecaAnual);
    const cashflowMensual = round2(cashflowAnual / 12);
    const rentabilidadBrutaPct =
      baseRentabilidad > 0 ? round2((ingresosAnuales / baseRentabilidad) * 100) : 0;
    const rentabilidadNetaPct =
      baseRentabilidad > 0 ? round2((noi / baseRentabilidad) * 100) : 0;

    filas.push({
      inmueble: inm,
      valorActual,
      inversion,
      deuda,
      equity,
      pctLibre,
      ingresosAnuales,
      gastosOperativos,
      cuotaHipotecaAnual,
      interesesAnuales,
      noi,
      cashflowAnual,
      cashflowMensual,
      rentabilidadBrutaPct,
      rentabilidadNetaPct,
      esHabitaciones: esHab,
      porcentajeReduccionIrpf: esHab ? 0 : pctReduccionIrpf(ctrVigente),
    });
  }

  const patrimonio = round2(filas.reduce((a, f) => a + f.valorActual, 0));
  const inversionTotal = round2(filas.reduce((a, f) => a + f.inversion, 0));
  const capitalPendiente = round2(filas.reduce((a, f) => a + f.deuda, 0));
  const equityTotal = round2(filas.reduce((a, f) => a + f.equity, 0));
  const pctLibreTotal = patrimonio > 0 ? Math.round((equityTotal / patrimonio) * 100) : 0;
  const ingresosTotales = round2(filas.reduce((a, f) => a + f.ingresosAnuales, 0));
  const gastosOperativosTotales = round2(filas.reduce((a, f) => a + f.gastosOperativos, 0));
  const hipotecaTotal = round2(filas.reduce((a, f) => a + f.cuotaHipotecaAnual, 0));
  const noiTotal = round2(ingresosTotales - gastosOperativosTotales);
  const cashflowAnualTotal = round2(noiTotal - hipotecaTotal);
  const cashflowMensualTotal = round2(cashflowAnualTotal / 12);

  const baseGlobal = inversionTotal > 0 ? inversionTotal : patrimonio;
  const rentBrutaGlobal = baseGlobal > 0 ? round2((ingresosTotales / baseGlobal) * 100) : 0;
  const rentNetaGlobal = baseGlobal > 0 ? round2((noiTotal / baseGlobal) * 100) : 0;

  const capitalPropioAportado =
    inversionTotal > capitalPendiente ? inversionTotal - capitalPendiente : equityTotal;
  const roe = capitalPropioAportado > 0 ? round2((cashflowAnualTotal / capitalPropioAportado) * 100) : 0;
  const tirEstimada = round2(rentNetaGlobal + REVALORIZACION_ANUAL_PCT);

  return {
    filas,
    patrimonio,
    inversionTotal,
    capitalPendiente,
    equityTotal,
    pctLibreTotal,
    ingresosTotales,
    gastosOperativosTotales,
    hipotecaTotal,
    noiTotal,
    cashflowAnualTotal,
    cashflowMensualTotal,
    rentBrutaGlobal,
    rentNetaGlobal,
    roe,
    tirEstimada,
  };
}

export function calcularDesgloseTitularesPortfolio(params: {
  filas: readonly ResumenInmuebleAnio[];
  titulares: readonly Propietario[];
  titularidades?: readonly Titularidad[];
}): ResumenTitularFiscal[] {
  const { filas, titulares, titularidades = [] } = params;

  interface AcumuladoTitular extends ResumenTitularFiscal {
    aliases: Set<string>;
    inmuebleIds: Set<string>;
  }

  const entradas: AcumuladoTitular[] = [];
  const porIdTitular = new Map<string, Propietario>();
  const porNifTitular = new Map<string, Propietario>();
  const porNombreTitular = new Map<string, Propietario>();

  for (const t of titulares) {
    if (!t) continue;
    if (t.id) porIdTitular.set(t.id, t);
    const nifNorm = normalizarNifPortfolio(t.nifCif);
    if (nifNorm && !porNifTitular.has(nifNorm)) porNifTitular.set(nifNorm, t);
    const nomNorm = normalizarNombrePortfolio(t.nombre);
    if (nomNorm) {
      const prev = porNombreTitular.get(nomNorm);
      if (!prev || (!prev.nifCif && t.nifCif)) porNombreTitular.set(nomNorm, t);
    }
  }

  const enriquecerIdentidad = (idRaw: string, nombreRaw: string, nifRaw: string) => {
    const nNif = normalizarNifPortfolio(nifRaw);
    const nNom = normalizarNombrePortfolio(nombreRaw);
    const match =
      (idRaw ? porIdTitular.get(idRaw) : undefined) ||
      (nNif ? porNifTitular.get(nNif) : undefined) ||
      (nNom ? porNombreTitular.get(nNom) : undefined);

    const nif = (match?.nifCif || nifRaw || '').trim();
    const candNombre = (match?.nombre || nombreRaw || 'Titular').trim();
    const id = match?.id || idRaw || normalizarNifPortfolio(nif) || normalizarNombrePortfolio(candNombre) || 'sin_titular';
    return { id, nombre: candNombre, nif };
  };

  const elegirNombreCanonicamente = (actual: string, nuevo: string): string => {
    if (!actual || actual === 'Titular' || actual === 'Titular principal') return nuevo;
    if (!nuevo || nuevo === 'Titular' || nuevo === 'Titular principal') return actual;
    return nuevo.length > actual.length ? nuevo : actual;
  };

  const obtenerOCrear = (idRaw: string, nombreRaw: string, nifRaw: string): AcumuladoTitular => {
    const { id, nombre, nif } = enriquecerIdentidad(idRaw, nombreRaw, nifRaw);
    const nifNorm = normalizarNifPortfolio(nif);
    const nomNorm = normalizarNombrePortfolio(nombre);

    let existente =
      (nifNorm ? entradas.find((e) => normalizarNifPortfolio(e.nif) === nifNorm) : undefined) ||
      entradas.find((e) => {
        const eNif = normalizarNifPortfolio(e.nif);
        if (nifNorm && eNif && nifNorm !== eNif) return false;
        return e.id === id || (idRaw && e.aliases.has(idRaw)) || e.aliases.has(id);
      }) ||
      (nomNorm
        ? entradas.find((e) => {
            const eNif = normalizarNifPortfolio(e.nif);
            if (nifNorm && eNif && nifNorm !== eNif) return false;
            return normalizarNombrePortfolio(e.nombre) === nomNorm;
          })
        : undefined);

    if (existente) {
      if (idRaw) existente.aliases.add(idRaw);
      if (id) existente.aliases.add(id);
      if (!existente.nif && nif) existente.nif = nif;
      existente.nombre = elegirNombreCanonicamente(existente.nombre, nombre);
      return existente;
    }

    const aliases = new Set<string>();
    if (idRaw) aliases.add(idRaw);
    if (id) aliases.add(id);

    const nuevo: AcumuladoTitular = {
      id,
      nombre: nombre || 'Titular',
      nif,
      brutoAnual: 0,
      gastosOperativos: 0,
      interesesAnuales: 0,
      netoFiscal: 0,
      tributable: 0,
      reduccionAplicada: 0,
      numInmuebles: 0,
      tieneHabitaciones: false,
      aliases,
      inmuebleIds: new Set<string>(),
    };
    entradas.push(nuevo);
    return nuevo;
  };

  for (const fila of filas) {
    const inm = fila.inmueble;
    const titsInm = titularidades.filter(
      (t) => t.inmuebleId === inm.id && t.estado !== 'CERRADA' && (t.porcentajeTitularidad ?? 0) > 0
    );
    let reparto: Array<{ id: string; nombre: string; nif: string; fraccion: number }> = [];

    if (titsInm.length > 0) {
      reparto = titsInm.map((t) => {
        const prop = porIdTitular.get(t.propietarioId);
        return {
          id: t.propietarioId,
          nombre: prop?.nombre || t.propietarioNombre || 'Titular',
          nif: prop?.nifCif || '',
          fraccion: (Number(t.porcentajeTitularidad) || 0) / 100,
        };
      });
    } else if (inm.datosFiscales?.propietarioPrincipal?.nombre) {
      const df = inm.datosFiscales;
      const tieneSec = Boolean(df.tieneSegundoPropietario && df.segundoPropietario?.nombre);
      const pctSec = tieneSec ? 50 : 0;
      const pctPrin = tieneSec ? 50 : 100;
      const propPrinId = df.propietarioPrincipal.propietarioId || inm.titularesIds?.[0] || df.propietarioPrincipal.nombre;
      reparto.push({
        id: propPrinId,
        nombre: df.propietarioPrincipal.nombre,
        nif: df.propietarioPrincipal.nifDni || '',
        fraccion: pctPrin / 100,
      });
      if (tieneSec && df.segundoPropietario) {
        const propSecId =
          df.segundoPropietario.propietarioId ||
          inm.propietarioSecundarioId ||
          inm.titularesIds?.find((tid) => tid !== propPrinId) ||
          df.segundoPropietario.nombre;
        reparto.push({
          id: propSecId,
          nombre: df.segundoPropietario.nombre,
          nif: df.segundoPropietario.nifDni || '',
          fraccion: pctSec / 100,
        });
      }
    } else if (inm.titularesIds && inm.titularesIds.length > 0) {
      const frac = 1 / inm.titularesIds.length;
      reparto = inm.titularesIds.map((id) => {
        const prop = porIdTitular.get(id);
        return {
          id,
          nombre: prop?.nombre || 'Titular',
          nif: prop?.nifCif || '',
          fraccion: frac,
        };
      });
    } else {
      const prop = porIdTitular.get(inm.propietarioPrincipalId || inm.propietarioId || '');
      reparto = [
        {
          id: prop?.id || 'principal',
          nombre: prop?.nombre || 'Titular principal',
          nif: prop?.nifCif || '',
          fraccion: 1,
        },
      ];
    }

    const netoBase = round2(fila.ingresosAnuales - fila.gastosOperativos - fila.interesesAnuales);
    const reduccion = fila.porcentajeReduccionIrpf;
    const tributableBase = netoBase > 0 ? round2(netoBase * (1 - reduccion)) : netoBase;

    for (const r of reparto) {
      const target = obtenerOCrear(r.id, r.nombre, r.nif);
      target.brutoAnual = round2(target.brutoAnual + fila.ingresosAnuales * r.fraccion);
      target.gastosOperativos = round2(target.gastosOperativos + fila.gastosOperativos * r.fraccion);
      target.interesesAnuales = round2(target.interesesAnuales + fila.interesesAnuales * r.fraccion);
      target.netoFiscal = round2(target.netoFiscal + netoBase * r.fraccion);
      target.tributable = round2(target.tributable + tributableBase * r.fraccion);
      if (!target.inmuebleIds.has(inm.id)) {
        target.inmuebleIds.add(inm.id);
        target.numInmuebles = target.inmuebleIds.size;
      }
      if (fila.esHabitaciones) target.tieneHabitaciones = true;
    }
  }

  return entradas
    .map(({ aliases: _a, inmuebleIds: _i, ...rest }) => rest)
    .sort((a, b) => b.brutoAnual - a.brutoAnual);
}

export const OwnerPortfolioDashboard: React.FC<Props> = ({
  inmuebles,
  contratos,
  cobros,
  gastos,
  prestamos,
  titulares,
  titularidades = [],
  onSelectSection,
  onOpenNuevoMovimiento,
  onConfirmarCobroBanco,
  loadingMain = false,
  favoritosSlot,
}) => {
  const { temaId, setTemaId, tema } = useTemaVisual();
  const anioActual = new Date().getFullYear();

  // Años disponibles: año en curso + últimos 5 años + cualquier año con datos
  const aniosDisponibles = useMemo(() => {
    const set = new Set<number>();
    for (let y = anioActual; y >= anioActual - 5; y--) set.add(y);
    cobros.forEach((c) => {
      if (c.anio >= 2018 && c.anio <= anioActual + 1) set.add(c.anio);
    });
    gastos.forEach((g) => {
      if (g.estado === 'ANULADO') return;
      const y = anioDeGastoPortfolio(g);
      if (y && y >= 2018 && y <= anioActual + 1) set.add(y);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [anioActual, cobros, gastos]);

  const [anioSeleccionado, setAnioSeleccionado] = useState<number>(anioActual);
  const [inmuebleFiltro, setInmuebleFiltro] = useState<string>('todos');
  const [modoComparativa, setModoComparativa] = useState<boolean>(false);
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);

  const cobrosPendientesBanco = useMemo(
    () => cobros.filter((c) => c.pendienteCorroborarBanco),
    [cobros]
  );

  const inmueblesFiltrados = useMemo(
    () =>
      inmuebleFiltro === 'todos'
        ? inmuebles
        : inmuebles.filter((i) => i.id === inmuebleFiltro),
    [inmuebles, inmuebleFiltro]
  );

  // Función pura para calcular la cartera en un año concreto
  const calcularCarteraAnio = (anio: number, listaInmuebles: Inmueble[]) =>
    calcularCarteraPortfolioAnio({
      anio,
      inmuebles: listaInmuebles,
      contratos,
      cobros,
      gastos,
      prestamos,
    });

  const resumenActual = useMemo(
    () => calcularCarteraAnio(anioSeleccionado, inmueblesFiltrados),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [anioSeleccionado, inmueblesFiltrados, contratos, cobros, gastos, prestamos]
  );

  const comparativaAnios = useMemo(() => {
    const aniosOrdenados = [...aniosDisponibles].sort((a, b) => a - b).slice(-6);
    return aniosOrdenados.map((anio) => {
      const r = calcularCarteraAnio(anio, inmueblesFiltrados);
      return {
        anio: String(anio),
        ingresos: r.ingresosTotales,
        gastos: r.gastosOperativosTotales,
        hipoteca: r.hipotecaTotal,
        cashflow: r.cashflowAnualTotal,
        patrimonio: r.patrimonio,
        rentabilidadNeta: r.rentNetaGlobal,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aniosDisponibles, inmueblesFiltrados, contratos, cobros, gastos, prestamos]);

  const variacionAnualIngresos = useMemo(() => {
    const prev = comparativaAnios.find((x) => x.anio === String(anioSeleccionado - 1));
    if (!prev || prev.ingresos === 0) return null;
    return round2(((resumenActual.ingresosTotales - prev.ingresos) / prev.ingresos) * 100);
  }, [comparativaAnios, anioSeleccionado, resumenActual.ingresosTotales]);

  // Desglose fiscal por titular real (dinámico, deduplicado por NIF / nombre)
  const desgloseTitulares = useMemo<ResumenTitularFiscal[]>(
    () =>
      calcularDesgloseTitularesPortfolio({
        filas: resumenActual.filas,
        titulares,
        titularidades,
      }),
    [resumenActual.filas, titulares, titularidades]
  );

  const sumaFiscal = useMemo(() => {
    const bruto = round2(desgloseTitulares.reduce((a, t) => a + t.brutoAnual, 0));
    const gastosOp = round2(desgloseTitulares.reduce((a, t) => a + t.gastosOperativos, 0));
    const intereses = round2(desgloseTitulares.reduce((a, t) => a + t.interesesAnuales, 0));
    const neto = round2(desgloseTitulares.reduce((a, t) => a + t.netoFiscal, 0));
    const tributable = round2(desgloseTitulares.reduce((a, t) => a + t.tributable, 0));
    return { bruto, gastosOp, intereses, neto, tributable };
  }, [desgloseTitulares]);

  if (loadingMain) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className="space-y-6 rounded-2xl p-4 sm:p-6 transition-colors duration-200 border"
      style={{
        backgroundColor: 'var(--app-bg)',
        color: 'var(--app-text)',
        borderColor: 'var(--app-border)',
      }}
    >
      {/* Barra superior: Título + Selector de Aspecto + Ejercicio Fiscal + Comparativa */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
            Panel de Control Patrimonial
          </h2>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--app-muted)' }}>
            Resumen consolidado de patrimonio, deuda, flujo de caja y tributación de tu cartera ({anioSeleccionado}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Acceso rápido muy visible a Ingresos y Gastos */}
          <button
            type="button"
            onClick={() => (onOpenNuevoMovimiento ? onOpenNuevoMovimiento() : onSelectSection('cobros'))}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Añadir gasto o ingreso
          </button>

          {/* Selector de Aspecto / Tema Visual */}
          <label
            className="flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-border)',
            }}
          >
            <Palette className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--app-accent)' }} />
            <span style={{ color: 'var(--app-muted)' }}>Aspecto</span>
            <select
              value={temaId}
              onChange={(e) => setTemaId(e.target.value as TemaVisualId)}
              aria-label="Seleccionar aspecto visual"
              className="bg-transparent font-semibold outline-none cursor-pointer"
              style={{ color: 'var(--app-text)' }}
            >
              {TEMAS_VISUALES.map((t) => (
                <option key={t.id} value={t.id} className="text-slate-900 bg-white">
                  {t.nombre}
                </option>
              ))}
            </select>
          </label>

          {/* Selector de Ejercicio Fiscal */}
          <label
            className="flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-border)',
            }}
          >
            <Calendar className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--app-accent)' }} />
            <span style={{ color: 'var(--app-muted)' }}>Ejercicio</span>
            <select
              value={anioSeleccionado}
              onChange={(e) => {
                setAnioSeleccionado(Number(e.target.value));
                setModoComparativa(false);
              }}
              aria-label="Seleccionar ejercicio fiscal"
              className="bg-transparent font-semibold tabular-nums outline-none cursor-pointer"
              style={{ color: 'var(--app-text)' }}
            >
              {aniosDisponibles.map((y) => (
                <option key={y} value={y} className="text-slate-900 bg-white">
                  {y}
                </option>
              ))}
            </select>
          </label>

          {/* Botón Comparativa entre años */}
          <button
            type="button"
            onClick={() => setModoComparativa((v) => !v)}
            className="px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor: modoComparativa ? 'var(--app-accent)' : 'var(--app-surface)',
              borderColor: modoComparativa ? 'var(--app-accent)' : 'var(--app-border)',
              color: modoComparativa ? '#ffffff' : 'var(--app-text)',
            }}
          >
            {modoComparativa ? 'Viendo comparativa' : 'Comparar años'}
          </button>

          {/* Filtro opcional por inmueble */}
          {inmuebles.length > 1 && (
            <select
              value={inmuebleFiltro}
              onChange={(e) => setInmuebleFiltro(e.target.value)}
              aria-label="Filtrar por vivienda"
              className="px-3 py-2 rounded-xl border text-xs font-semibold outline-none cursor-pointer max-w-[200px]"
              style={{
                backgroundColor: 'var(--app-surface)',
                borderColor: 'var(--app-border)',
                color: 'var(--app-text)',
              }}
            >
              <option value="todos" className="text-slate-900 bg-white">
                Todas las viviendas ({inmuebles.length})
              </option>
              {inmuebles.map((i) => (
                <option key={i.id} value={i.id} className="text-slate-900 bg-white">
                  {i.direccion}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Buscador instantáneo y accesos favoritos elegidos por el propietario */}
      {favoritosSlot}

      {/* Alerta accionable si hay pagos recibidos con justificante pendientes de corroborar con el banco */}
      {cobrosPendientesBanco.length > 0 && (
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{
            backgroundColor: tema.esOscuro ? 'rgba(245, 158, 11, 0.1)' : '#fffbeb',
            borderColor: tema.esOscuro ? 'rgba(245, 158, 11, 0.35)' : '#fcd34d',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-amber-600 dark:text-amber-300">
                  {cobrosPendientesBanco.length} pago(s) recibido(s) con justificante · Pendiente de corroborar con banco
                </h3>
                <p className="text-xs opacity-80 mt-0.5">
                  Ya están contabilizados en ingresos de su vivienda. Revisa tu extracto bancario y confírmalos con un clic.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectSection('cobros')}
              className="text-xs font-semibold text-amber-600 dark:text-amber-300 hover:underline shrink-0 cursor-pointer"
            >
              Ver ingresos →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {cobrosPendientesBanco.slice(0, 4).map((cobro) => (
              <div
                key={cobro.id}
                className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border text-xs"
                style={{
                  backgroundColor: 'var(--app-surface)',
                  borderColor: 'var(--app-border)',
                }}
              >
                <div className="min-w-0">
                  <p className="font-semibold truncate">{cobro.inmuebleDireccion || 'Vivienda'}</p>
                  <p className="truncate opacity-70">
                    {cobro.inquilinoNombre || 'Inquilino'} · {cobro.nombreMes} ·{' '}
                    <span className="font-bold tabular-nums">{formatEuro(cobro.importeRecibido || cobro.importePrevisto)}</span>
                  </p>
                </div>
                {onConfirmarCobroBanco && (
                  <button
                    type="button"
                    disabled={confirmandoId === cobro.id}
                    onClick={async () => {
                      setConfirmandoId(cobro.id);
                      try {
                        await onConfirmarCobroBanco(cobro);
                      } finally {
                        setConfirmandoId(null);
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{confirmandoId === cobro.id ? 'Confirmando…' : 'Confirmar banco'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Selector visual rápido de muestras de tema */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {TEMAS_VISUALES.map((t) => {
          const activo = t.id === temaId;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTemaId(t.id)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left transition-all cursor-pointer"
              style={{
                backgroundColor: 'var(--app-surface)',
                borderColor: activo ? t.muestraAccent : 'var(--app-border)',
                boxShadow: activo ? `0 0 0 1px ${t.muestraAccent}` : undefined,
              }}
            >
              <span
                className="w-6 h-6 rounded-lg border shrink-0 flex items-center justify-center"
                style={{ backgroundColor: t.muestraBg, borderColor: t.muestraAccent }}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.muestraAccent }} />
              </span>
              <span className="text-xs font-semibold truncate">{t.nombre}</span>
            </button>
          );
        })}
      </div>

      {/* Sección 1: Análisis Consolidado de la Cartera Inmobiliaria */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--app-muted)' }}>
            Análisis Consolidado de la Cartera ({anioSeleccionado})
          </h3>
          {variacionAnualIngresos !== null && (
            <span
              className={`text-xs font-semibold tabular-nums inline-flex items-center gap-1 ${
                variacionAnualIngresos >= 0 ? 'text-emerald-500' : 'text-rose-500'
              }`}
            >
              {variacionAnualIngresos >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {variacionAnualIngresos >= 0 ? '+' : ''}
              {variacionAnualIngresos}% ingresos vs {anioSeleccionado - 1}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Patrimonio estimado */}
          <KpiCard
            label="Patrimonio estimado"
            value={formatEuro(resumenActual.patrimonio)}
            sub={`${resumenActual.filas.length} vivienda(s) en cartera`}
            icon={<Building2 className="w-4 h-4" />}
            accent={tema.muestraAccent}
          />
          {/* Capital pendiente hipoteca */}
          <KpiCard
            label="Capital pendiente hipoteca"
            value={formatEuro(resumenActual.capitalPendiente)}
            sub={resumenActual.hipotecaTotal > 0 ? `Cuota anual ${formatEuro(resumenActual.hipotecaTotal)}` : 'Sin deuda bancaria registrada'}
            icon={<Landmark className="w-4 h-4" />}
            accent="#f59e0b"
          />
          {/* Equity / Capital Neto */}
          <KpiCard
            label="Equity (capital neto)"
            value={formatEuro(resumenActual.equityTotal)}
            sub={`${resumenActual.pctLibreTotal}% libre de cargas`}
            icon={<Scale className="w-4 h-4" />}
            accent={tema.chartEquity}
          />
          {/* Cashflow consolidado */}
          <KpiCard
            label="Cashflow consolidado"
            value={`${resumenActual.cashflowMensualTotal >= 0 ? '+' : ''}${formatEuro(resumenActual.cashflowMensualTotal)}/mes`}
            sub={`Anual ${resumenActual.cashflowAnualTotal >= 0 ? '+' : ''}${formatEuro(resumenActual.cashflowAnualTotal)}`}
            icon={<Wallet className="w-4 h-4" />}
            accent={resumenActual.cashflowMensualTotal >= 0 ? '#10b981' : '#f43f5e'}
            valueColor={resumenActual.cashflowMensualTotal >= 0 ? '#10b981' : '#f43f5e'}
          />
          {/* Rentabilidad bruta global */}
          <KpiCard
            label="Rentabilidad bruta global"
            value={`${resumenActual.rentBrutaGlobal.toFixed(2)} %`}
            sub={`Ingresos ${formatEuro(resumenActual.ingresosTotales)}`}
            accent={tema.chartIngresos}
          />
          {/* Rentabilidad neta global */}
          <KpiCard
            label="Rentabilidad neta global"
            value={`${resumenActual.rentNetaGlobal.toFixed(2)} %`}
            sub={`NOI ${formatEuro(resumenActual.noiTotal)} tras gastos`}
            accent="#10b981"
          />
          {/* ROE */}
          <KpiCard
            label="ROE (sobre capital propio)"
            value={`${resumenActual.roe.toFixed(2)} %`}
            sub="Cashflow neto / capital aportado"
            accent={tema.chartEquity}
          />
          {/* TIR Estimada */}
          <KpiCard
            label="TIR estimada"
            value={`${resumenActual.tirEstimada.toFixed(2)} %`}
            sub={`Rent. neta + ${REVALORIZACION_ANUAL_PCT}% revalorización anual`}
            accent="#10b981"
            valueColor="#10b981"
          />
        </div>
      </section>

      {/* Sección 2: Gráficos — Comparativa entre años */}
      <section
        className="rounded-2xl border p-4 sm:p-5 space-y-4"
        style={{
          backgroundColor: 'var(--app-surface)',
          borderColor: 'var(--app-border)',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">
              {modoComparativa ? 'Comparativa detallada entre años' : 'Evolución anual de Ingresos, Gastos y Cashflow'}
            </h3>
            <p className="text-xs" style={{ color: 'var(--app-muted)' }}>
              Comparativa histórica automática a partir de cobros, gastos y cuotas hipotecarias registradas.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparativaAnios} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={tema.esOscuro ? 'rgba(148,163,184,0.12)' : '#e2e8f0'} />
                <XAxis dataKey="anio" stroke={tema.esOscuro ? '#94a3b8' : '#64748b'} fontSize={11} />
                <YAxis
                  stroke={tema.esOscuro ? '#94a3b8' : '#64748b'}
                  fontSize={11}
                  tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k€`}
                />
                <Tooltip
                  formatter={(value: unknown) => formatEuro(Number(value) || 0)}
                  contentStyle={{
                    backgroundColor: tema.muestraCard,
                    borderColor: tema.esOscuro ? 'rgba(148,163,184,0.25)' : '#cbd5e1',
                    color: tema.esOscuro ? '#f8fafc' : '#0f172a',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="ingresos" name="Ingresos" fill={tema.chartIngresos} radius={[4, 4, 0, 0]} />
                <Bar dataKey="gastos" name="Gastos Op." fill={tema.chartGastos} radius={[4, 4, 0, 0]} />
                <Bar dataKey="hipoteca" name="Hipoteca" fill={tema.chartHipoteca} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={comparativaAnios} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="cashflowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={tema.chartCashflow} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={tema.chartCashflow} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={tema.esOscuro ? 'rgba(148,163,184,0.12)' : '#e2e8f0'} />
                <XAxis dataKey="anio" stroke={tema.esOscuro ? '#94a3b8' : '#64748b'} fontSize={11} />
                <YAxis
                  stroke={tema.esOscuro ? '#94a3b8' : '#64748b'}
                  fontSize={11}
                  tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k€`}
                />
                <Tooltip
                  formatter={(value: unknown) => formatEuro(Number(value) || 0)}
                  contentStyle={{
                    backgroundColor: tema.muestraCard,
                    borderColor: tema.esOscuro ? 'rgba(148,163,184,0.25)' : '#cbd5e1',
                    color: tema.esOscuro ? '#f8fafc' : '#0f172a',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="cashflow"
                  name="Cashflow anual neto"
                  stroke={tema.chartCashflow}
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#cashflowGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Sección 3: Rentabilidad Anual Detallada por Inmueble */}
      <section
        className="rounded-2xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--app-surface)',
          borderColor: 'var(--app-border)',
        }}
      >
        <div className="p-4 sm:p-5 border-b flex items-center justify-between gap-3" style={{ borderColor: 'var(--app-border)' }}>
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide">
              Rentabilidad anual detallada por inmueble ({anioSeleccionado})
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--app-muted)' }}>
              Métricas individuales de rendimiento, cashflow y equity por cada propiedad.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection('inmuebles')}
            className="text-xs font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0"
            style={{ color: 'var(--app-accent)' }}
          >
            <span>Gestionar viviendas</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="scroll-x-controlado">
          <table className="w-full text-left text-xs min-w-[760px]">
            <thead
              className="text-[11px] uppercase tracking-wider border-b"
              style={{
                backgroundColor: 'var(--app-surface-2)',
                borderColor: 'var(--app-border)',
                color: 'var(--app-muted)',
              }}
            >
              <tr>
                <th className="py-3 px-4 font-semibold">Dirección</th>
                <th className="py-3 px-3 text-right font-semibold">Valor actual</th>
                <th className="py-3 px-3 text-right font-semibold">Compra + gastos</th>
                <th className="py-3 px-3 text-right font-semibold">Rent. bruta</th>
                <th className="py-3 px-3 text-right font-semibold">Rent. neta</th>
                <th className="py-3 px-3 text-right font-semibold">Cashflow mensual</th>
                <th className="py-3 px-4 text-right font-semibold">Equity (valor − deuda)</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--app-border)' }}>
              {resumenActual.filas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center" style={{ color: 'var(--app-muted)' }}>
                    No hay viviendas registradas todavía en tu cartera.
                  </td>
                </tr>
              ) : (
                resumenActual.filas.map((f) => (
                  <tr
                    key={f.inmueble.id}
                    onClick={() => onSelectSection('inmuebles')}
                    className="cursor-pointer transition-colors hover:bg-indigo-500/5"
                  >
                    <td className="py-3 px-4 font-semibold max-w-[240px]">
                      <div className="truncate">{f.inmueble.direccion}</div>
                      {f.esHabitaciones && (
                        <span className="text-[10px] font-medium text-purple-400">
                          Por habitaciones · 0% red. IRPF
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">{formatEuro(f.valorActual)}</td>
                    <td className="py-3 px-3 text-right tabular-nums" style={{ color: 'var(--app-muted)' }}>
                      {f.inversion > 0 ? formatEuro(f.inversion) : '—'}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold">
                      {f.rentabilidadBrutaPct.toFixed(2)} %
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold text-amber-500">
                      {f.rentabilidadNetaPct.toFixed(2)} %
                    </td>
                    <td
                      className={`py-3 px-3 text-right tabular-nums font-bold ${
                        f.cashflowMensual >= 0 ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {f.cashflowMensual >= 0 ? '+' : ''}
                      {formatEuro(f.cashflowMensual)}/mes
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      <span className="font-semibold">{formatEuro(f.equity)}</span>{' '}
                      <span className="text-[11px]" style={{ color: 'var(--app-muted)' }}>
                        ({f.pctLibre}%)
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Sección 4: Desglose de Rendimientos por Alquileres (Titulares reales + Fondo Conjunto) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Users className="w-4 h-4" style={{ color: 'var(--app-accent)' }} />
            <span>Desglose de Rendimientos por Alquileres ({anioSeleccionado})</span>
          </h3>
          <button
            type="button"
            onClick={() => onSelectSection('fiscal')}
            className="text-xs font-semibold hover:underline cursor-pointer"
            style={{ color: 'var(--app-accent)' }}
          >
            Ver detalle fiscal →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {desgloseTitulares.map((tit, idx) => (
            <div
              key={tit.id}
              className="rounded-2xl border p-4 space-y-3"
              style={{
                backgroundColor: 'var(--app-surface)',
                borderColor: 'var(--app-border)',
              }}
            >
              <div>
                <p
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: idx % 2 === 0 ? tema.muestraAccent : '#ec4899' }}
                >
                  Arrendador {idx + 1}
                </p>
                <p className="text-base font-bold truncate mt-0.5">{tit.nombre}</p>
                <p className="text-xs tabular-nums" style={{ color: 'var(--app-muted)' }}>
                  NIF: {tit.nif || 'Sin completar'} · {tit.numInmuebles} vivienda(s)
                </p>
              </div>

              <div className="space-y-1.5 text-xs pt-2 border-t" style={{ borderColor: 'var(--app-border)' }}>
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--app-muted)' }}>Importe Bruto Anual</span>
                  <span className="font-bold tabular-nums">{formatEuroFiscal(tit.brutoAnual)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--app-muted)' }}>Gastos Op. Pagados</span>
                  <span className="font-semibold tabular-nums text-rose-500">
                    -{formatEuroFiscal(tit.gastosOperativos)}
                  </span>
                </div>
                {tit.interesesAnuales > 0 && (
                  <div className="flex items-center justify-between">
                    <span style={{ color: 'var(--app-muted)' }}>Intereses Hipoteca</span>
                    <span className="font-semibold tabular-nums text-amber-500">
                      -{formatEuroFiscal(tit.interesesAnuales)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--app-muted)' }}>Rendimiento Neto</span>
                  <span className="font-bold tabular-nums" style={{ color: tema.chartEquity }}>
                    {formatEuroFiscal(tit.netoFiscal)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span style={{ color: 'var(--app-muted)' }}>
                    Tributable {tit.tieneHabitaciones ? '(mixto / 0% hab.)' : '(con red. vivienda)'}
                  </span>
                  <span className="font-bold tabular-nums text-emerald-500">
                    {formatEuroFiscal(tit.tributable)}
                  </span>
                </div>
              </div>
            </div>
          ))}

          {/* Tarjeta Fondo Conjunto / Suma Consolidada */}
          <div
            className="rounded-2xl border p-4 space-y-3"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: tema.esOscuro ? 'rgba(16, 185, 129, 0.35)' : '#86efac',
            }}
          >
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                Fondo Conjunto
              </p>
              <p className="text-base font-bold mt-0.5">Suma Consolidada</p>
              <p className="text-xs" style={{ color: 'var(--app-muted)' }}>
                Total cartera {anioSeleccionado}
              </p>
            </div>

            <div className="space-y-1.5 text-xs pt-2 border-t" style={{ borderColor: 'var(--app-border)' }}>
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--app-muted)' }}>Importe Bruto Total</span>
                <span className="font-bold tabular-nums">{formatEuroFiscal(sumaFiscal.bruto)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--app-muted)' }}>Gastos Op. Totales</span>
                <span className="font-semibold tabular-nums text-rose-500">
                  -{formatEuroFiscal(sumaFiscal.gastosOp)}
                </span>
              </div>
              {sumaFiscal.intereses > 0 && (
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--app-muted)' }}>Intereses Hipoteca</span>
                  <span className="font-semibold tabular-nums text-amber-500">
                    -{formatEuroFiscal(sumaFiscal.intereses)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--app-muted)' }}>Rendimiento Neto Total</span>
                <span className="font-bold tabular-nums" style={{ color: tema.chartEquity }}>
                  {formatEuroFiscal(sumaFiscal.neto)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span style={{ color: 'var(--app-muted)' }}>Base Tributable Total</span>
                <span className="font-bold tabular-nums text-emerald-500">
                  {formatEuroFiscal(sumaFiscal.tributable)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

interface KpiCardProps {
  label: string;
  value: string;
  sub?: string;
  icon?: React.ReactNode;
  accent: string;
  valueColor?: string;
}

const KpiCard: React.FC<KpiCardProps> = ({ label, value, sub, icon, accent, valueColor }) => (
  <div
    className="rounded-2xl border p-4 flex flex-col justify-between gap-2"
    style={{
      backgroundColor: 'var(--app-surface)',
      borderColor: 'var(--app-border)',
    }}
  >
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--app-muted)' }}>
        {label}
      </span>
      {icon && (
        <span
          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
          style={{ backgroundColor: `${accent}20`, color: accent }}
        >
          {icon}
        </span>
      )}
    </div>
    <p
      className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums leading-none"
      style={{ color: valueColor || 'var(--app-text)' }}
    >
      {value}
    </p>
    {sub && (
      <p className="text-[11px] leading-snug" style={{ color: 'var(--app-muted)' }}>
        {sub}
      </p>
    )}
  </div>
);
