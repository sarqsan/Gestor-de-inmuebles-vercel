import {
  CobroPeriodo,
  ContratoFormalizacion,
  EstadoCobroAlquiler,
  HistorialCobroItem,
  Inmueble,
  JustificanteCobro,
  UsuarioApp,
} from '../types';

export const MESES_NOMBRES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

// Días de aviso previo al vencimiento y margen de cortesía antes de marcar RETRASADO.
export const DIAS_AVISO_VENCIMIENTO = 5;
export const DIAS_GRACIA_RETRASO = 2;

/**
 * Compara por fecha de calendario (sin horas).
 * Devuelve el nº de días entre hoy y la fecha indicada:
 *  negativo = ya pasó; 0 = hoy; positivo = faltan esos días.
 */
export function diasHastaFecha(fechaISO: string, fechaRef: Date = new Date()): number | null {
  if (!fechaISO) return null;
  const objetivo = new Date(`${fechaISO}T00:00:00`);
  if (isNaN(objetivo.getTime())) return null;
  const ref = new Date(fechaRef.getFullYear(), fechaRef.getMonth(), fechaRef.getDate());
  const ms = objetivo.getTime() - ref.getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

/**
 * Fase 1.3 — Sincroniza el estado derivado de las mensualidades con el calendario.
 * ÚNICA transición automática: PENDIENTE → RETRASADO cuando se supera el vencimiento
 * más el margen de cortesía. No toca nunca RECIBIDO, VERIFICADO ni INCIDENCIA (la
 * incidencia es siempre manual) y registra el cambio en la trazabilidad una sola vez.
 * También se asegura de que existan todos los periodos previsibles del contrato.
 */
export function actualizarEstadosVencimiento(
  contrato: ContratoFormalizacion,
  fechaRef: Date = new Date(),
  diasGracia: number = DIAS_GRACIA_RETRASO
): {
  contratoActualizado: ContratoFormalizacion;
  periodos: CobroPeriodo[];
  periodosNuevos: number;
  cambiosEstado: number;
  necesitaGuardado: boolean;
} {
  const periodos = generarPeriodosParaContrato(contrato);
  const periodosPrevios = contrato.registroCobros?.length || 0;
  let cambiosEstado = 0;

  const actualizados = periodos.map((p) => {
    const dias = diasHastaFecha(p.fechaVencimiento, fechaRef);
    const estaImpagado = (p.importeRecibido || 0) < (p.importePrevisto || 0);
    if (p.estado === 'PENDIENTE' && estaImpagado && dias !== null && dias < -diasGracia) {
      cambiosEstado += 1;
      const cambioItem: HistorialCobroItem = {
        id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        fecha: fechaRef.toISOString(),
        usuarioNombre: 'Sistema',
        accion: 'Vencimiento superado sin pago registrado',
        estadoAnterior: 'PENDIENTE',
        estadoNuevo: 'RETRASADO',
        detalles: `El periodo ${p.nombreMes} superó el vencimiento (${p.fechaVencimiento}) más ${diasGracia} días de cortesía sin registrarse el cobro.`,
      };
      return {
        ...p,
        estado: 'RETRASADO' as EstadoCobroAlquiler,
        ultimaModificacion: fechaRef.toISOString(),
        historialCambios: [cambioItem, ...(p.historialCambios || [])],
      };
    }
    return p;
  });

  const necesitaGuardado = actualizados.length !== periodosPrevios || cambiosEstado > 0;

  return {
    contratoActualizado: {
      ...contrato,
      registroCobros: actualizados,
      fechaActualizacion: cambiosEstado > 0 ? fechaRef.toISOString() : contrato.fechaActualizacion,
    },
    periodos: actualizados,
    periodosNuevos: Math.max(0, actualizados.length - periodosPrevios),
    cambiosEstado,
    necesitaGuardado,
  };
}

export function calcularDiasRetraso(fechaVencimiento: string, fechaReferencia?: string): number {
  const venc = new Date(fechaVencimiento);
  if (isNaN(venc.getTime())) return 0;
  const ref = fechaReferencia ? new Date(fechaReferencia) : new Date();
  const diffMs = ref.getTime() - venc.getTime();
  const diffDias = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return diffDias > 0 ? diffDias : 0;
}

export function estaVencido(fechaVencimiento: string, fechaReferencia?: string): boolean {
  const venc = new Date(fechaVencimiento);
  if (isNaN(venc.getTime())) return false;
  const ref = fechaReferencia ? new Date(fechaReferencia) : new Date();
  return ref > venc;
}

export type TipoAvisoCobro = 'vence_pronto' | 'en_plazo_gracia' | 'vencida' | 'incidencia';
export type NivelAvisoCobro = 'info' | 'advertencia' | 'critico';

export interface AvisoCobro {
  id: string;
  tipo: TipoAvisoCobro;
  nivel: NivelAvisoCobro;
  titulo: string;
  detalle: string;
  dias: number | null;
  cobro: CobroPeriodo;
}

/**
 * Calcula los avisos de seguimiento de una lista de mensualidades.
 * - incidencia: existe una INCIDENCIA manual con importe pendiente.
 * - vencida: RETRASADO o PENDIENTE fuera del margen de cortesía sin pagar.
 * - en_plazo_gracia: venció hace pocos días (dentro del margen de cortesía).
 * - vence_pronto: vence dentro de los próximos días (aviso proactivo de pago).
 */
export function calcularAvisosCobros(
  cobros: CobroPeriodo[],
  fechaRef: Date = new Date(),
  diasAviso: number = DIAS_AVISO_VENCIMIENTO,
  diasGracia: number = DIAS_GRACIA_RETRASO
): AvisoCobro[] {
  const avisos: AvisoCobro[] = [];

  for (const c of cobros) {
    const impagado = (c.importeRecibido || 0) < (c.importePrevisto || 0);
    const pendiente =
      (c.importePrevisto || 0) - (c.importeRecibido || 0);
    const dias = diasHastaFecha(c.fechaVencimiento, fechaRef);
    const refInmueble = `${c.inmuebleDireccion || 'Inmueble'} · ${c.inquilinoNombre || 'Inquilino'} · ${c.nombreMes}`;

    if (c.estado === 'INCIDENCIA' && impagado) {
      avisos.push({
        id: `aviso_inc_${c.id}`,
        tipo: 'incidencia',
        nivel: 'critico',
        titulo: 'Incidencia de cobro abierta',
        detalle: `${refInmueble}. Pendiente ${pendiente.toFixed(2)} €.${c.motivoIncidencia ? ` ${c.motivoIncidencia}` : ''}`,
        dias,
        cobro: c,
      });
      continue;
    }

    if ((c.estado === 'RETRASADO') && impagado) {
      avisos.push({
        id: `aviso_retr_${c.id}`,
        tipo: 'vencida',
        nivel: 'critico',
        titulo: 'Renta vencida sin cobrar',
        detalle: `${refInmueble}. Venció el ${c.fechaVencimiento}; pendiente ${pendiente.toFixed(2)} €.`,
        dias,
        cobro: c,
      });
      continue;
    }

    // Solo se evalúan fechas las mensualidades aún en PENDIENTE.
    if (c.estado === 'PENDIENTE' && impagado && dias !== null) {
      if (dias < -diasGracia) {
        avisos.push({
          id: `aviso_pendretr_${c.id}`,
          tipo: 'vencida',
          nivel: 'critico',
          titulo: 'Renta vencida sin cobrar',
          detalle: `${refInmueble}. Venció el ${c.fechaVencimiento}; pendiente ${pendiente.toFixed(2)} €.`,
          dias,
          cobro: c,
        });
      } else if (dias < 0) {
        avisos.push({
          id: `aviso_gracia_${c.id}`,
          tipo: 'en_plazo_gracia',
          nivel: 'advertencia',
          titulo: 'Vencimiento en plazo de cortesía',
          detalle: `${refInmueble}. Venció el ${c.fechaVencimiento} (margen de ${diasGracia} días).`,
          dias,
          cobro: c,
        });
      } else if (dias <= diasAviso) {
        avisos.push({
          id: `aviso_pronto_${c.id}`,
          tipo: 'vence_pronto',
          nivel: 'info',
          titulo: dias === 0 ? 'La renta vence hoy' : `La renta vence en ${dias} día${dias === 1 ? '' : 's'}`,
          detalle: `${refInmueble}. Importe previsto ${c.importePrevisto.toFixed(2)} €.`,
          dias,
          cobro: c,
        });
      }
    }
  }

  const ordenNivel: Record<NivelAvisoCobro, number> = { critico: 0, advertencia: 1, info: 2 };
  return avisos.sort((a, b) => {
    if (ordenNivel[a.nivel] !== ordenNivel[b.nivel]) return ordenNivel[a.nivel] - ordenNivel[b.nivel];
    const da = a.dias === null ? 9999 : a.dias;
    const db = b.dias === null ? 9999 : b.dias;
    return da - db;
  });
}

export interface ResumenFiscalInmuebleAnual {
  inmuebleId: string;
  inmuebleDireccion: string;
  inmuebleCiudad: string;
  referenciaCatastral?: string;
  propietarioId: string;
  propietarioNombre: string;
  anio: number;
  totalAnualPrevisto: number;
  totalAnualCobrado: number;
  totalAnualPendiente: number;
  totalAnualIncidencias: number;
  mesesCobradosCount: number;
  contratosPeriodos: {
    contratoId: string;
    inquilinoId: string;
    inquilinoNombre: string;
    inquilinoDni: string;
    fechaInicio: string;
    fechaFin?: string;
    rentaMensual: number;
    meses: {
      mes: number;
      nombreMes: string;
      importePrevisto: number;
      importeRecibido: number;
      fechaPago?: string;
      estado: EstadoCobroAlquiler;
      tieneJustificante: boolean;
      justificanteId?: string;
      justificanteNombre?: string;
    }[];
    subtotalCobrado: number;
  }[];
  justificantesCount: number;
}

/**
 * Devuelve la renta mensual aplicable a un periodo `YYYY-MM` respetando
 * `contrato.historialRentas` (subidas o ajustes con fecha de vigencia).
 * Si no hay historial o ningún cambio aplica aún, devuelve `contrato.rentaMensual`.
 */
export function rentaVigenteEnPeriodo(
  contrato: Pick<ContratoFormalizacion, 'rentaMensual' | 'historialRentas'>,
  periodoMesAnio: string
): number {
  const base = Number(contrato.rentaMensual) || 0;
  const hist = contrato.historialRentas;
  if (!Array.isArray(hist) || hist.length === 0) return base;
  const ordenados = [...hist]
    .filter((h) => h && typeof h.fechaVigencia === 'string' && h.fechaVigencia.length >= 7 && Number.isFinite(Number(h.rentaMensual)))
    .sort((a, b) => a.fechaVigencia.localeCompare(b.fechaVigencia));
  if (ordenados.length === 0) return base;

  let aplicable: number | undefined;
  for (const h of ordenados) {
    if (h.fechaVigencia.slice(0, 7) <= periodoMesAnio) {
      aplicable = Number(h.rentaMensual);
    }
  }
  return aplicable !== undefined ? aplicable : base;
}

/**
 * Genera o complementa los periodos mensuales de cobro para un contrato.
 * REGLA ESTRICTA: Los periodos que ya existen NO se recalculan ni sobrescriben.
 * Conservan su importe previsto original, pagos registrados, justificantes y trazabilidad.
 */
export function extractYearMonth(fechaStr?: string): { year: number; month: number } | null {
  if (!fechaStr || typeof fechaStr !== 'string') return null;
  const trimmed = fechaStr.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    if (Number.isInteger(year) && year >= 1900 && year <= 2200 && Number.isInteger(month) && month >= 1 && month <= 12) {
      return { year, month };
    }
  }
  const parsed = Date.parse(trimmed);
  if (!isNaN(parsed)) {
    const d = new Date(parsed);
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  }
  return null;
}

export function generarPeriodosParaContrato(
  contrato: ContratoFormalizacion,
  limiteMesesFuturos: number = 2
): CobroPeriodo[] {
  const existingCobros = contrato.registroCobros || [];
  const existingMap = new Map<string, CobroPeriodo>();
  for (const c of existingCobros) {
    existingMap.set(c.periodoMesAnio, c);
  }

  // Determinar fecha de inicio (sin desfase de zona horaria)
  let startYear: number;
  let startMonth: number; // 1-12
  const inicioYM = extractYearMonth(contrato.fechaInicioContrato);
  if (inicioYM) {
    startYear = inicioYM.year;
    startMonth = inicioYM.month;
  } else {
    const d = new Date();
    startYear = d.getFullYear();
    startMonth = 1;
  }

  // Determinar fecha límite
  const hoy = new Date();
  const currentYear = hoy.getFullYear();
  const currentMonth = hoy.getMonth() + 1;

  const esContratoVigente =
    contrato.esVigente !== false &&
    contrato.estado !== 'FINALIZADO' &&
    contrato.estado !== 'RESCINDIDO' &&
    contrato.estado !== 'CANCELADO';

  let endYear = currentYear;
  let endMonth = currentMonth + (esContratoVigente ? limiteMesesFuturos : 0);
  while (endMonth > 12) {
    endMonth -= 12;
    endYear += 1;
  }

  // Si hay fechaFinContrato explícita (en histórico o contrato con término definido), acotar hasta ese mes
  const finYM = extractYearMonth(contrato.fechaFinContrato);
  if (finYM) {
    if (!esContratoVigente || finYM.year < endYear || (finYM.year === endYear && finYM.month < endMonth)) {
      endYear = finYM.year;
      endMonth = finYM.month;
    }
  }

  // Generar secuencia mensual
  const result: CobroPeriodo[] = [];
  let y = startYear;
  let m = startMonth;

  const diaLimite = Math.min(Math.max(contrato.diaLimitePagoMes || 5, 1), 28);

  while (y < endYear || (y === endYear && m <= endMonth)) {
    const periodoKey = `${y}-${String(m).padStart(2, '0')}`;
    const existing = existingMap.get(periodoKey);

    if (existing) {
      // Si ya existía, conservar intacto asegurando habitacionId si aplica
      result.push({
        ...existing,
        habitacionId: existing.habitacionId || contrato.habitacionId,
      });
    } else {
      // Crear nuevo periodo con el importe vigente para ese mes
      const rentaPeriodo = rentaVigenteEnPeriodo(contrato, periodoKey);
      const fechaVencimiento = `${y}-${String(m).padStart(2, '0')}-${String(diaLimite).padStart(2, '0')}`;
      const vencimientoDate = new Date(`${fechaVencimiento}T23:59:59`);
      const yaVencido = vencimientoDate < hoy;

      const nuevoPeriodo: CobroPeriodo = {
        id: `cobro_${contrato.id}_${y}_${String(m).padStart(2, '0')}`,
        inmuebleId: contrato.inmuebleId,
        contratoId: contrato.id,
        inquilinoId: contrato.candidatoId,
        propietarioId: contrato.propietarioId || '',
        habitacionId: contrato.habitacionId,

        inmuebleDireccion: contrato.inmuebleDireccion,
        inmuebleCiudad: contrato.inmuebleCiudad,
        inquilinoNombre: contrato.candidatoNombre,
        inquilinoDni: contrato.candidatoDni,
        inquilinoTelefono: contrato.candidatoTelefono,
        inquilinoEmail: contrato.candidatoEmail,
        propietarioNombre: contrato.propietarioNombre,

        mes: m,
        anio: y,
        periodoMesAnio: periodoKey,
        nombreMes: `${MESES_NOMBRES[m - 1]} ${y}`,

        importePrevisto: rentaPeriodo,
        importeRecibido: 0,
        fechaVencimiento,

        estado: yaVencido ? 'RETRASADO' : 'PENDIENTE',

        historialCambios: [
          {
            id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            fecha: new Date().toISOString(),
            usuarioNombre: 'Sistema',
            accion: 'Periodo generado según contrato vigente',
            detalles: `Importe previsto establecido en ${rentaPeriodo} € según condiciones del contrato`,
          },
        ],
      };

      result.push(nuevoPeriodo);
    }

    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }

  // Conservar apuntes reales importados desde RentaSync si su fecha quedó fuera de [inicio, fin]
  const incluidos = new Set(result.map((r) => r.periodoMesAnio));
  for (const existing of existingCobros) {
    if (
      !incluidos.has(existing.periodoMesAnio) &&
      existing.estado !== 'ANULADO' &&
      (existing.observaciones || '').includes('Importado desde RentaSync')
    ) {
      result.push({
        ...existing,
        habitacionId: existing.habitacionId || contrato.habitacionId,
      });
      incluidos.add(existing.periodoMesAnio);
    }
  }

  // Ordenar cronológicamente ascendente
  return result.sort((a, b) => {
    if (a.anio !== b.anio) return a.anio - b.anio;
    return a.mes - b.mes;
  });
}

/**
 * Asegura que un contrato tenga su registroCobros completo e inicializado.
 */
export function asegurarContratoCobros(contrato: ContratoFormalizacion): ContratoFormalizacion {
  const periodos = generarPeriodosParaContrato(contrato);
  return {
    ...contrato,
    registroCobros: periodos,
  };
}

/**
 * Obtiene todos los periodos de cobro de un inmueble físico determinado,
 * sumando los de su contrato activo y los de sus contratos anteriores.
 * Toda la historia se mantiene permanentemente vinculada al inmuebleId.
 */
export function obtenerCobrosInmueble(
  inmuebleId: string,
  contratos: ContratoFormalizacion[]
): CobroPeriodo[] {
  const inmuebleContratos = contratos.filter((c) => c.inmuebleId === inmuebleId);
  const todosPeriodos: CobroPeriodo[] = [];

  for (const contrato of inmuebleContratos) {
    const periodos = contrato.registroCobros && contrato.registroCobros.length > 0
      ? contrato.registroCobros
      : generarPeriodosParaContrato(contrato);
    todosPeriodos.push(...periodos);
  }

  // Ordenar por año y mes descendente (más recientes primero)
  return todosPeriodos.sort((a, b) => {
    if (a.anio !== b.anio) return b.anio - a.anio;
    return b.mes - a.mes;
  });
}

/**
 * Obtiene todos los periodos de cobro de una lista de contratos (ej. scoped para el usuario).
 */
export function obtenerTodosCobros(contratos: ContratoFormalizacion[]): CobroPeriodo[] {
  const todos: CobroPeriodo[] = [];
  for (const contrato of contratos) {
    const periodos = contrato.registroCobros && contrato.registroCobros.length > 0
      ? contrato.registroCobros
      : generarPeriodosParaContrato(contrato);
    todos.push(...periodos);
  }
  return todos.sort((a, b) => {
    if (a.anio !== b.anio) return b.anio - a.anio;
    return b.mes - a.mes;
  });
}

/**
 * Registra o actualiza el pago de un periodo mensual con trazabilidad inmutable.
 */
export function registrarPagoPeriodo(
  contrato: ContratoFormalizacion,
  periodoId: string,
  datosPago: {
    importeRecibido: number;
    fechaPago: string;
    metodoPago?: 'transferencia' | 'domiciliacion' | 'bizum' | 'efectivo' | 'otro';
    estado?: EstadoCobroAlquiler;
    observaciones?: string;
    justificante?: JustificanteCobro;
    referenciaBancaria?: string;
  },
  usuario?: UsuarioApp | null
): ContratoFormalizacion {
  const periodos = generarPeriodosParaContrato(contrato);
  const idx = periodos.findIndex((p) => p.id === periodoId);
  if (idx === -1) return contrato;

  const actual = periodos[idx];
  const estadoNuevo: EstadoCobroAlquiler = datosPago.estado || (
    datosPago.importeRecibido >= actual.importePrevisto ? 'RECIBIDO' : 'INCIDENCIA'
  );

  const cambioItem: HistorialCobroItem = {
    id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    fecha: new Date().toISOString(),
    usuarioId: usuario?.id,
    usuarioNombre: usuario?.nombre || usuario?.email || 'Administrador',
    accion: actual.importeRecibido > 0 ? 'Modificación de pago' : 'Registro de pago recibido',
    estadoAnterior: actual.estado,
    estadoNuevo,
    importeAnterior: actual.importeRecibido,
    importeNuevo: datosPago.importeRecibido,
    detalles: datosPago.observaciones || `Cobro de ${datosPago.importeRecibido} € registrado el ${datosPago.fechaPago}`,
  };

  const periodoActualizado: CobroPeriodo = {
    ...actual,
    importeRecibido: datosPago.importeRecibido,
    fechaPago: datosPago.fechaPago,
    metodoPago: datosPago.metodoPago || actual.metodoPago || 'transferencia',
    estado: estadoNuevo,
    observaciones: datosPago.observaciones !== undefined ? datosPago.observaciones : actual.observaciones,
    referenciaBancaria: datosPago.referenciaBancaria || actual.referenciaBancaria,
    justificante: datosPago.justificante || actual.justificante,
    registradoPor: usuario?.nombre || usuario?.email || 'Administrador',
    registradoPorId: usuario?.id,
    fechaRegistro: actual.fechaRegistro || new Date().toISOString(),
    ultimaModificacion: new Date().toISOString(),
    historialCambios: [cambioItem, ...actual.historialCambios],
  };

  const nuevosPeriodos = [...periodos];
  nuevosPeriodos[idx] = periodoActualizado;

  return {
    ...contrato,
    registroCobros: nuevosPeriodos,
    fechaActualizacion: new Date().toISOString(),
  };
}

/**
 * Registra una incidencia en un periodo de cobro.
 */
export function registrarIncidenciaPeriodo(
  contrato: ContratoFormalizacion,
  periodoId: string,
  motivoIncidencia: string,
  usuario?: UsuarioApp | null
): ContratoFormalizacion {
  const periodos = generarPeriodosParaContrato(contrato);
  const idx = periodos.findIndex((p) => p.id === periodoId);
  if (idx === -1) return contrato;

  const actual = periodos[idx];
  const cambioItem: HistorialCobroItem = {
    id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    fecha: new Date().toISOString(),
    usuarioId: usuario?.id,
    usuarioNombre: usuario?.nombre || usuario?.email || 'Administrador',
    accion: 'Incidencia de cobro reportada',
    estadoAnterior: actual.estado,
    estadoNuevo: 'INCIDENCIA',
    detalles: motivoIncidencia,
  };

  const periodoActualizado: CobroPeriodo = {
    ...actual,
    estado: 'INCIDENCIA',
    motivoIncidencia,
    ultimaModificacion: new Date().toISOString(),
    historialCambios: [cambioItem, ...actual.historialCambios],
  };

  const nuevosPeriodos = [...periodos];
  nuevosPeriodos[idx] = periodoActualizado;

  return {
    ...contrato,
    registroCobros: nuevosPeriodos,
    fechaActualizacion: new Date().toISOString(),
  };
}

/**
 * Calcula los totales agregados de un conjunto de periodos de cobro.
 */
export function calcularResumenCobros(cobros: CobroPeriodo[]) {
  let totalPrevisto = 0;
  let totalRecibido = 0;
  let totalPendiente = 0;
  let totalRetrasado = 0;
  let totalIncidencias = 0;
  let countCobrados = 0;
  let countPendientes = 0;
  let countRetrasados = 0;
  let countIncidencias = 0;
  let countConJustificante = 0;

  let totalPeriodosActivos = 0;

  for (const c of cobros) {
    if (c.estado === 'ANULADO') continue;
    totalPeriodosActivos++;
    totalPrevisto += c.importePrevisto || 0;
    totalRecibido += c.importeRecibido || 0;

    if (c.estado === 'RECIBIDO' || c.estado === 'VERIFICADO' || c.estado === 'PAGADO') {
      countCobrados++;
    } else if (c.estado === 'RETRASADO') {
      countRetrasados++;
      totalRetrasado += (c.importePrevisto || 0) - (c.importeRecibido || 0);
    } else if (c.estado === 'INCIDENCIA') {
      countIncidencias++;
      totalIncidencias += (c.importePrevisto || 0) - (c.importeRecibido || 0);
    } else {
      // PENDIENTE
      countPendientes++;
      totalPendiente += (c.importePrevisto || 0) - (c.importeRecibido || 0);
    }

    if (c.justificante) {
      countConJustificante++;
    }
  }

  const porcentajeCobrado = totalPrevisto > 0 ? Math.round((totalRecibido / totalPrevisto) * 100) : 0;

  return {
    totalPrevisto,
    totalRecibido,
    totalPendiente,
    totalRetrasado,
    totalIncidencias,
    countCobrados,
    countPendientes,
    countRetrasados,
    countIncidencias,
    countConJustificante,
    porcentajeCobrado,
    totalPeriodos: totalPeriodosActivos,
  };
}

/**
 * Prepara la estructura para el futuro resumen fiscal anual de un inmueble.
 * Agrupa todos los inquilinos y contratos que han habitado el inmueble en el año fiscal,
 * garantizando que si cambiaron inquilinos o rentas, se conserve cada tramo y el total cobrado.
 */
export function generarResumenFiscalInmueble(
  inmuebleId: string,
  anio: number,
  inmuebles: Inmueble[],
  contratos: ContratoFormalizacion[]
): ResumenFiscalInmuebleAnual | null {
  const inmueble = inmuebles.find((i) => i.id === inmuebleId);
  if (!inmueble) return null;

  const inmuebleContratos = contratos.filter((c) => c.inmuebleId === inmuebleId);
  const contratosPeriodos: ResumenFiscalInmuebleAnual['contratosPeriodos'] = [];

  let totalAnualPrevisto = 0;
  let totalAnualCobrado = 0;
  let totalAnualPendiente = 0;
  let totalAnualIncidencias = 0;
  let mesesCobradosCount = 0;
  let justificantesCount = 0;

  for (const contrato of inmuebleContratos) {
    const periodos = contrato.registroCobros && contrato.registroCobros.length > 0
      ? contrato.registroCobros
      : generarPeriodosParaContrato(contrato);

    // Filtrar periodos del año seleccionado excluyendo los anulados
    const periodosAnio = periodos.filter((p) => p.anio === anio && p.estado !== 'ANULADO');
    if (periodosAnio.length === 0) continue;

    let subtotalCobrado = 0;
    const mesesDetalle = periodosAnio.map((p) => {
      totalAnualPrevisto += p.importePrevisto || 0;
      totalAnualCobrado += p.importeRecibido || 0;
      subtotalCobrado += p.importeRecibido || 0;

      if (p.estado === 'RECIBIDO' || p.estado === 'VERIFICADO' || p.estado === 'PAGADO') {
        mesesCobradosCount++;
      } else if (p.estado === 'RETRASADO') {
        totalAnualPendiente += (p.importePrevisto || 0) - (p.importeRecibido || 0);
      } else if (p.estado === 'INCIDENCIA') {
        totalAnualIncidencias += (p.importePrevisto || 0) - (p.importeRecibido || 0);
      } else {
        totalAnualPendiente += (p.importePrevisto || 0) - (p.importeRecibido || 0);
      }

      if (p.justificante) {
        justificantesCount++;
      }

      return {
        mes: p.mes,
        nombreMes: p.nombreMes,
        importePrevisto: p.importePrevisto,
        importeRecibido: p.importeRecibido,
        fechaPago: p.fechaPago,
        estado: p.estado,
        tieneJustificante: !!p.justificante,
        justificanteId: p.justificante?.id,
        justificanteNombre: p.justificante?.nombreArchivo,
      };
    });

    contratosPeriodos.push({
      contratoId: contrato.id,
      inquilinoId: contrato.candidatoId,
      inquilinoNombre: contrato.candidatoNombre,
      inquilinoDni: contrato.candidatoDni,
      fechaInicio: contrato.fechaInicioContrato,
      fechaFin: contrato.fechaFinContrato,
      rentaMensual: contrato.rentaMensual,
      meses: mesesDetalle,
      subtotalCobrado,
    });
  }

  return {
    inmuebleId: inmueble.id,
    inmuebleDireccion: inmueble.direccion,
    inmuebleCiudad: inmueble.ciudad,
    referenciaCatastral: inmueble.referenciaCatastral || inmueble.datosFiscales?.referenciaCatastral,
    propietarioId: inmueble.propietarioId || inmueble.propietarioPrincipalId || '',
    propietarioNombre: inmueble.datosFiscales?.propietarioPrincipal?.nombre || 'Propietario',
    anio,
    totalAnualPrevisto,
    totalAnualCobrado,
    totalAnualPendiente,
    totalAnualIncidencias,
    mesesCobradosCount,
    contratosPeriodos,
    justificantesCount,
  };
}

/** Contratos que alimentan ingresos actuales según modalidad (sin mezclar modelos). */
export function contratosIngresosSegunModalidad(
  inmueble: Inmueble,
  contratos: ContratoFormalizacion[]
): ContratoFormalizacion[] {
  const delInmueble = contratos.filter((c) => c.inmuebleId === inmueble.id);
  if (inmueble.modalidadAlquiler === 'habitaciones') {
    return delInmueble.filter((c) => !!c.habitacionId);
  }
  return delInmueble.filter((c) => !c.habitacionId);
}

export function cobrosPorHabitacion(
  cobros: CobroPeriodo[],
  habitacionId: string
): CobroPeriodo[] {
  return cobros.filter((c) => c.habitacionId === habitacionId);
}

export function claveIdempotenteCobro(contratoId: string, periodoMesAnio: string): string {
  const [y, m] = periodoMesAnio.split('-');
  return `cobro_${contratoId}_${y}_${m}`;
}

export function generarPeriodosIdempotente(contrato: ContratoFormalizacion): CobroPeriodo[] {
  const primera = generarPeriodosParaContrato(contrato);
  return generarPeriodosParaContrato({ ...contrato, registroCobros: primera });
}

export function ingresosInmuebleDesdeCircuito(
  inmueble: Inmueble,
  contratos: ContratoFormalizacion[]
) {
  const vigentes = contratosIngresosSegunModalidad(inmueble, contratos);
  const cobros = obtenerTodosCobros(vigentes);
  const resumen = calcularResumenCobros(cobros);
  return {
    ingresoPrevisto: resumen.totalPrevisto,
    ingresoCobrado: resumen.totalRecibido,
    ingresoPendiente: resumen.totalPendiente,
    ingresoVencido: resumen.totalRetrasado + resumen.totalIncidencias,
    cobros,
  };
}

export function rentabilidadInmuebleDesdeCircuito(
  inmueble: Inmueble,
  contratos: ContratoFormalizacion[]
): { base: number; ingresosCobrados: number; rentabilidadPct: number | null } {
  const { ingresoCobrado } = ingresosInmuebleDesdeCircuito(inmueble, contratos);
  const base = Number(inmueble.valorAdquisicion) || 0;
  if (!base) return { base: 0, ingresosCobrados: ingresoCobrado, rentabilidadPct: null };
  return {
    base,
    ingresosCobrados: ingresoCobrado,
    rentabilidadPct: Math.round((ingresoCobrado / base) * 10000) / 100,
  };
}

export function historialEconomicoHabitacion(
  habitacionId: string,
  contratos: ContratoFormalizacion[]
) {
  const contratosHab = contratos.filter((c) => c.habitacionId === habitacionId);
  const cobros = obtenerTodosCobros(contratosHab);
  return { contratos: contratosHab, cobros, resumen: calcularResumenCobros(cobros) };
}

export function impagoAisladoEntreHabitaciones(
  cobrosA: CobroPeriodo[],
  cobrosB: CobroPeriodo[]
): boolean {
  const aImpago = cobrosA.some((c) => c.estado === 'RETRASADO' || c.estado === 'INCIDENCIA');
  const bSano = cobrosB.every((c) => c.estado !== 'RETRASADO' && c.estado !== 'INCIDENCIA');
  return aImpago && bSano;
}

export function payloadEconomicoIdsCruzadosDenegado(
  incoming: { inmuebleId: string; contratoId?: string; habitacionId?: string; propietarioId?: string },
  contrato: ContratoFormalizacion
): boolean {
  if (incoming.inmuebleId !== contrato.inmuebleId) return true;
  if (incoming.contratoId && incoming.contratoId !== contrato.id) return true;
  if (incoming.habitacionId && contrato.habitacionId && incoming.habitacionId !== contrato.habitacionId) {
    return true;
  }
  if (incoming.propietarioId && contrato.propietarioId && incoming.propietarioId !== contrato.propietarioId) {
    return true;
  }
  return false;
}
