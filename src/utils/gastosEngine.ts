// ============================================================
// FASE 2.0 — Motor de GASTOS
// Clasifica cada apunte en EXPLOTACIÓN o FINANCIACIÓN y calcula
// totales separados. La distinción es contable y fiscal:
//  · Explotación  -> coste de mantener/alquilar la vivienda; computa al
//                    resultado operativo y suele ser deducible en IRPF.
//  · Financiación -> cuota hipotecaria; es salida de CAJA, no gasto
//                    operativo. La parte de capital amortiza deuda y solo
//                    los intereses son gasto financiero.
// ============================================================

import type {
  CategoriaGasto,
  EstadoGasto,
  FrecuenciaRecurrente,
  Gasto,
  GastoRecurrente,
  Inmueble,
  TipoGasto,
  TrabajoProfesional,
} from '../types';
import { esGastoDeducible } from './deducibilidadEngine';

export interface CategoriaGastoDef {
  value: CategoriaGasto;
  label: string;
  tipo: TipoGasto;
  descripcion: string;
  deduciblePorDefecto: boolean;
  aCargoDePorDefecto: 'arrendador' | 'arrendatario';
}

export function calcularTotalesPorCategoria(gastos: Gasto[]): Record<CategoriaGasto, number> {
  const totales = {} as Record<CategoriaGasto, number>;
  for (const g of gastos) {
    if (g.estado === 'ANULADO') continue;
    totales[g.categoria] = (totales[g.categoria] || 0) + (g.importe || 0);
  }
  return totales;
}

export function calcularTotalGastos(gastos: Gasto[]): number {
  return gastos.filter((g) => g.estado !== 'ANULADO').reduce((sum, g) => sum + (g.importe || 0), 0);
}

export const CATEGORIAS_GASTO: CategoriaGastoDef[] = [
  // --- Explotación -----------------------------------------------------
  {
    value: 'COMUNIDAD',
    label: 'Comunidad de propietarios',
    tipo: 'EXPLOTACION',
    descripcion: 'Cuota ordinaria/derramas de la comunidad de vecinos.',
    deduciblePorDefecto: true,
    aCargoDePorDefecto: 'arrendador',
  },
  {
    value: 'IBI',
    label: 'IBI',
    tipo: 'EXPLOTACION',
    descripcion: 'Impuesto de Bienes Inmuebles.',
    deduciblePorDefecto: true,
    aCargoDePorDefecto: 'arrendador',
  },
  {
    value: 'IMPUESTOS_TASAS',
    label: 'Basuras / Impuestos y tasas',
    tipo: 'EXPLOTACION',
    descripcion: 'Tasa de basuras, vados y otros tributos municipales.',
    deduciblePorDefecto: true,
    aCargoDePorDefecto: 'arrendador',
  },
  {
    value: 'SEGURO_HOGAR',
    label: 'Seguro de hogar',
    tipo: 'EXPLOTACION',
    descripcion: 'Póliza de seguro del continente/contenido de la vivienda.',
    deduciblePorDefecto: true,
    aCargoDePorDefecto: 'arrendador',
  },
  {
    value: 'SUMINISTROS',
    label: 'Suministros',
    tipo: 'EXPLOTACION',
    descripcion: 'Agua, luz, gas, internet cuando van por cuenta del arrendador.',
    deduciblePorDefecto: true,
    aCargoDePorDefecto: 'arrendatario',
  },
  {
    value: 'MANTENIMIENTO',
    label: 'Mantenimiento',
    tipo: 'EXPLOTACION',
    descripcion: 'Mantenimiento preventivo y revisiones periódicas.',
    deduciblePorDefecto: true,
    aCargoDePorDefecto: 'arrendador',
  },
  {
    value: 'REPARACION',
    label: 'Reparación',
    tipo: 'EXPLOTACION',
    descripcion: 'Reparaciones y obras de conservación de la vivienda.',
    deduciblePorDefecto: true,
    aCargoDePorDefecto: 'arrendador',
  },
  {
    value: 'ADMINISTRACION',
    label: 'Comisión de administración',
    tipo: 'EXPLOTACION',
    descripcion: 'Honorarios del administrador/gestor del alquiler.',
    deduciblePorDefecto: true,
    aCargoDePorDefecto: 'arrendador',
  },
  {
    value: 'LIMPIEZA',
    label: 'Limpieza',
    tipo: 'EXPLOTACION',
    descripcion: 'Servicios de limpieza vinculados al inmueble.',
    deduciblePorDefecto: true,
    aCargoDePorDefecto: 'arrendador',
  },
  {
    value: 'OTRO_EXPLOTACION',
    label: 'Otros gastos de explotación',
    tipo: 'EXPLOTACION',
    descripcion: 'Cualquier otro coste operativo del alquiler.',
    deduciblePorDefecto: true,
    aCargoDePorDefecto: 'arrendador',
  },
  // --- Financiación ----------------------------------------------------
  {
    value: 'CUOTA_HIPOTECARIA',
    label: 'Cuota hipotecaria',
    tipo: 'FINANCIACION',
    descripcion:
      'Cuota mensual íntegra del préstamo (capital + intereses). Financiación, no explotación.',
    deduciblePorDefecto: false,
    aCargoDePorDefecto: 'arrendador',
  },
  {
    value: 'INTERESES_PRESTAMO',
    label: 'Intereses de préstamo',
    tipo: 'FINANCIACION',
    descripcion:
      'Parte de intereses de financiación ajena (gasto financiero), si se registra suelta.',
    deduciblePorDefecto: false,
    aCargoDePorDefecto: 'arrendador',
  },
  {
    value: 'OTRO_FINANCIACION',
    label: 'Otros gastos financieros',
    tipo: 'FINANCIACION',
    descripcion: 'Comisiones bancarias, seguros vinculados al préstamo, etc.',
    deduciblePorDefecto: false,
    aCargoDePorDefecto: 'arrendador',
  },
];

const CATEGORIA_MAP: Record<CategoriaGasto, CategoriaGastoDef> = CATEGORIAS_GASTO.reduce(
  (acc, def) => {
    acc[def.value] = def;
    return acc;
  },
  {} as Record<CategoriaGasto, CategoriaGastoDef>
);

export function categoriaDef(categoria: CategoriaGasto): CategoriaGastoDef {
  return (
    CATEGORIA_MAP[categoria] || {
      value: categoria,
      label: categoria,
      tipo: 'EXPLOTACION',
      descripcion: '',
      deduciblePorDefecto: true,
      aCargoDePorDefecto: 'arrendador',
    }
  );
}

export function tipoDeCategoria(categoria: CategoriaGasto): TipoGasto {
  return categoriaDef(categoria).tipo;
}

export const TIPO_GASTO_LABEL: Record<TipoGasto, string> = {
  EXPLOTACION: 'Explotación',
  FINANCIACION: 'Financiación (hipoteca)',
};

export const ESTADO_GASTO_LABEL: Record<EstadoGasto, string> = {
  PENDIENTE: 'Pendiente',
  PAGADO: 'Pagado',
  ANULADO: 'Anulado',
  EN_REVISION: 'En revisión',
};

export function etiquetaMesAnio(periodoMesAnio?: string): string {
  if (!periodoMesAnio) return 'Sin período';
  const [anio, mes] = periodoMesAnio.split('-').map((n) => parseInt(n, 10));
  if (!anio || !mes) return periodoMesAnio;
  const fecha = new Date(anio, mes - 1, 1);
  return fecha.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
}

export function nuevoGastoId(inmuebleId: string): string {
  const seg = (inmuebleId || 'inm').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `gas_${seg}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
}

export function periodoDesdeFecha(fechaISO?: string): string | undefined {
  if (!fechaISO) return undefined;
  const d = new Date(fechaISO.length <= 10 ? `${fechaISO}T00:00:00` : fechaISO);
  if (isNaN(d.getTime())) return undefined;
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  return `${d.getFullYear()}-${mes}`;
}

/**
 * Construye un Gasto nuevo aplicando los valores por defecto propios de la
 * categoría y garantizando la coherencia tipo<->categoría.
 */
export function crearGasto(input: {
  inmuebleId: string;
  propietarioId: string;
  categoria: CategoriaGasto;
  concepto?: string;
  importe?: number;
  fechaDevengo?: string;
  creadoPor?: string;
  creadoPorId?: string;
  contratoId?: string;
}): Gasto {
  const def = categoriaDef(input.categoria);
  const now = new Date().toISOString();
  const fechaDevengo =
    input.fechaDevengo || new Date().toISOString().split('T')[0];
  return {
    id: nuevoGastoId(input.inmuebleId),
    inmuebleId: input.inmuebleId,
    propietarioId: input.propietarioId,
    contratoId: input.contratoId,
    tipo: def.tipo,
    categoria: input.categoria,
    concepto: input.concepto?.trim() || def.label,
    importe: typeof input.importe === 'number' ? input.importe : 0,
    estado: 'PENDIENTE',
    fechaDevengo,
    fechaPago: undefined,
    periodoMesAnio: periodoDesdeFecha(fechaDevengo),
    aCargoDe: def.aCargoDePorDefecto,
    deducible: def.deduciblePorDefecto,
    capitalAmortizado: undefined,
    intereses: undefined,
    metodoPago: 'transferencia',
    notas: '',
    creadoPor: input.creadoPor,
    creadoPorId: input.creadoPorId,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Normaliza un gasto antes de guardarlo: garantiza tipo coherente con la
 * categoría, el período y que el desglose financiero solo exista en
 * FINANCIACION.
 */
export function normalizarGasto(g: Gasto): Gasto {
  const def = categoriaDef(g.categoria);
  const periodo = g.periodoMesAnio || periodoDesdeFecha(g.fechaDevengo);
  const hoy = new Date().toISOString().split('T')[0];
  const normalizado: Gasto = {
    ...g,
    tipo: def.tipo,
    concepto: g.concepto?.trim() || def.label,
    periodoMesAnio: periodo,
    updatedAt: new Date().toISOString(),
  };
  // Coherencia estado <-> fecha de pago.
  if (normalizado.estado === 'PAGADO' && !normalizado.fechaPago) {
    normalizado.fechaPago = normalizado.fechaDevengo || hoy;
  }
  if (normalizado.estado === 'PENDIENTE' || normalizado.estado === 'ANULADO') {
    normalizado.fechaPago = undefined;
  }
  if (def.tipo !== 'FINANCIACION') {
    normalizado.capitalAmortizado = undefined;
    normalizado.intereses = undefined;
  }
  return normalizado;
}

// =====================
// AG-05 · SELECTOR CANÓNICO DEL JUSTIFICANTE DEL GASTO
// =====================
// PROBLEMA QUE RESUELVE
// Un gasto puede llevar su justificante en DOS sitios distintos según por dónde
// se haya dado de alta:
//   · `justificanteUrl` / `justificantePath` — alta manual y flujo OCR.
//   · `documento` / `documentos[]`         — custodia documental P3.
// Cada módulo miraba uno solo. Fiscalidad contaba como «sin justificante» un
// gasto que sí lo tenía (y por tanto no lo incluía en el paquete del asesor),
// mientras que el índice del expediente sí lo reconocía. Dos vistas del mismo
// dato que no coincidían.
//
// SOLUCIÓN
// Un ÚNICO selector puro, sin dependencias de React ni de Firestore, que
// devuelve la vista normalizada del justificante. Todos los consumidores
// (fiscalidad, paquete del asesor, índice del expediente, contadores de la UI)
// pasan por aquí. No se duplica el modelo ni se migran datos: solo se lee.
//
// Precedencia: `documento`/`documentos[]` manda (es la referencia custodiada);
// si no existe, se usa `justificanteUrl`. Así un gasto con ambas vías no se
// cuenta dos veces.

/** Vista canónica del justificante de un gasto. `null` si no tiene ninguno. */
export interface JustificanteCanonico {
  /** Identificador estable para deduplicar listados y contadores. */
  id: string;
  nombre: string;
  /** URL de descarga/visor. Nunca se inventa: si no hay, queda `undefined`. */
  url?: string;
  storagePath?: string;
  /** De dónde se ha tomado: custodia P3 o el respaldo manual del gasto. */
  origen: 'CUSTODIA' | 'JUSTIFICANTE_MANUAL';
  /**
   * `true` cuando la referencia NO está custodiada por P3: el fichero vive en
   * una URL del gasto manual. El paquete del asesor debe declararlo como
   * «referencia no custodiada» en lugar de presentarlo como documento
   * verificado.
   */
  noCustodiado: boolean;
}

/**
 * Devuelve el justificante canónico del gasto, o `null` si no tiene.
 *
 * Es puro y total: no lanza, no accede a red y no escribe. Acepta gastos con
 * cualquiera de las dos formas e incluso con listas vacías.
 */
export function justificanteDeGasto(g: Gasto | null | undefined): JustificanteCanonico | null {
  if (!g) return null;

  // 1. Custodia documental (P3): `documento` o el primero de `documentos[]`.
  // La PRESENCIA del documento basta: hay flujos (p. ej. el gasto generado
  // desde una operación) que referencian el documento sin URL resoluble en el
  // instante. Exigir `url`/`storagePath` habría endurecido el criterio anterior
  // y hecho que un gasto documentado pasara a contarse como «sin justificante»
  // —el mismo error que AG-05 viene a corregir, en sentido contrario—.
  const custodiado = g.documento || (Array.isArray(g.documentos) ? g.documentos[0] : undefined);
  if (custodiado) {
    return {
      id: custodiado.id || `doc_${g.id}`,
      nombre: custodiado.nombre || 'Documento',
      url: custodiado.url || undefined,
      storagePath: custodiado.storagePath || undefined,
      origen: 'CUSTODIA',
      noCustodiado: false,
    };
  }

  // 2. Respaldo manual: `justificanteUrl` / `justificantePath`.
  const url = g.justificanteUrl || undefined;
  const path = g.justificantePath || undefined;
  if (url || path) {
    const nombre = url || path || 'Justificante';
    return {
      id: path || url || `just_${g.id}`,
      nombre: nombre.split('/').pop() || nombre,
      url,
      storagePath: path,
      origen: 'JUSTIFICANTE_MANUAL',
      noCustodiado: true,
    };
  }

  return null;
}

/** `true` si el gasto tiene justificante por cualquiera de las dos vías. */
export function gastoTieneJustificante(g: Gasto | null | undefined): boolean {
  return justificanteDeGasto(g) !== null;
}

/**
 * Fecha canónica del gasto para ordenar y fechar la documentación.
 *
 * El bug original: `recopilarDocumentacionFiscal` usaba `gasto.fecha`, un campo
 * que NO existe en el modelo (`Gasto` tiene `fechaDevengo`, `fechaPago` y
 * `periodoMesAnio`). Resultado: `Invalid Date` y un orden arbitrario.
 * Aquí se elige la primera fecha REAL disponible, en orden de utilidad fiscal.
 */
export function fechaCanonicaGasto(g: Gasto | null | undefined): string | undefined {
  if (!g) return undefined;
  if (g.fechaDevengo) return g.fechaDevengo;
  if (g.fechaPago) return g.fechaPago;
  if (g.periodoMesAnio) return `${g.periodoMesAnio}-01`;
  return undefined;
}

export interface ResumenGastos {
  numero: number;
  /** Gastos de explotación pagados (resultado operativo). */
  explotacionPagado: number;
  /** Cuotas de financiación pagadas (salida de caja completa). */
  financiacionPagado: number;
  /** Intereses financieros pagados (gasto financiero). */
  interesesPagado: number;
  /** Capital de hipoteca amortizado (no es gasto; reduce la deuda). */
  capitalAmortizado: number;
  /** Suma pendiente de abonar (explotación + financiación). */
  pendiente: number;
  /** Total de salida de caja pagada (explotación + financiación íntegras). */
  salidaCajaPagada: number;
}

const vacio = (): ResumenGastos => ({
  numero: 0,
  explotacionPagado: 0,
  financiacionPagado: 0,
  interesesPagado: 0,
  capitalAmortizado: 0,
  pendiente: 0,
  salidaCajaPagada: 0,
});

export function resumenGastos(gastos: Gasto[]): ResumenGastos {
  return gastos
    .filter((g) => g.estado !== 'ANULADO')
    .reduce<ResumenGastos>((acc, g) => {
      acc.numero += 1;
      const importe = Number(g.importe) || 0;
      if (g.estado === 'PENDIENTE') {
        acc.pendiente += importe;
        return acc;
      }
      // PAGADO
      if (g.tipo === 'FINANCIACION') {
        acc.financiacionPagado += importe;
        // Si hay desglose informado, separamos capital e intereses.
        const intereses = Number(g.intereses) || 0;
        const capital =
          typeof g.capitalAmortizado === 'number'
            ? Number(g.capitalAmortizado) || 0
            : Math.max(importe - intereses, 0);
        acc.interesesPagado += intereses;
        acc.capitalAmortizado += capital;
      } else {
        acc.explotacionPagado += importe;
      }
      acc.salidaCajaPagada += importe;
      return acc;
    }, vacio());
}

/**
 * Agrupa los gastos por inmueble y devuelve el resumen de cada uno, ordenado
 * por importe de salida de caja descendente.
 */
export function resumenPorInmueble(
  gastos: Gasto[]
): Array<{ inmuebleId: string; resumen: ResumenGastos }> {
  const mapa = new Map<string, Gasto[]>();
  gastos.forEach((g) => {
    const lista = mapa.get(g.inmuebleId) || [];
    lista.push(g);
    mapa.set(g.inmuebleId, lista);
  });
  return Array.from(mapa.entries())
    .map(([inmuebleId, lista]) => ({ inmuebleId, resumen: resumenGastos(lista) }))
    .sort((a, b) => b.resumen.salidaCajaPagada - a.resumen.salidaCajaPagada);
}

// ============================================================
// FASE 2.2 — GASTOS RECURRENTES (plantillas)
// ============================================================

export const FRECUENCIA_LABEL: Record<FrecuenciaRecurrente, string> = {
  MENSUAL: 'Mensual',
  TRIMESTRAL: 'Trimestral',
  ANUAL: 'Anual',
};

export const FRECUENCIA_PASO_MESES: Record<FrecuenciaRecurrente, number> = {
  MENSUAL: 1,
  TRIMESTRAL: 3,
  ANUAL: 12,
};

/**
 * Backfill automático de plantillas antiguas limitado a 12 meses: evita crear
 * cientos de apuntes pendientes si el alta se hace con fecha de inicio pasada.
 */
export const MAX_MESES_BACKFILL = 12;

export function periodoActual(ref: Date = new Date()): string {
  return `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}`;
}

export function sumarMeses(periodo: string, meses: number): string {
  const [anio, mes] = periodo.split('-').map((n) => parseInt(n, 10));
  const fecha = new Date(anio, mes - 1 + meses, 1);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
}

export function nuevoRecurrenteId(inmuebleId: string): string {
  const seg = (inmuebleId || 'inm').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `rec_${seg}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
}

/** ID determinista del apunte generado por una plantilla en un período. */
export function recurrenteGastoId(recId: string, anio: number, mes: number): string {
  const seg = recId.replace(/[^a-zA-Z0-9_]/g, '_');
  return `grec_${seg}_${anio}_${String(mes).padStart(2, '0')}`;
}

export function crearGastoRecurrente(input: {
  inmuebleId: string;
  propietarioId: string;
  categoria: CategoriaGasto;
  concepto?: string;
  importe?: number;
  frecuencia?: FrecuenciaRecurrente;
  diaVencimiento?: number;
  fechaInicio?: string;
  fechaFin?: string;
  aCargoDe?: 'arrendador' | 'arrendatario';
  deducible?: boolean;
  metodoPago?: Gasto['metodoPago'];
  notas?: string;
  creadoPor?: string;
  creadoPorId?: string;
}): GastoRecurrente {
  const def = categoriaDef(input.categoria);
  const now = new Date().toISOString();
  return {
    id: nuevoRecurrenteId(input.inmuebleId),
    inmuebleId: input.inmuebleId,
    propietarioId: input.propietarioId,
    tipo: def.tipo,
    categoria: input.categoria,
    concepto: input.concepto?.trim() || def.label,
    proveedor: undefined,
    importe: typeof input.importe === 'number' ? input.importe : 0,
    frecuencia: input.frecuencia || 'MENSUAL',
    diaVencimiento: input.diaVencimiento || 1,
    fechaInicio: input.fechaInicio || periodoActual(),
    fechaFin: input.fechaFin || undefined,
    aCargoDe: input.aCargoDe || def.aCargoDePorDefecto,
    deducible: input.deducible ?? def.deduciblePorDefecto,
    metodoPago: input.metodoPago || 'domiciliacion',
    notas: input.notas?.trim() || undefined,
    activo: true,
    ultimoPeriodoGenerado: undefined,
    creadoPor: input.creadoPor,
    creadoPorId: input.creadoPorId,
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizarRecurrente(r: GastoRecurrente): GastoRecurrente {
  const def = categoriaDef(r.categoria);
  const dia = Math.min(Math.max(Number(r.diaVencimiento) || 1, 1), 28);
  const normalizado: GastoRecurrente = {
    ...r,
    tipo: def.tipo,
    concepto: r.concepto?.trim() || def.label,
    importe: Number(r.importe) || 0,
    diaVencimiento: dia,
    aCargoDe: r.aCargoDe || def.aCargoDePorDefecto,
    deducible: def.tipo === 'FINANCIACION' ? false : r.deducible ?? def.deduciblePorDefecto,
    updatedAt: new Date().toISOString(),
  };
  return normalizado;
}

/** Períodos debidos de una plantilla hasta `hasta` (inclusive), sin materializar. */
export function periodosDebidos(
  r: GastoRecurrente,
  hasta: string = periodoActual()
): string[] {
  const resultado: string[] = [];
  // Ventana inclusiva de MAX_MESES_BACKFILL meses contando el mes en curso.
  const limiteInferior = sumarMeses(hasta, -(MAX_MESES_BACKFILL - 1));
  const paso = FRECUENCIA_PASO_MESES[r.frecuencia] || 1;
  let periodo = r.fechaInicio;
  // Seguridad anti-bucle: como mucho 600 iteraciones (50 años mensuales).
  let guard = 0;
  while (periodo <= hasta && guard < 600) {
    guard += 1;
    if (periodo >= limiteInferior && (!r.fechaFin || periodo <= r.fechaFin)) {
      if (!r.ultimoPeriodoGenerado || periodo > r.ultimoPeriodoGenerado) {
        resultado.push(periodo);
      }
    }
    periodo = sumarMeses(periodo, paso);
  }
  return resultado;
}

/** Materializa el apunte PENDIENTE de una plantilla para un período concreto. */
export function materializarGastoRecurrente(
  r: GastoRecurrente,
  periodo: string
): Gasto {
  const [anio, mes] = periodo.split('-').map((n) => parseInt(n, 10));
  const dia = String(Math.min(r.diaVencimiento || 1, 28)).padStart(2, '0');
  const def = categoriaDef(r.categoria);
  const now = new Date().toISOString();
  return {
    id: recurrenteGastoId(r.id, anio, mes),
    inmuebleId: r.inmuebleId,
    propietarioId: r.propietarioId,
    tipo: def.tipo,
    categoria: r.categoria,
    concepto: `${r.concepto} · ${etiquetaMesAnio(periodo)}`,
    proveedor: r.proveedor,
    importe: Number(r.importe) || 0,
    estado: 'PENDIENTE',
    fechaDevengo: `${periodo}-${dia}`,
    fechaPago: undefined,
    periodoMesAnio: periodo,
    aCargoDe: r.aCargoDe,
    deducible: def.tipo === 'FINANCIACION' ? false : r.deducible ?? def.deduciblePorDefecto,
    metodoPago: r.metodoPago,
    notas: r.notas,
    creadoPor: r.creadoPor || 'Sistema',
    creadoPorId: r.id,
    createdAt: now,
    updatedAt: now,
  };
}

export interface ResultadoGeneracionRecurrentes {
  gastos: Gasto[];
  plantillasActualizadas: GastoRecurrente[];
}

/**
 * Genera los apuntes pendientes de todas las plantillas activas hasta el mes en
 * curso. Es idempotente: los IDs son deterministas y se ignoran los apuntes ya
 * existentes. Devuelve los gastos nuevos y las plantillas con el cursor
 * `ultimoPeriodoGenerado` avanzado.
 */
export function generarGastosRecurrentes(
  plantillas: GastoRecurrente[],
  gastosExistentes: Gasto[],
  ref: Date = new Date()
): ResultadoGeneracionRecurrentes {
  const hasta = periodoActual(ref);
  const idsExistentes = new Set(gastosExistentes.map((g) => g.id));
  const gastos: Gasto[] = [];
  const plantillasActualizadas: GastoRecurrente[] = [];

  plantillas
    .filter((r) => r.activo !== false)
    .forEach((r) => {
      const pendientes = periodosDebidos(r, hasta).filter((p) => {
        const [anio, mes] = p.split('-').map((n) => parseInt(n, 10));
        return !idsExistentes.has(recurrenteGastoId(r.id, anio, mes));
      });
      if (pendientes.length === 0) return;
      pendientes.forEach((p) => {
        const gasto = materializarGastoRecurrente(r, p);
        gastos.push(gasto);
        idsExistentes.add(gasto.id);
      });
      plantillasActualizadas.push({
        ...r,
        ultimoPeriodoGenerado: pendientes[pendientes.length - 1],
        updatedAt: new Date().toISOString(),
      });
    });

  return { gastos, plantillasActualizadas };
}

/** Etiqueta del próximo vencimiento de una plantilla (para el listado). */
export function proximoPeriodoRecurrente(r: GastoRecurrente, ref: Date = new Date()): string {
  const actual = periodoActual(ref);
  const periodos = periodosDebidos(r, actual);
  if (periodos.length > 0) return periodos[0];
  // No debe nada: el siguiente es la primera ocurrencia estrictamente futura.
  const paso = FRECUENCIA_PASO_MESES[r.frecuencia] || 1;
  let candidato = r.ultimoPeriodoGenerado
    ? sumarMeses(r.ultimoPeriodoGenerado, paso)
    : r.fechaInicio;
  let guard = 0;
  while (candidato <= actual && guard < 600) {
    candidato = sumarMeses(candidato, paso);
    guard += 1;
  }
  return candidato;
}

// =========================================================================
// PUENTE: ORDEN DE TRABAJO (FINALIZADA) → COSTE REAL → GASTO DE REPARACIÓN
// =========================================================================

/**
 * Valida si una Orden de Trabajo cumple todas las condiciones necesarias
 * para generar un apunte de gasto de reparación en la contabilidad del inmueble:
 * 1. Debe estar en estado finalizado (FINALIZADO, FINALIZADA o COMPLETADO).
 * 2. Debe tener un coste real liquidado válido (importeFinal > 0).
 * 3. Debe tener asignado un inmuebleId y propietarioId válidos (o localizables por inmueble).
 */
export function puedeGenerarGastoDesdeTrabajo(
  trabajo?: Partial<TrabajoProfesional> | null,
  inmuebles?: Inmueble[]
): { valido: boolean; motivo?: string } {
  if (!trabajo) {
    return { valido: false, motivo: 'No se ha proporcionado la orden de trabajo' };
  }
  const estado = trabajo.estado;
  const esFinalizado =
    estado === 'FINALIZADO' ||
    estado === 'FINALIZADA' ||
    (estado as string) === 'COMPLETADO';
  if (!esFinalizado) {
    return {
      valido: false,
      motivo: `La orden de trabajo no está finalizada (estado actual: ${estado || 'SIN_ESTADO'})`,
    };
  }
  if (typeof trabajo.importeFinal !== 'number' || isNaN(trabajo.importeFinal) || trabajo.importeFinal <= 0) {
    return {
      valido: false,
      motivo: 'El coste real liquidado debe ser un importe mayor que cero (0 €)',
    };
  }
  if (!trabajo.inmuebleId) {
    return { valido: false, motivo: 'La orden de trabajo no tiene un inmueble asociado' };
  }
  const propId =
    trabajo.propietarioId ||
    inmuebles?.find((i) => i.id === trabajo.inmuebleId)?.propietarioId ||
    inmuebles?.find((i) => i.id === trabajo.inmuebleId)?.propietarioPrincipalId;
  if (!propId) {
    return { valido: false, motivo: 'La orden de trabajo no tiene un propietario asociado' };
  }
  return { valido: true };
}

/**
 * Busca si ya existe un gasto contable asociado a una Orden de Trabajo dada
 * para garantizar idempotencia y evitar duplicidades.
 */
export function buscarGastoDeTrabajo(
  trabajoId?: string,
  gastos: Gasto[] = []
): Gasto | undefined {
  if (!trabajoId || !Array.isArray(gastos)) return undefined;
  return gastos.find(
    (g) =>
      g.trabajoId === trabajoId ||
      g.ordenTrabajoId === trabajoId ||
      g.origenId === trabajoId ||
      (g.origen === 'ORDEN_TRABAJO' && g.id.includes(trabajoId))
  );
}

/**
 * Genera un documento Gasto a partir de una Orden de Trabajo finalizada con coste real.
 * Comprueba idempotencia contra la lista de gastos existentes.
 */
export function generarGastoDesdeTrabajo(params: {
  trabajo: TrabajoProfesional;
  inmuebles?: Inmueble[];
  gastosExistentes?: Gasto[];
  usuarioNombre?: string;
  usuarioId?: string;
  estadoGasto?: EstadoGasto;
}): { gasto?: Gasto; yaExiste: boolean; error?: string } {
  const { trabajo, inmuebles = [], gastosExistentes = [], usuarioNombre, usuarioId, estadoGasto = 'PAGADO' } = params;

  // 1. Comprobar condiciones de elegibilidad
  const check = puedeGenerarGastoDesdeTrabajo(trabajo, inmuebles);
  if (!check.valido) {
    return { yaExiste: false, error: check.motivo };
  }

  // 2. Comprobación de idempotencia: si ya existe gasto para este trabajoId, retornar el existente
  const existente = buscarGastoDeTrabajo(trabajo.id, gastosExistentes);
  if (existente) {
    return { gasto: existente, yaExiste: true };
  }

  // 3. Determinar categoría contable (REPARACION o MANTENIMIENTO)
  const categoriaGasto: CategoriaGasto =
    trabajo.tipoTrabajo === 'MANTENIMIENTO_PREVENTIVO' || trabajo.categoria === 'MANTENIMIENTO'
      ? 'MANTENIMIENTO'
      : 'REPARACION';

  const fechaDevengo = trabajo.fechaFinalizacion
    ? trabajo.fechaFinalizacion.split('T')[0]
    : new Date().toISOString().split('T')[0];

  const now = new Date().toISOString();
  const concepto = `Reparación: ${trabajo.titulo}${trabajo.profesionalNombre ? ` - ${trabajo.profesionalNombre}` : ''}`;

  const resolvedPropId =
    trabajo.propietarioId ||
    inmuebles.find((i) => i.id === trabajo.inmuebleId)?.propietarioId ||
    inmuebles.find((i) => i.id === trabajo.inmuebleId)?.propietarioPrincipalId ||
    '';

  const nuevoGasto: Gasto = {
    id: nuevoGastoId(trabajo.inmuebleId),
    inmuebleId: trabajo.inmuebleId,
    propietarioId: resolvedPropId,
    tipo: 'EXPLOTACION',
    categoria: categoriaGasto,
    concepto,
    proveedor: trabajo.profesionalNombre || undefined,
    importe: Number(trabajo.importeFinal) || 0,
    estado: estadoGasto,
    fechaDevengo,
    fechaPago: estadoGasto === 'PAGADO' ? fechaDevengo : undefined,
    periodoMesAnio: periodoDesdeFecha(fechaDevengo),
    aCargoDe: 'arrendador',
    deducible: true,
    origen: 'ORDEN_TRABAJO',
    origenId: trabajo.id,
    trabajoId: trabajo.id,
    ordenTrabajoId: trabajo.id,
    incidenciaId: trabajo.incidenciaId || undefined,
    profesionalId: trabajo.profesionalId || undefined,
    presupuestoId: trabajo.presupuestoId || undefined,
    metodoPago: 'transferencia',
    notas: `Gasto de reparación generado desde la Orden de Trabajo "${trabajo.titulo}" (ID: ${trabajo.id})`,
    creadoPor: usuarioNombre || trabajo.actualizadoPor || trabajo.creadoPor,
    creadoPorId: usuarioId,
    createdAt: now,
    updatedAt: now,
  };

  return { gasto: nuevoGasto, yaExiste: false };
}

/**
 * Sincroniza o actualiza el importe de un Gasto existente si el coste real
 * de la OT finalizada fue modificado posteriormente.
 */
export function sincronizarGastoDesdeTrabajo(params: {
  trabajo: TrabajoProfesional;
  gastoExistente: Gasto;
  usuarioNombre?: string;
}): Gasto {
  const { trabajo, gastoExistente } = params;
  const nuevoImporte = typeof trabajo.importeFinal === 'number' && trabajo.importeFinal > 0
    ? trabajo.importeFinal
    : gastoExistente.importe;

  const fechaDevengo = trabajo.fechaFinalizacion
    ? trabajo.fechaFinalizacion.split('T')[0]
    : gastoExistente.fechaDevengo;

  return {
    ...gastoExistente,
    importe: nuevoImporte,
    proveedor: trabajo.profesionalNombre || gastoExistente.proveedor,
    concepto: `Reparación: ${trabajo.titulo}${trabajo.profesionalNombre ? ` - ${trabajo.profesionalNombre}` : ''}`,
    fechaDevengo,
    periodoMesAnio: periodoDesdeFecha(fechaDevengo) || gastoExistente.periodoMesAnio,
    trabajoId: trabajo.id,
    ordenTrabajoId: trabajo.id,
    incidenciaId: trabajo.incidenciaId || gastoExistente.incidenciaId,
    profesionalId: trabajo.profesionalId || gastoExistente.profesionalId,
    presupuestoId: trabajo.presupuestoId || gastoExistente?.presupuestoId,
    updatedAt: new Date().toISOString(),
  };
}

export function filtrarGastosPorInmueble(gastos: Gasto[], inmuebleId: string): Gasto[] {
  return gastos.filter((g) => g.inmuebleId === inmuebleId);
}

export function calcularTotalesGastos(gastos: Gasto[]): {
  totalDeducible: number;
  totalPagado: number;
  porCategoria: Record<string, number>;
} {
  let totalDeducible = 0;
  let totalPagado = 0;
  const porCategoria: Record<string, number> = {};

  for (const g of gastos) {
    const imp = Number(g.importe) || 0;
    // BLOQUE 5 (cierre de D1): la deducibilidad la decide la fuente única
    // (`deducibilidadEngine`), no un `if (g.deducible)` local. Un gasto sin el
    // campo marcado y con categoría de explotación ya no queda fuera del total
    // deducible, y uno de financiación/OTRO ya no entra por defecto.
    if (esGastoDeducible(g)) totalDeducible += imp;
    if (g.estado === 'PAGADO') totalPagado += imp;
    porCategoria[g.categoria] = (porCategoria[g.categoria] || 0) + imp;
  }

  return { totalDeducible, totalPagado, porCategoria };
}

