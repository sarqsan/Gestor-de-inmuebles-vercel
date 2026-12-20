import { CobroPeriodo, ContratoFormalizacion, HistorialCobroItem } from '../types';
import { extractYearMonth, MESES_NOMBRES, rentaVigenteEnPeriodo } from './cobrosEngine';

export interface OpcionesReajusteFechas {
  fechaInicioContrato: string;
  fechaFinContrato?: string;
  darPorAbonadosMesesVencidos?: boolean;
  limiteMesesFuturos?: number;
  usuarioNombre?: string;
  usuarioId?: string;
  ahoraISO?: string;
  hoyISO?: string;
}

export interface ResumenReajusteFechas {
  startYM: string;
  endYM: string;
  esContratoVigente: boolean;
  mesesConservados: number;
  mesesAnadidos: CobroPeriodo[];
  mesesAbonados: CobroPeriodo[];
  mesesDescontados: CobroPeriodo[];
  importeAnadidoAbonado: number;
  importeDescontado: number;
}

export interface ResultadoReajusteFechas extends ResumenReajusteFechas {
  contratoActualizado: ContratoFormalizacion;
}

function toYM(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function parseYM(ym: string): { year: number; month: number } {
  const [y, m] = ym.split('-').map(Number);
  return { year: y, month: m };
}

function addMonthsToYM(ym: string, offset: number): string {
  const { year, month } = parseYM(ym);
  const total = year * 12 + (month - 1) + offset;
  const newYear = Math.floor(total / 12);
  const newMonth = (total % 12) + 1;
  return toYM(newYear, newMonth);
}

function getLocalTodayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function esContratoActualmenteVigente(
  contrato: Pick<ContratoFormalizacion, 'esVigente' | 'estado'>
): boolean {
  return (
    contrato.esVigente !== false &&
    contrato.estado !== 'FINALIZADO' &&
    contrato.estado !== 'RESCINDIDO' &&
    contrato.estado !== 'CANCELADO'
  );
}

/**
 * Calcula los nuevos periodos mensuales tras modificar `fechaInicioContrato` y/o
 * `fechaFinContrato` (tanto en contratos en vigor como en históricos/finalizados):
 * - Ampliar el rango añade los meses faltantes. Los meses vencidos/históricos
 *   (<= mes actual, o todos si el contrato ya no está en vigor) se marcan
 *   automáticamente como `PAGADO` si `darPorAbonadosMesesVencidos` es `true`.
 * - Reducir el rango descuenta (elimina) los meses que quedan fuera de
 *   `[startYM, endYM]` para que no computen como cobros ni en el resumen fiscal.
 * - Los meses que ya existían dentro del nuevo rango conservan intactos sus
 *   pagos, justificantes e incidencias.
 */
export function reajustarFechasYCuotasContrato(
  contrato: ContratoFormalizacion,
  opciones: OpcionesReajusteFechas
): ResultadoReajusteFechas {
  const fechaInicioLimpia = (opciones.fechaInicioContrato || '').trim();
  const fechaFinLimpia = (opciones.fechaFinContrato || '').trim();

  const inicioParsed = extractYearMonth(fechaInicioLimpia);
  if (!inicioParsed) {
    throw new Error('Introduce una fecha de inicio válida (AAAA-MM-DD).');
  }

  const esVigente = esContratoActualmenteVigente(contrato);
  let finParsed = fechaFinLimpia ? extractYearMonth(fechaFinLimpia) : null;
  if (fechaFinLimpia && !finParsed) {
    throw new Error('La fecha de fin introducida no es válida.');
  }

  if (!esVigente && !fechaFinLimpia) {
    throw new Error('Un contrato finalizado/histórico debe tener fecha de fin.');
  }

  if (fechaFinLimpia && fechaInicioLimpia > fechaFinLimpia) {
    throw new Error('La fecha de inicio no puede ser posterior a la fecha de fin.');
  }

  const startYM = toYM(inicioParsed.year, inicioParsed.month);
  const hoyISO = opciones.hoyISO || getLocalTodayISO();
  const currentYM = hoyISO.slice(0, 7);
  const limiteFuturos = opciones.limiteMesesFuturos ?? 2;
  const darPorAbonados = opciones.darPorAbonadosMesesVencidos ?? true;
  const ahoraISO = opciones.ahoraISO || new Date().toISOString();

  let endYM: string;
  if (!esVigente) {
    endYM = finParsed ? toYM(finParsed.year, finParsed.month) : currentYM;
  } else {
    const horizonYM = addMonthsToYM(currentYM, limiteFuturos);
    if (finParsed) {
      const finYM = toYM(finParsed.year, finParsed.month);
      const clamped = finYM < horizonYM ? finYM : horizonYM;
      endYM = clamped < startYM ? startYM : clamped;
    } else {
      endYM = horizonYM < startYM ? startYM : horizonYM;
    }
  }

  if (endYM < startYM) {
    throw new Error('El rango mensual resultante entre inicio y fin es inválido.');
  }

  const existingList = Array.isArray(contrato.registroCobros) ? contrato.registroCobros : [];
  const existingMap = new Map<string, CobroPeriodo>();
  const mesesDescontados: CobroPeriodo[] = [];

  for (const cobro of existingList) {
    if (cobro.periodoMesAnio < startYM || cobro.periodoMesAnio > endYM) {
      mesesDescontados.push(cobro);
    } else {
      existingMap.set(cobro.periodoMesAnio, cobro);
    }
  }

  const diaLimite = Math.min(Math.max(contrato.diaLimitePagoMes || 5, 1), 28);
  const nuevosCobros: CobroPeriodo[] = [];
  const mesesAnadidos: CobroPeriodo[] = [];
  const mesesAbonados: CobroPeriodo[] = [];
  let mesesConservados = 0;

  let cursor = startYM;
  let guard = 0;
  while (cursor <= endYM && guard < 600) {
    guard++;
    const existing = existingMap.get(cursor);
    if (existing) {
      mesesConservados++;
      nuevosCobros.push({
        ...existing,
        habitacionId: existing.habitacionId || contrato.habitacionId,
      });
    } else {
      const { year, month } = parseYM(cursor);
      const rentaPeriodo = rentaVigenteEnPeriodo(contrato, cursor);
      const fechaVenc = `${cursor}-${String(diaLimite).padStart(2, '0')}`;
      const esVencidoOHistorico = !esVigente || cursor <= currentYM;
      const marcarPagado = darPorAbonados && esVencidoOHistorico;
      const yaPasoVencimiento = fechaVenc < hoyISO;

      const cambioInicial: HistorialCobroItem = {
        id: `hist_${Date.now()}_${guard}_${Math.random().toString(36).slice(2, 6)}`,
        fecha: ahoraISO,
        usuarioId: opciones.usuarioId,
        usuarioNombre: opciones.usuarioNombre || 'Propietario',
        accion: marcarPagado
          ? 'Mes dado por abonado al ajustar fechas del contrato'
          : 'Periodo generado al ajustar fechas del contrato',
        estadoNuevo: marcarPagado ? 'PAGADO' : yaPasoVencimiento ? 'RETRASADO' : 'PENDIENTE',
        importeNuevo: marcarPagado ? rentaPeriodo : 0,
        detalles: `Ajuste de fechas (${fechaInicioLimpia}${fechaFinLimpia ? ` → ${fechaFinLimpia}` : ' · en vigor'}). Previsto: ${rentaPeriodo} €.`,
      };

      const nuevoPeriodo: CobroPeriodo = {
        id: `cobro_${contrato.id}_${year}_${String(month).padStart(2, '0')}`,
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
        mes: month,
        anio: year,
        periodoMesAnio: cursor,
        nombreMes: `${MESES_NOMBRES[month - 1]} ${year}`,
        importePrevisto: rentaPeriodo,
        importeRecibido: marcarPagado ? rentaPeriodo : 0,
        fechaVencimiento: fechaVenc,
        fechaPago: marcarPagado ? fechaVenc : undefined,
        metodoPago: marcarPagado ? 'transferencia' : undefined,
        estado: marcarPagado ? 'PAGADO' : yaPasoVencimiento ? 'RETRASADO' : 'PENDIENTE',
        observaciones: marcarPagado
          ? 'Abonado automáticamente al ampliar fechas del contrato'
          : undefined,
        registradoPor: marcarPagado ? opciones.usuarioNombre || 'Propietario' : undefined,
        registradoPorId: marcarPagado ? opciones.usuarioId : undefined,
        fechaRegistro: ahoraISO,
        ultimaModificacion: ahoraISO,
        historialCambios: [cambioInicial],
      };

      mesesAnadidos.push(nuevoPeriodo);
      if (marcarPagado) {
        mesesAbonados.push(nuevoPeriodo);
      }
      nuevosCobros.push(nuevoPeriodo);
    }

    cursor = addMonthsToYM(cursor, 1);
  }

  nuevosCobros.sort((a, b) => (a.anio !== b.anio ? a.anio - b.anio : a.mes - b.mes));

  const importeAnadidoAbonado = mesesAbonados.reduce((sum, p) => sum + (Number(p.importeRecibido) || 0), 0);
  const importeDescontado = mesesDescontados.reduce((sum, p) => sum + (Number(p.importeRecibido) || 0), 0);

  const partesDetalle: string[] = [
    `Fechas actualizadas: ${fechaInicioLimpia} → ${fechaFinLimpia || 'En vigor (LAU)'}`,
  ];
  if (mesesAnadidos.length > 0) {
    partesDetalle.push(
      `+${mesesAnadidos.length} mes(es) añadido(s) (${mesesAbonados.length} abonado(s))`
    );
  }
  if (mesesDescontados.length > 0) {
    partesDetalle.push(`-${mesesDescontados.length} mes(es) descontado(s)`);
  }

  const contratoActualizado: ContratoFormalizacion = {
    ...contrato,
    fechaInicioContrato: fechaInicioLimpia,
    fechaFinContrato: fechaFinLimpia || undefined,
    registroCobros: nuevosCobros,
    fechaActualizacion: ahoraISO,
    historial: [
      ...(Array.isArray(contrato.historial) ? contrato.historial : []),
      {
        id: `h_fechas_${Date.now()}`,
        fecha: ahoraISO,
        autor: 'propietario',
        accion: 'Modificación de fechas y recalculo de mensualidades',
        detalle: partesDetalle.join(' · '),
      },
    ],
  };

  return {
    contratoActualizado,
    startYM,
    endYM,
    esContratoVigente: esVigente,
    mesesConservados,
    mesesAnadidos,
    mesesAbonados,
    mesesDescontados,
    importeAnadidoAbonado,
    importeDescontado,
  };
}

export function previsualizarReajusteFechas(
  contrato: ContratoFormalizacion,
  opciones: OpcionesReajusteFechas
): { ok: true; resumen: ResumenReajusteFechas } | { ok: false; error: string } {
  try {
    const res = reajustarFechasYCuotasContrato(contrato, opciones);
    return {
      ok: true,
      resumen: {
        startYM: res.startYM,
        endYM: res.endYM,
        esContratoVigente: res.esContratoVigente,
        mesesConservados: res.mesesConservados,
        mesesAnadidos: res.mesesAnadidos,
        mesesAbonados: res.mesesAbonados,
        mesesDescontados: res.mesesDescontados,
        importeAnadidoAbonado: res.importeAnadidoAbonado,
        importeDescontado: res.importeDescontado,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Fechas inválidas.',
    };
  }
}
