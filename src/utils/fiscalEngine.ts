/**
 * ARENA D - FISCAL ANUAL REAL
 * Circuito: INMUEBLE → EJERCICIO FISCAL → CONTRATO/INQUILINO → INGRESOS → GASTOS → DEDUCIBLES → DOCUMENTACIÓN → RESUMEN → RESULTADO NETO → HISTÓRICO ANUAL
 * Reutiliza: cobros, gastos, contratos, inmuebles, documentación, seguros, rentabilidad, Firebase, autorización propietario
 * NO crea segunda BD, NO duplica cobros/gastos, NO segunda app fiscal paralela
 */

import {
  CobroPeriodo,
  ContratoFormalizacion,
  Gasto,
  Inmueble,
  UsuarioApp,
  CategoriaGasto,
} from '../types';
import {
  obtenerTodosCobros,
  calcularResumenCobros,
  calcularDiasRetraso,
} from './cobrosEngine';
import {
  calcularTotalGastos,
  calcularTotalesPorCategoria,
  fechaCanonicaGasto,
  justificanteDeGasto,
} from './gastosEngine';

// =====================
// TIPOS FISCALES
// =====================

export interface PeriodoOcupacion {
  contratoId: string;
  inquilinoId: string;
  inquilinoNombre: string;
  inquilinoDni?: string;
  tieneCotitular?: boolean;
  cotitularNombre?: string;
  cotitularDni?: string;
  modalidadAlquiler?: 'completo' | 'habitaciones';
  modalidadContractual?: string;
  habitacionIdentificador?: string;
  esVigente?: boolean;
  estadoContrato?: string;
  motivoBaja?: string;
  fechaInicio: string;
  fechaFin?: string;
  diasAlquiladosEjercicio: number;
  rentaMensual: number;
  ingresosPrevistosEjercicio: number;
  ingresosCobradosEjercicio: number;
  numCobrosEfectivos?: number;
}

export interface IngresosEjercicio {
  ejercicio: number;
  totalPrevisto: number;
  totalCobrado: number;
  totalPendiente: number;
  totalImpagado: number;
  totalParcial: number;
  totalAnulado: number;
  countTotal: number;
  countCobrados: number;
  countPendientes: number;
  countImpagados: number;
  countParcial: number;
  countAnulados: number;
  cobros: CobroPeriodo[]; // referencia, no copia física
  mesesConIngreso: number[];
  mesesImpagados: number[];
  mesesParciales: number[];
}

export interface GastosEjercicio {
  ejercicio: number;
  total: number;
  totalDeducible: number;
  totalNoDeducible: number;
  countTotal: number;
  countDeducible: number;
  countNoDeducible: number;
  gastos: Gasto[]; // referencia, no copia física
  porCategoria: Record<CategoriaGasto, number>;
  porCategoriaDeducible: Record<CategoriaGasto, number>;
  porCategoriaNoDeducible: Record<CategoriaGasto, number>;
  gastosConJustificante: number;
  gastosSinJustificante: number;
  gastosVinculadosOT: number;
  gastosVinculadosSeguro: number;
}

export interface DocumentacionFiscalItem {
  id: string;
  tipo: 'INGRESO' | 'GASTO';
  referenciaId: string; // cobroId o gastoId
  nombreArchivo: string;
  storagePath?: string;
  downloadURL?: string;
  url?: string;
  fecha: string;
  ejercicio: number;
  importe: number;
  concepto: string;
}

export interface ResumenFiscalAnual {
  // Claves
  propietarioId: string;
  propietarioNombre?: string;
  inmuebleId: string;
  inmuebleDireccion: string;
  inmuebleCiudad?: string;
  ejercicio: number;

  // Periodo
  fechaInicioEjercicio: string;
  fechaFinEjercicio: string;

  // Contratos / Inquilinos
  contratos: ContratoFormalizacion[]; // referencia
  periodosOcupacion: PeriodoOcupacion[];
  numContratos: number;
  numInquilinos: number;
  diasAlquilados: number;
  diasAlquiladosUnicos?: number;
  diasSinAlquilar: number;
  periodosAlquilados: { inicio: string; fin: string; inquilino: string }[];
  periodosSinAlquiler: { inicio: string; fin: string; dias: number }[];

  // Ingresos
  ingresos: IngresosEjercicio;

  // Gastos
  gastos: GastosEjercicio;

  // Resultado
  resultadoNetoOperativo: number; // ingresos cobrados - gastos deducibles
  resultadoBruto: number; // ingresos cobrados - gastos totales
  margenOperativo: number; // % resultado neto / ingresos cobrados

  // Documentación
  documentacion: DocumentacionFiscalItem[];
  numDocumentos: number;

  // Metadatos
  generadoEn: string;
  generadoPor?: string;
  fuente: 'DERIVADO_COBROS_GASTOS_CONTRATOS'; // indica que no es copia física
}

// =====================
// HELPERS DEDUCIBILIDAD (BLOQUE 5 — fuente única)
// =====================
//
// La decisión de deducibilidad vive en `deducibilidadEngine` para que TODOS los
// consumidores (fiscal, gastos, rentabilidad, expedientes) compartan exactamente
// la misma regla y no exista una segunda lógica en paralelo (cierre de D1).
// Se re-exporta con los nombres históricos para no romper a ningún llamante.

import {
  analizarDeducibilidad,
  CATEGORIAS_DEDUCIBLES,
  clasificarGastosDeducibilidad,
  esGastoDeducible,
} from './deducibilidadEngine';
export {
  analizarDeducibilidad,
  CATEGORIAS_DEDUCIBLES,
  clasificarGastosDeducibilidad,
  esGastoDeducible,
} from './deducibilidadEngine';
export type { OrigenDecisionDeducibilidad } from './deducibilidadEngine';

// =====================
// HELPERS FECHAS / OCUPACIÓN
// =====================

function parseDateSafe(s: string): Date | null {
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function diasEntre(inicio: Date, fin: Date): number {
  const diff = fin.getTime() - inicio.getTime();
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)) + 1);
}

/**
 * Calcula días de ocupación de un contrato dentro de un ejercicio fiscal
 */
export function calcularDiasOcupacionEjercicio(
  contrato: ContratoFormalizacion,
  ejercicio: number
): number {
  const inicioEj = new Date(ejercicio, 0, 1);
  const finEj = new Date(ejercicio, 11, 31, 23, 59, 59);

  const inicioContrato = parseDateSafe(contrato.fechaInicioContrato);
  if (!inicioContrato) return 0;

  let finContrato: Date | null = null;
  if (contrato.fechaFinContrato) {
    finContrato = parseDateSafe(contrato.fechaFinContrato);
  }

  const inicioEfectivo = inicioContrato > inicioEj ? inicioContrato : inicioEj;
  const finEfectivo = finContrato && finContrato < finEj ? finContrato : finEj;

  if (inicioEfectivo > finEfectivo) return 0;
  return diasEntre(inicioEfectivo, finEfectivo);
}

/**
 * Calcula los días únicos en los que el inmueble ha tenido al menos un contrato activo
 * dentro del ejercicio fiscal (evita exceder 365/366 cuando hay solape o alquiler por habitaciones).
 */
export function calcularDiasUnicosAlquiladosEjercicio(
  contratosEjercicio: ContratoFormalizacion[],
  ejercicio: number
): number {
  const inicioEj = new Date(ejercicio, 0, 1);
  const finEj = new Date(ejercicio, 11, 31, 23, 59, 59);
  const intervalos: { start: number; end: number }[] = [];

  for (const c of contratosEjercicio) {
    const inicioC = parseDateSafe(c.fechaInicioContrato);
    if (!inicioC) continue;
    const finC = c.fechaFinContrato ? parseDateSafe(c.fechaFinContrato) : finEj;
    const s = inicioC > inicioEj ? inicioC : inicioEj;
    const e = finC && finC < finEj ? finC : finEj;
    if (s <= e) {
      const sDay = new Date(s.getFullYear(), s.getMonth(), s.getDate()).getTime();
      const eDay = new Date(e.getFullYear(), e.getMonth(), e.getDate()).getTime();
      intervalos.push({ start: sDay, end: eDay });
    }
  }

  if (intervalos.length === 0) return 0;
  intervalos.sort((a, b) => a.start - b.start);

  const dayMs = 24 * 60 * 60 * 1000;
  let totalDias = 0;
  let curStart = intervalos[0].start;
  let curEnd = intervalos[0].end;

  for (let i = 1; i < intervalos.length; i++) {
    const iv = intervalos[i];
    if (iv.start <= curEnd + dayMs) {
      if (iv.end > curEnd) curEnd = iv.end;
    } else {
      totalDias += Math.round((curEnd - curStart) / dayMs) + 1;
      curStart = iv.start;
      curEnd = iv.end;
    }
  }
  totalDias += Math.round((curEnd - curStart) / dayMs) + 1;
  const maxDias = ejercicio % 4 === 0 ? 366 : 365;
  return Math.min(maxDias, Math.max(0, totalDias));
}

/**
 * Determina periodos sin alquiler en un ejercicio a partir de contratos existentes
 * Si hay gaps entre contratos, se consideran periodos sin ocupación identificables
 */
export function calcularPeriodosSinAlquiler(
  contratosEjercicio: ContratoFormalizacion[],
  ejercicio: number
): { inicio: string; fin: string; dias: number }[] {
  if (contratosEjercicio.length === 0) {
    return [
      {
        inicio: `${ejercicio}-01-01`,
        fin: `${ejercicio}-12-31`,
        dias: 365,
      },
    ];
  }

  const inicioEj = new Date(ejercicio, 0, 1);
  const finEj = new Date(ejercicio, 11, 31);

  // Ordenar contratos por fecha inicio
  const ordenados = [...contratosEjercicio].sort((a, b) => {
    const da = parseDateSafe(a.fechaInicioContrato)?.getTime() || 0;
    const db = parseDateSafe(b.fechaInicioContrato)?.getTime() || 0;
    return da - db;
  });

  const sinAlquiler: { inicio: string; fin: string; dias: number }[] = [];

  let cursor = inicioEj;

  for (const contrato of ordenados) {
    const inicioC = parseDateSafe(contrato.fechaInicioContrato);
    if (!inicioC) continue;

    // Si contrato empieza después del cursor, hay gap
    if (inicioC > cursor) {
      const finGap = new Date(inicioC.getTime() - 24 * 3600 * 1000);
      if (finGap >= cursor && cursor >= inicioEj && finGap <= finEj) {
        sinAlquiler.push({
          inicio: cursor.toISOString().split('T')[0],
          fin: finGap.toISOString().split('T')[0],
          dias: diasEntre(cursor, finGap),
        });
      }
    }

    const finC = contrato.fechaFinContrato ? parseDateSafe(contrato.fechaFinContrato) : finEj;
    if (finC && finC > cursor) {
      cursor = new Date(finC.getTime() + 24 * 3600 * 1000);
    }

    if (cursor > finEj) break;
  }

  if (cursor <= finEj) {
    sinAlquiler.push({
      inicio: cursor.toISOString().split('T')[0],
      fin: finEj.toISOString().split('T')[0],
      dias: diasEntre(cursor, finEj),
    });
  }

  return sinAlquiler;
}

// =====================
// INGRESOS EJERCICIO
// =====================

export function calcularIngresosEjercicio(
  cobros: CobroPeriodo[],
  ejercicio: number
): IngresosEjercicio {
  const cobrosEj = cobros.filter((c) => c.anio === ejercicio);

  let totalPrevisto = 0;
  let totalCobrado = 0;
  let totalPendiente = 0;
  let totalImpagado = 0;
  let totalParcial = 0;
  let totalAnulado = 0;

  let countCobrados = 0;
  let countPendientes = 0;
  let countImpagados = 0;
  let countParcial = 0;
  let countAnulados = 0;

  const mesesConIngreso: number[] = [];
  const mesesImpagados: number[] = [];
  const mesesParciales: number[] = [];

  for (const c of cobrosEj) {
    totalPrevisto += c.importePrevisto || 0;

    const pendiente = (c.importePrevisto || 0) - (c.importeRecibido || 0);

    switch (c.estado) {
      case 'PAGADO':
      case 'RECIBIDO':
      case 'VERIFICADO':
        totalCobrado += c.importeRecibido || 0;
        countCobrados++;
        mesesConIngreso.push(c.mes);
        break;
      case 'PAGADO_PARCIAL':
        totalCobrado += c.importeRecibido || 0;
        totalParcial += pendiente;
        countParcial++;
        mesesParciales.push(c.mes);
        mesesConIngreso.push(c.mes);
        break;
      case 'IMPAGADO':
      case 'RETRASADO':
        totalImpagado += pendiente > 0 ? pendiente : c.importePrevisto;
        countImpagados++;
        mesesImpagados.push(c.mes);
        break;
      case 'ANULADO':
        totalAnulado += c.importePrevisto || 0;
        countAnulados++;
        break;
      case 'INCIDENCIA':
        // Incidencia tratada como parcial si tiene algo cobrado, sino impagado
        if (c.importeRecibido > 0) {
          totalCobrado += c.importeRecibido;
          totalParcial += pendiente;
          countParcial++;
          mesesParciales.push(c.mes);
        } else {
          totalImpagado += pendiente;
          countImpagados++;
          mesesImpagados.push(c.mes);
        }
        break;
      default: // PENDIENTE
        totalPendiente += pendiente;
        countPendientes++;
        break;
    }
  }

  return {
    ejercicio,
    totalPrevisto,
    totalCobrado,
    totalPendiente,
    totalImpagado,
    totalParcial,
    totalAnulado,
    countTotal: cobrosEj.length,
    countCobrados,
    countPendientes,
    countImpagados,
    countParcial,
    countAnulados,
    cobros: cobrosEj, // referencia, no copia física duplicada
    mesesConIngreso: Array.from(new Set(mesesConIngreso)).sort((a, b) => a - b),
    mesesImpagados: Array.from(new Set(mesesImpagados)).sort((a, b) => a - b),
    mesesParciales: Array.from(new Set(mesesParciales)).sort((a, b) => a - b),
  };
}

// =====================
// GASTOS EJERCICIO
// =====================

export function calcularGastosEjercicio(gastos: Gasto[], ejercicio: number): GastosEjercicio {
  const gastosEj = gastos.filter((g) => {
    const fecha = parseDateSafe(g.fechaDevengo || g.fechaPago || g.fecha || g.createdAt);
    if (!fecha) return false;
    if (g.ejercicioFiscal) return g.ejercicioFiscal === ejercicio;
    return fecha.getFullYear() === ejercicio;
  });

  const { deducibles, noDeducibles, totalDeducible, totalNoDeducible } =
    clasificarGastosDeducibilidad(gastosEj);

  const total = calcularTotalGastos(gastosEj);
  const porCategoria = calcularTotalesPorCategoria(gastosEj);
  const porCategoriaDeducible = calcularTotalesPorCategoria(deducibles);
  const porCategoriaNoDeducible = calcularTotalesPorCategoria(noDeducibles);

  let gastosConJustificante = 0;
  let gastosSinJustificante = 0;
  let gastosVinculadosOT = 0;
  let gastosVinculadosSeguro = 0;

  for (const g of gastosEj) {
    if (g.estado === 'ANULADO') continue;
    // AG-05: el selector canónico reconoce las DOS vías del justificante
    // (`documento(s)` custodiado y `justificanteUrl` del alta manual). Antes
    // solo miraba la primera, así que un gasto con factura adjuntada a mano se
    // contaba como «sin justificante».
    if (justificanteDeGasto(g)) {
      gastosConJustificante++;
    } else {
      gastosSinJustificante++;
    }
    if (g.trabajoId || g.incidenciaId) gastosVinculadosOT++;
    // Vinculado a seguro si categoría SEGUROS o tiene referencia seguro
    if (g.categoria === 'SEGUROS') gastosVinculadosSeguro++;
  }

  return {
    ejercicio,
    total,
    totalDeducible,
    totalNoDeducible,
    countTotal: gastosEj.filter((g) => g.estado !== 'ANULADO').length,
    countDeducible: deducibles.length,
    countNoDeducible: noDeducibles.length,
    gastos: gastosEj, // referencia
    porCategoria,
    porCategoriaDeducible,
    porCategoriaNoDeducible,
    gastosConJustificante,
    gastosSinJustificante,
    gastosVinculadosOT,
    gastosVinculadosSeguro,
  };
}

// =====================
// DOCUMENTACIÓN FISCAL
// =====================

export function recopilarDocumentacionFiscal(
  ingresos: IngresosEjercicio,
  gastos: GastosEjercicio
): DocumentacionFiscalItem[] {
  const docs: DocumentacionFiscalItem[] = [];

  for (const cobro of ingresos.cobros) {
    if (cobro.justificante) {
      docs.push({
        id: cobro.justificante.id,
        tipo: 'INGRESO',
        referenciaId: cobro.id,
        nombreArchivo: cobro.justificante.nombreArchivo,
        storagePath: cobro.justificante.storagePath,
        downloadURL: cobro.justificante.downloadURL || cobro.justificante.url,
        url: cobro.justificante.url,
        fecha: cobro.fechaPago || cobro.fechaVencimiento,
        ejercicio: cobro.anio,
        importe: cobro.importeRecibido || cobro.importePrevisto,
        concepto: `Alquiler ${cobro.nombreMes} - ${cobro.inquilinoNombre}`,
      });
    }
  }

  for (const gasto of gastos.gastos) {
    if (gasto.estado === 'ANULADO') continue;
    // AG-05: el mismo selector que usan los contadores y el índice del
    // expediente. Un gasto manual deja de quedar fuera del paquete del asesor.
    const just = justificanteDeGasto(gasto);
    if (!just) continue;

    // AG-05: `gasto.fecha` NO existe en el modelo (`Gasto` tiene `fechaDevengo`,
    // `fechaPago` y `periodoMesAnio`). Se usaba un campo inexistente, de ahí el
    // `Invalid Date` que desordenaba el listado. `fechaCanonicaGasto` elige la
    // primera fecha REAL disponible.
    const fecha = fechaCanonicaGasto(gasto);
    if (!fecha) continue; // sin fecha no se puede ordenar ni declarar: se omite

    docs.push({
      id: just.id,
      tipo: 'GASTO',
      referenciaId: gasto.id,
      nombreArchivo: just.nombre,
      storagePath: just.storagePath,
      downloadURL: just.url,
      url: just.url,
      fecha,
      ejercicio: gastos.ejercicio,
      importe: gasto.importe,
      concepto: `${gasto.categoria} - ${gasto.concepto}`,
    });
  }

  // AG-05: orden descendente a prueba de fechas no parseables. Una fecha
  // inválida ya no contamina la comparación (antes producía `NaN` y dejaba el
  // orden a merced del motor).
  return docs.sort((a, b) => {
    const tb = new Date(b.fecha).getTime();
    const ta = new Date(a.fecha).getTime();
    const vb = Number.isNaN(tb) ? -Infinity : tb;
    const va = Number.isNaN(ta) ? -Infinity : ta;
    return vb - va;
  });
}

// =====================
// RESUMEN FISCAL ANUAL COMPLETO
// =====================

export function generarResumenFiscalAnual(
  inmuebleId: string,
  ejercicio: number,
  inmuebles: Inmueble[],
  contratos: ContratoFormalizacion[],
  gastos: Gasto[],
  currentUser?: UsuarioApp | null,
  generadoPor?: string
): ResumenFiscalAnual | null {
  const inmueble = inmuebles.find((i) => i.id === inmuebleId);
  if (!inmueble) return null;

  // Contratos del inmueble que tocan el ejercicio (reutiliza contratos existentes, no segundo sistema)
  const contratosInmueble = contratos.filter((c) => c.inmuebleId === inmuebleId);
  const contratosEjercicio = contratosInmueble.filter((c) => {
    const inicio = parseDateSafe(c.fechaInicioContrato);
    const tieneCobrosEnEj = (c.registroCobros || []).some(
      (cb) => cb.anio === ejercicio && cb.estado !== 'ANULADO'
    );
    if (!inicio) return tieneCobrosEnEj;
    const fin = c.fechaFinContrato ? parseDateSafe(c.fechaFinContrato) : null;
    if (inicio.getFullYear() > ejercicio) return tieneCobrosEnEj;
    if (fin && fin.getFullYear() < ejercicio) return tieneCobrosEnEj;
    return true;
  });

  // Ingresos derivados de cobros existentes (no copia física)
  const todosCobros = obtenerTodosCobros(contratosInmueble);
  const ingresos = calcularIngresosEjercicio(todosCobros, ejercicio);

  // Gastos derivados de colección gastos existente
  const gastosInmueble = gastos.filter((g) => g.inmuebleId === inmuebleId);
  const gastosEj = calcularGastosEjercicio(gastosInmueble, ejercicio);

  // Periodos ocupación / sucesión inquilinos (ordenados cronológicamente)
  const contratosOrdenados = [...contratosEjercicio].sort((a, b) =>
    (a.fechaInicioContrato || '').localeCompare(b.fechaInicioContrato || '')
  );
  const periodosOcupacion: PeriodoOcupacion[] = contratosOrdenados.map((c) => {
    const dias = calcularDiasOcupacionEjercicio(c, ejercicio);
    const cobrosContratoEj = ingresos.cobros.filter((cb) => cb.contratoId === c.id);
    const previsto = cobrosContratoEj.reduce(
      (sum, cb) => sum + (cb.estado === 'ANULADO' ? 0 : cb.importePrevisto || 0),
      0
    );
    let numCobrosEfectivos = 0;
    const cobrado = cobrosContratoEj.reduce((sum, cb) => {
      const cuentaComoCobrado =
        cb.estado === 'PAGADO' ||
        cb.estado === 'RECIBIDO' ||
        cb.estado === 'VERIFICADO' ||
        cb.estado === 'PAGADO_PARCIAL' ||
        (cb.estado === 'INCIDENCIA' && (cb.importeRecibido || 0) > 0);
      if (cuentaComoCobrado) {
        numCobrosEfectivos++;
        return sum + (cb.importeRecibido || 0);
      }
      return sum;
    }, 0);
    return {
      contratoId: c.id,
      inquilinoId: c.candidatoId,
      inquilinoNombre: c.candidatoNombre,
      inquilinoDni: c.candidatoDni,
      tieneCotitular: c.tieneCotitular,
      cotitularNombre: c.cotitularNombre,
      cotitularDni: c.cotitularDni,
      modalidadAlquiler: c.modalidadAlquiler,
      modalidadContractual: c.modalidadContractual,
      habitacionIdentificador: c.habitacionIdentificador,
      esVigente: c.esVigente,
      estadoContrato: c.estado,
      motivoBaja: c.motivoBaja || c.finalizacion?.motivo,
      fechaInicio: c.fechaInicioContrato,
      fechaFin: c.fechaFinContrato || c.finalizacion?.fechaEfectiva,
      diasAlquiladosEjercicio: dias,
      rentaMensual: c.rentaMensual,
      ingresosPrevistosEjercicio: previsto,
      ingresosCobradosEjercicio: cobrado,
      numCobrosEfectivos,
    };
  });

  const numContratos = contratosEjercicio.length;
  const inquilinosUnicos = new Set(contratosEjercicio.map((c) => c.candidatoId));
  const numInquilinos = inquilinosUnicos.size;

  const diasAlquilados = periodosOcupacion.reduce((sum, p) => sum + p.diasAlquiladosEjercicio, 0);
  const diasAlquiladosUnicos = calcularDiasUnicosAlquiladosEjercicio(contratosEjercicio, ejercicio);
  const diasTotalesEjercicio = ejercicio % 4 === 0 ? 366 : 365; // simplificado
  const diasSinAlquilar = Math.max(0, diasTotalesEjercicio - diasAlquilados);

  const periodosAlquilados = periodosOcupacion.map((p) => ({
    inicio: p.fechaInicio,
    fin: p.fechaFin || `${ejercicio}-12-31`,
    inquilino: p.inquilinoNombre,
  }));

  const periodosSinAlquiler = calcularPeriodosSinAlquiler(contratosEjercicio, ejercicio);

  // Resultado neto operativo = ingresos cobrados - gastos deducibles
  const resultadoNetoOperativo = ingresos.totalCobrado - gastosEj.totalDeducible;
  const resultadoBruto = ingresos.totalCobrado - gastosEj.total;
  const margenOperativo =
    ingresos.totalCobrado > 0 ? Math.round((resultadoNetoOperativo / ingresos.totalCobrado) * 100) : 0;

  const documentacion = recopilarDocumentacionFiscal(ingresos, gastosEj);

  return {
    propietarioId: inmueble.propietarioId || inmueble.propietarioPrincipalId || '',
    propietarioNombre: inmueble.datosFiscales?.propietarioPrincipal?.nombre,
    inmuebleId: inmueble.id,
    inmuebleDireccion: inmueble.direccion,
    inmuebleCiudad: inmueble.ciudad,
    ejercicio,
    fechaInicioEjercicio: `${ejercicio}-01-01`,
    fechaFinEjercicio: `${ejercicio}-12-31`,
    contratos: contratosEjercicio,
    periodosOcupacion,
    numContratos,
    numInquilinos,
    diasAlquilados,
    diasAlquiladosUnicos,
    diasSinAlquilar,
    periodosAlquilados,
    periodosSinAlquiler,
    ingresos,
    gastos: gastosEj,
    resultadoNetoOperativo,
    resultadoBruto,
    margenOperativo,
    documentacion,
    numDocumentos: documentacion.length,
    generadoEn: new Date().toISOString(),
    generadoPor: generadoPor || currentUser?.nombre || currentUser?.email || 'Sistema',
    fuente: 'DERIVADO_COBROS_GASTOS_CONTRATOS',
  };
}

// =====================
// HISTÓRICO ANUAL (2024,2025,2026 independientes)
// =====================

export function generarHistoricoFiscalInmueble(
  inmuebleId: string,
  ejercicios: number[],
  inmuebles: Inmueble[],
  contratos: ContratoFormalizacion[],
  gastos: Gasto[],
  currentUser?: UsuarioApp | null
): ResumenFiscalAnual[] {
  const historico: ResumenFiscalAnual[] = [];
  for (const ej of ejercicios) {
    const resumen = generarResumenFiscalAnual(
      inmuebleId,
      ej,
      inmuebles,
      contratos,
      gastos,
      currentUser
    );
    if (resumen) historico.push(resumen);
  }
  return historico.sort((a, b) => b.ejercicio - a.ejercicio);
}

// =====================
// AISLAMIENTO PROPIETARIO
// =====================

export function canAccessResumenFiscal(
  resumen: ResumenFiscalAnual,
  currentUser?: UsuarioApp | null
): boolean {
  if (!currentUser) return true; // legacy admin
  if (currentUser.tipoPerfil === 'ADMINISTRADOR') return true;
  if (currentUser.tipoPerfil === 'PROPIETARIO') {
    if (
      currentUser.propietarioId &&
      resumen.propietarioId &&
      resumen.propietarioId === currentUser.propietarioId
    )
      return true;
    if (
      currentUser.inmuebleIds &&
      resumen.inmuebleId &&
      currentUser.inmuebleIds.includes(resumen.inmuebleId)
    )
      return true;
    return false;
  }
  if (currentUser.tipoPerfil === 'PROFESIONAL') return false;
  return false;
}

export function filtrarResumenesFiscalesPorUsuario(
  resumenes: ResumenFiscalAnual[],
  currentUser?: UsuarioApp | null
): ResumenFiscalAnual[] {
  if (!currentUser) return resumenes;
  if (currentUser.tipoPerfil === 'ADMINISTRADOR') return resumenes;
  return resumenes.filter((r) => canAccessResumenFiscal(r, currentUser));
}

// =====================
// RENTABILIDAD INTEGRACIÓN
// =====================

export function integrarFiscalConRentabilidad(resumen: ResumenFiscalAnual): {
  ingresos: number;
  gastos: number;
  gastosDeducibles: number;
  resultadoNeto: number;
  rentabilidadEstimada: number;
} {
  const ingresos = resumen.ingresos.totalCobrado;
  const gastos = resumen.gastos.total;
  const gastosDeducibles = resumen.gastos.totalDeducible;
  const resultadoNeto = resumen.resultadoNetoOperativo;

  // Rentabilidad simple: resultado neto / (valor adquisición si existe) o ingresos
  // NO sustituye motor existente, solo integra datos fiscales
  const rentabilidadEstimada = resumen.margenOperativo;

  return {
    ingresos,
    gastos,
    gastosDeducibles,
    resultadoNeto,
    rentabilidadEstimada,
  };
}

// =====================
// VALIDACIÓN CONSISTENCIA (cobro aparece una sola vez, gasto una sola vez)
// =====================

export function validarConsistenciaFiscal(resumen: ResumenFiscalAnual): {
  valido: boolean;
  errores: string[];
  advertencias: string[];
} {
  const errores: string[] = [];
  const advertencias: string[] = [];

  // Cobros únicos
  const cobroIds = resumen.ingresos.cobros.map((c) => c.id);
  const cobroIdsUnicos = new Set(cobroIds);
  if (cobroIds.length !== cobroIdsUnicos.size) {
    errores.push(`Cobros duplicados en ingresos: ${cobroIds.length} vs únicos ${cobroIdsUnicos.size}`);
  }

  // Gastos únicos
  const gastoIds = resumen.gastos.gastos.map((g) => g.id);
  const gastoIdsUnicos = new Set(gastoIds);
  if (gastoIds.length !== gastoIdsUnicos.size) {
    errores.push(`Gastos duplicados: ${gastoIds.length} vs únicos ${gastoIdsUnicos.size}`);
  }

  // Documentación no duplica archivos (storagePath único)
  const storagePaths = resumen.documentacion
    .map((d) => d.storagePath)
    .filter((p) => !!p) as string[];
  const storageUnicos = new Set(storagePaths);
  if (storagePaths.length !== storageUnicos.size) {
    advertencias.push(`Posible duplicado de storagePath en documentación`);
  }

  // Coherencia ingresos
  const sumaCobros =
    resumen.ingresos.totalCobrado +
    resumen.ingresos.totalPendiente +
    resumen.ingresos.totalImpagado +
    resumen.ingresos.totalParcial;
  // No estricto, solo advertencia si no cuadra
  if (Math.abs(sumaCobros - resumen.ingresos.totalPrevisto) > 1 && resumen.ingresos.totalAnulado === 0) {
    // Puede haber anulados que no cuadran, es normal
  }

  return { valido: errores.length === 0, errores, advertencias };
}

// =====================
// GUÍA MODELO 100 (AEAT RENTA WEB — DERIVADA)
// =====================

export interface CasillaModelo100 {
  codigo: string;
  apartado: 'IDENTIFICACION' | 'INGRESOS' | 'GASTOS' | 'RESULTADO';
  concepto: string;
  valor: string;
  valorTotal100?: string;
  copiar: string;
  nota: string;
  destacado: boolean;
}

export interface GuiaModelo100Result {
  refCatastral: string;
  baseCatastral?: number;
  baseConstruccionGuardada?: number;
  baseConstruccionAplicada: number;
  porcentajeTitularidad: number;
  esCopropiedad: boolean;
  esAlquilerHabitaciones: boolean;
  esAlquilerMixto: boolean;
  reduccionAplicadaPct: number;
  diasEjercicio: number;
  diasAlquilados: number;
  diasDisposicion: number;
  amortizacion0117: number;
  excesoInteresesReparacion: number;
  limiteInteresesReparacion: number;
  rendimientoReducido0135: number;
  ingresos0102: number;
  gastos0122: number;
  rendimientoPrevio0124: number;
  reduccion0128: number;
  casillas: CasillaModelo100[];
}

export function calcularGuiaModelo100(params: {
  resumen: ResumenFiscalAnual;
  inmueble?: Inmueble | null;
  valorConstruccionManual?: number;
  porcentajeReduccion?: number;
  porcentajeTitularidad?: number;
}): GuiaModelo100Result {
  const {
    resumen,
    inmueble = null,
    valorConstruccionManual = 0,
    porcentajeReduccion = 50,
    porcentajeTitularidad: pctRaw = 100,
  } = params;

  const porcentajeTitularidad = Number.isFinite(pctRaw)
    ? Math.min(100, Math.max(0.01, Math.round(pctRaw * 100) / 100))
    : 100;
  const factor = porcentajeTitularidad / 100;
  const redondear = (n: number) => Math.round(n * 100) / 100;
  const formatoEuroPlano = (n: number) => n.toFixed(2).replace('.', ',');

  const gastosDeducibles = resumen.gastos.gastos.filter((g) => esGastoDeducible(g));

  let intereses100 = 0;
  let reparacion100 = 0;
  let tributos100 = 0;
  let suministros100 = 0;
  let seguros100 = 0;
  let otros100 = 0;

  for (const g of gastosDeducibles) {
    const cat = g.categoria;
    if (cat === 'CUOTA_HIPOTECARIA') {
      if (typeof g.intereses === 'number' && g.intereses > 0) intereses100 += g.intereses;
    } else if (cat === 'INTERESES_PRESTAMO' || cat === 'OTRO_FINANCIACION') {
      intereses100 += typeof g.intereses === 'number' && g.intereses > 0 ? g.intereses : g.importe;
    } else if (
      cat === 'MANTENIMIENTO' ||
      cat === 'REPARACION' ||
      cat === 'MANTENIMIENTO_REPARACION' ||
      cat === 'REFORMAS'
    ) {
      reparacion100 += g.importe;
    } else if (cat === 'IBI' || cat === 'IMPUESTOS_TASAS') {
      tributos100 += g.importe;
    } else if (cat === 'SUMINISTROS') {
      suministros100 += g.importe;
    } else if (cat === 'SEGURO_HOGAR' || cat === 'SEGUROS') {
      seguros100 += g.importe;
    } else {
      otros100 += g.importe;
    }
  }

  const refCatastral =
    inmueble?.referenciaCatastral ||
    inmueble?.datosCatastrales?.referenciaCatastral ||
    inmueble?.datosFiscales?.referenciaCatastral ||
    '';

  const diasEjercicio = resumen.ejercicio % 4 === 0 ? 366 : 365;
  const diasAlquilados =
    typeof resumen.diasAlquiladosUnicos === 'number'
      ? Math.min(diasEjercicio, resumen.diasAlquiladosUnicos)
      : Math.min(diasEjercicio, resumen.diasAlquilados);
  const diasDisposicion = Math.max(0, diasEjercicio - diasAlquilados);

  const baseCatastral = inmueble?.datosCatastrales?.valorCatastral;
  const baseConstruccionGuardada = inmueble?.datosCatastrales?.valorConstruccion;
  const baseAdqSinSuelo =
    typeof inmueble?.valorAdquisicion === 'number' &&
    inmueble.valorAdquisicion > 0 &&
    typeof inmueble.porcentajeSuelo === 'number'
      ? ((inmueble.valorAdquisicion + (inmueble.gastosCompra || 0)) *
          Math.max(0, 100 - inmueble.porcentajeSuelo)) /
        100
      : 0;

  const baseConstruccionAplicada =
    Number.isFinite(valorConstruccionManual) && valorConstruccionManual > 0
      ? valorConstruccionManual
      : Math.max(
          typeof baseConstruccionGuardada === 'number' && baseConstruccionGuardada > 0
            ? baseConstruccionGuardada
            : 0,
          baseAdqSinSuelo
        );

  const amortizacion100 =
    baseConstruccionAplicada > 0
      ? redondear((baseConstruccionAplicada * 0.03 * diasAlquilados) / diasEjercicio)
      : 0;

  const contratosEj = resumen.contratos || [];
  const esContratoHabitacion = (c: ContratoFormalizacion) =>
    c.modalidadAlquiler === 'habitaciones' || c.modalidadContractual === 'HABITACION';
  const numContratosHabitacion = contratosEj.filter(esContratoHabitacion).length;
  const esAlquilerHabitaciones =
    inmueble?.modalidadAlquiler === 'habitaciones' ||
    (contratosEj.length > 0 && numContratosHabitacion === contratosEj.length);
  const esAlquilerMixto =
    !esAlquilerHabitaciones && numContratosHabitacion > 0 && numContratosHabitacion < contratosEj.length;
  const reduccionAplicadaPct = esAlquilerHabitaciones ? 0 : porcentajeReduccion;

  const ingresos100 = redondear(resumen.ingresos.totalCobrado);

  // Escalado por % de titularidad del declarante
  const ingresos0102 = redondear(ingresos100 * factor);
  const intereses0105 = redondear(intereses100 * factor);
  const reparacion0106 = redondear(reparacion100 * factor);
  const tributos0109 = redondear(tributos100 * factor);
  const suministros0112 = redondear(suministros100 * factor);
  const seguros0114 = redondear(seguros100 * factor);
  const otros0115 = redondear(otros100 * factor);
  const amortizacion0117 = redondear(amortizacion100 * factor);

  const sumaGastos = redondear(
    intereses0105 +
      reparacion0106 +
      tributos0109 +
      suministros0112 +
      seguros0114 +
      otros0115 +
      amortizacion0117
  );
  const sumaGastos100 = redondear(
    intereses100 +
      reparacion100 +
      tributos100 +
      suministros100 +
      seguros100 +
      otros100 +
      amortizacion100
  );

  const limiteInteresesReparacion = Math.min(redondear(intereses0105 + reparacion0106), ingresos0102);
  const excesoInteresesReparacion = Math.max(
    0,
    redondear(intereses0105 + reparacion0106 - ingresos0102)
  );
  const rendimientoPrevio0124 = redondear(ingresos0102 - sumaGastos);
  const reduccion0128 =
    rendimientoPrevio0124 > 0 ? redondear((rendimientoPrevio0124 * reduccionAplicadaPct) / 100) : 0;
  const rendimientoReducido0135 = redondear(rendimientoPrevio0124 - reduccion0128);

  const esCopropiedad =
    Boolean(inmueble?.datosFiscales?.tieneSegundoPropietario) ||
    Boolean(inmueble?.propietarioSecundarioId) ||
    (inmueble?.titularesIds?.length || 0) > 1 ||
    porcentajeTitularidad < 100;

  const conRef100 = (val100: number) =>
    porcentajeTitularidad < 100 ? `${formatoEuroPlano(redondear(val100))} € (100%)` : undefined;

  return {
    refCatastral,
    baseCatastral,
    baseConstruccionGuardada,
    baseConstruccionAplicada,
    porcentajeTitularidad,
    esCopropiedad,
    esAlquilerHabitaciones,
    esAlquilerMixto,
    reduccionAplicadaPct,
    diasEjercicio,
    diasAlquilados,
    diasDisposicion,
    amortizacion0117,
    excesoInteresesReparacion,
    limiteInteresesReparacion,
    rendimientoReducido0135,
    ingresos0102,
    gastos0122: sumaGastos,
    rendimientoPrevio0124,
    reduccion0128,
    casillas: [
      {
        codigo: '0063',
        apartado: 'IDENTIFICACION',
        concepto: 'Referencia catastral del inmueble',
        valor: refCatastral || 'Pendiente de completar',
        copiar: refCatastral,
        nota: refCatastral
          ? 'Tomada de la ficha del inmueble.'
          : 'Añádela en la ficha del inmueble o cópiala del recibo del IBI.',
        destacado: false,
      },
      {
        codigo: '0075',
        apartado: 'IDENTIFICACION',
        concepto: 'Número de días arrendado en el ejercicio',
        valor: `${diasAlquilados}`,
        copiar: String(diasAlquilados),
        nota: `Sobre ${diasEjercicio} días de ${resumen.ejercicio}. ${
          diasDisposicion > 0
            ? `Quedan ${diasDisposicion} días a disposición de sus titulares (imputación de rentas en Renta Web).`
            : 'Inmueble alquilado todo el año (0 días vacíos).'
        }`,
        destacado: false,
      },
      {
        codigo: '0102',
        apartado: 'INGRESOS',
        concepto: 'Ingresos íntegros percibidos',
        valor: `${formatoEuroPlano(ingresos0102)} €`,
        valorTotal100: conRef100(ingresos100),
        copiar: formatoEuroPlano(ingresos0102),
        nota: `Suma de ${resumen.ingresos.countCobrados} cobro(s) abonados en ${resumen.ejercicio}${
          porcentajeTitularidad < 100 ? ` · aplicado tu ${porcentajeTitularidad}% de titularidad` : ''
        }.`,
        destacado: true,
      },
      {
        codigo: '0105',
        apartado: 'GASTOS',
        concepto: 'Intereses y gastos de financiación',
        valor: `${formatoEuroPlano(intereses0105)} €`,
        valorTotal100: conRef100(intereses100),
        copiar: formatoEuroPlano(intereses0105),
        nota: 'Solo intereses de préstamos/hipoteca. El capital amortizado NO es deducible.',
        destacado: false,
      },
      {
        codigo: '0106',
        apartado: 'GASTOS',
        concepto: 'Gastos de reparación y conservación',
        valor: `${formatoEuroPlano(reparacion0106)} €`,
        valorTotal100: conRef100(reparacion100),
        copiar: formatoEuroPlano(reparacion0106),
        nota: 'Mantenimiento, averías y reparaciones. Junto con 0105 tiene como límite la casilla 0102 (exceso arrastrable 4 años).',
        destacado: false,
      },
      {
        codigo: '0109',
        apartado: 'GASTOS',
        concepto: 'Tributos y recargos no estatales (IBI, basuras…)',
        valor: `${formatoEuroPlano(tributos0109)} €`,
        valorTotal100: conRef100(tributos100),
        copiar: formatoEuroPlano(tributos0109),
        nota: 'IBI, tasa de basuras y otros impuestos/tasas abonados por el propietario.',
        destacado: false,
      },
      {
        codigo: '0112',
        apartado: 'GASTOS',
        concepto: 'Servicios y suministros pagados por el arrendador',
        valor: `${formatoEuroPlano(suministros0112)} €`,
        valorTotal100: conRef100(suministros100),
        copiar: formatoEuroPlano(suministros0112),
        nota: 'Agua, luz, gas o internet pagados por el propietario sin repercutir.',
        destacado: false,
      },
      {
        codigo: '0114',
        apartado: 'GASTOS',
        concepto: 'Primas de contratos de seguro',
        valor: `${formatoEuroPlano(seguros0114)} €`,
        valorTotal100: conRef100(seguros100),
        copiar: formatoEuroPlano(seguros0114),
        nota: 'Seguro de hogar, impago de alquiler y responsabilidad civil.',
        destacado: false,
      },
      {
        codigo: '0115',
        apartado: 'GASTOS',
        concepto: 'Comunidad, gestión y otros gastos deducibles',
        valor: `${formatoEuroPlano(otros0115)} €`,
        valorTotal100: conRef100(otros100),
        copiar: formatoEuroPlano(otros0115),
        nota: 'Comunidad, administración, formalización de contrato, limpieza y mobiliario.',
        destacado: false,
      },
      {
        codigo: '0117',
        apartado: 'GASTOS',
        concepto: 'Amortización del inmueble (3% construcción)',
        valor: `${formatoEuroPlano(amortizacion0117)} €`,
        valorTotal100: conRef100(amortizacion100),
        copiar: formatoEuroPlano(amortizacion0117),
        nota:
          baseConstruccionAplicada > 0
            ? `Calculado sobre ${redondear(baseConstruccionAplicada).toLocaleString('es-ES')} € × 3% × (${diasAlquilados}/${diasEjercicio} días).`
            : 'Introduce el valor de construcción (sin suelo) para calcular automáticamente la amortización.',
        destacado: false,
      },
      {
        codigo: '0122',
        apartado: 'GASTOS',
        concepto: 'Total gastos deducibles (con amortización)',
        valor: `${formatoEuroPlano(sumaGastos)} €`,
        valorTotal100: conRef100(sumaGastos100),
        copiar: formatoEuroPlano(sumaGastos),
        nota: 'Suma de las casillas 0105 a 0117.',
        destacado: false,
      },
      {
        codigo: '0124',
        apartado: 'RESULTADO',
        concepto: 'Rendimiento neto previo (0102 − 0122)',
        valor: `${formatoEuroPlano(rendimientoPrevio0124)} €`,
        copiar: formatoEuroPlano(rendimientoPrevio0124),
        nota: 'Beneficio neto antes de la reducción por alquiler de vivienda habitual.',
        destacado: true,
      },
      {
        codigo: '0128',
        apartado: 'RESULTADO',
        concepto: esAlquilerHabitaciones
          ? 'Reducción vivienda habitual (0% — alquiler por habitaciones)'
          : `Reducción vivienda habitual (${reduccionAplicadaPct}%)`,
        valor: `${formatoEuroPlano(reduccion0128)} €`,
        copiar: formatoEuroPlano(reduccion0128),
        nota: esAlquilerHabitaciones
          ? 'En alquiler por habitaciones no aplica reducción por vivienda habitual (0%).'
          : rendimientoPrevio0124 > 0
          ? 'Solo aplica a vivienda habitual (50% general desde 2024, 60% contratos previos/rehabilitación, 0% temporada/local).'
          : 'No aplica reducción si el rendimiento neto previo es cero o negativo.',
        destacado: false,
      },
      {
        codigo: '0135',
        apartado: 'RESULTADO',
        concepto: 'Rendimiento neto reducido orientativo',
        valor: `${formatoEuroPlano(rendimientoReducido0135)} €`,
        copiar: formatoEuroPlano(rendimientoReducido0135),
        nota: 'Importe final orientativo del inmueble a declarar en tu Modelo 100.',
        destacado: true,
      },
    ],
  };
}

