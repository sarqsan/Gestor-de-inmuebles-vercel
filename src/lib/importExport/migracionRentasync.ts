/**
 * Migración asistida desde export JSON de inmuebles RentaSync.
 *
 * Módulo PURO (sin React ni Firestore):
 *  - Analiza el archivo completo y detecta todas las anomalías antes de guardar nada.
 *  - No inventa fechas de compra, porcentajes ni datos ausentes.
 *  - Deja los totales anuales de gastos (`expensesIBI`, `expensesCommunity`, etc.)
 *    únicamente como resumen informativo para no duplicar el archivo de movimientos.
 */
import type {
  CategoriaGasto,
  CobroPeriodo,
  ContratoFormalizacion,
  Gasto,
  Inmueble,
  Prestamo,
  Propietario,
  TipoGasto,
  ValoracionAnualInmueble,
} from '../../types';
import { mapaCategoriaGasto } from '../importacion/normalizar';

export type SeveridadAvisoRentasync = 'aviso' | 'critico';

export interface AvisoMigracionRentasync {
  codigo: string;
  severidad: SeveridadAvisoRentasync;
  mensaje: string;
}

export interface InquilinoParsedRentasync {
  nombre: string;
  dni: string;
}

export interface ContratoPropuestoRentasync {
  idSugerido: string;
  esVigente: boolean;
  titular: InquilinoParsedRentasync;
  cotitular?: InquilinoParsedRentasync;
  rentaMensual: number;
  fechaInicio?: string;
  fechaFin?: string;
  fechasInvertidas?: boolean;
  pdfReferenciado?: string;
}

export interface PrestamoPropuestoRentasync {
  idSugerido: string;
  capitalInicial: number;
  saldoPendienteActual: number;
  fechaSaldoPendiente?: string;
  tasaInteresAnual: number;
  plazoMeses: number;
  fechaInicio: string; // YYYY-MM
  cuotaMensualOrigen?: number;
}

export interface TitularidadPropuestaRentasync {
  claveOrigen: 'user1' | 'user2';
  porcentaje: number;
}

export interface ResumenGastosOrigenRentasync {
  ibi: number;
  comunidad: number;
  seguro: number;
  reparaciones: number;
}

export interface InmuebleRentasyncPlan {
  origenId: string;
  idSugerido: string;
  yaExisteId?: string;
  direccion: string;
  ciudad: string;
  codigoPostal?: string;
  referenciaCatastral?: string;
  rentaMensual: number;
  valorAdquisicion?: number;
  gastosCompra?: number;
  porcentajeSuelo?: number;
  valoracionEstimada?: number;
  valoracionesAnuales: ValoracionAnualInmueble[];
  fechaRegistroOrigen?: string;
  ownerPrincipalKey: 'user1' | 'user2';
  titularidades: TitularidadPropuestaRentasync[];
  contratoVigente?: ContratoPropuestoRentasync;
  contratosHistoricos: ContratoPropuestoRentasync[];
  prestamo?: PrestamoPropuestoRentasync;
  resumenGastos: ResumenGastosOrigenRentasync;
  avisos: AvisoMigracionRentasync[];
}

export interface ResultadoAnalisisRentasync {
  ok: boolean;
  error?: string;
  planes: InmuebleRentasyncPlan[];
  avisosGlobales: AvisoMigracionRentasync[];
  totales: {
    inmuebles: number;
    contratosVigentes: number;
    contratosHistoricos: number;
    hipotecas: number;
    conAvisosCriticos: number;
    yaExistentes: number;
  };
}

export interface MapeoPropietariosRentasync {
  user1: string;
  user2: string;
}

export interface OpcionesConstruccionRentasync {
  guardarFechaRegistroComoCompra: boolean;
  fechaHoyISO: string;
  /** ID del propietario de la cuenta que importa (ámbito Firestore cuando no es admin). */
  propietarioCuentaId?: string;
  /** Mapa de fichas de propietarios para rellenar la instantánea fiscal real (`datosFiscales`). */
  propietariosPorId?: Record<string, Propietario>;
}

function esNumeroPositivo(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

function esNumeroFinito(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function limpiarTexto(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function slugId(raw: string): string {
  const limpio = raw.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return (limpio || 'item').slice(0, 80);
}

function normalizarDireccionComparacion(direccion: string): string {
  return direccion
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parsearFechaCortaDMY(valor: unknown): string | undefined {
  if (typeof valor !== 'string') return undefined;
  const s = valor.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (!m) return undefined;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const anio = Number(m[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return undefined;
  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function extraerCodigoPostal(direccion: string): string | undefined {
  const m = /(?:CP[:\s-]*)?\b(0[1-9]|[1-4]\d|5[0-2])\d{3}\b/i.exec(direccion);
  return m ? m[0].replace(/^CP[:\s-]*/i, '') : undefined;
}

function dividirListaComas(valor: unknown): string[] {
  if (typeof valor !== 'string') return [];
  return valor
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
}

function parsearInquilinos(nombreRaw: unknown, dniRaw: unknown): {
  lista: InquilinoParsedRentasync[];
  desajusteDni: boolean;
} {
  const nombres = dividirListaComas(nombreRaw);
  const dnis = dividirListaComas(dniRaw);
  const desajusteDni = nombres.length > 0 && dnis.length > 0 && nombres.length !== dnis.length;
  const lista = nombres.map((nombre, i) => ({
    nombre,
    dni: dnis[i] ?? '',
  }));
  return { lista, desajusteDni };
}

function extraerValoracionesAnuales(raw: Record<string, unknown>): {
  lista: ValoracionAnualInmueble[];
  ultimoGastoCompra?: number;
  ultimoValorMercado?: number;
} {
  const yf = raw.yearlyFinancials;
  if (!yf || typeof yf !== 'object' || Array.isArray(yf)) {
    return { lista: [] };
  }
  const lista: ValoracionAnualInmueble[] = [];
  for (const [anioKey, val] of Object.entries(yf as Record<string, unknown>)) {
    const anio = Number(anioKey);
    if (!Number.isInteger(anio) || !val || typeof val !== 'object' || Array.isArray(val)) continue;
    const obj = val as Record<string, unknown>;
    const item: ValoracionAnualInmueble = { anio, origen: 'rentasync' };
    if (esNumeroFinito(obj.currentValue) && obj.currentValue > 0) item.valorMercado = obj.currentValue;
    if (esNumeroFinito(obj.purchasePrice) && obj.purchasePrice > 0) item.precioCompra = obj.purchasePrice;
    if (esNumeroFinito(obj.purchaseExpenses) && obj.purchaseExpenses > 0) item.gastosCompra = obj.purchaseExpenses;
    if (esNumeroFinito(obj.mortgageDebt) && obj.mortgageDebt >= 0) item.deudaHipoteca = obj.mortgageDebt;
    if (esNumeroFinito(obj.monthlyMortgagePayment) && obj.monthlyMortgagePayment >= 0) {
      item.cuotaHipotecaMensual = obj.monthlyMortgagePayment;
    }
    lista.push(item);
  }
  lista.sort((a, b) => a.anio - b.anio);
  const masReciente = lista[lista.length - 1];
  return {
    lista,
    ultimoGastoCompra: [...lista].reverse().find((x) => esNumeroPositivo(x.gastosCompra))?.gastosCompra,
    ultimoValorMercado: masReciente?.valorMercado,
  };
}

/**
 * Analiza un JSON exportado de inmuebles desde RentaSync y devuelve un plan
 * completo con vista previa y anomalías detectadas. 0 escrituras.
 */
export function analizarJsonInmueblesRentasync(
  textoJson: string,
  inmueblesExistentes: readonly Pick<Inmueble, 'id' | 'direccion' | 'referenciaCatastral'>[] = []
): ResultadoAnalisisRentasync {
  let raiz: unknown;
  try {
    raiz = JSON.parse(textoJson);
  } catch {
    return {
      ok: false,
      error: 'El archivo no es un JSON válido.',
      planes: [],
      avisosGlobales: [],
      totales: { inmuebles: 0, contratosVigentes: 0, contratosHistoricos: 0, hipotecas: 0, conAvisosCriticos: 0, yaExistentes: 0 },
    };
  }

  if (!Array.isArray(raiz) || raiz.length === 0) {
    return {
      ok: false,
      error: 'El archivo debe contener una lista de inmuebles en formato JSON.',
      planes: [],
      avisosGlobales: [],
      totales: { inmuebles: 0, contratosVigentes: 0, contratosHistoricos: 0, hipotecas: 0, conAvisosCriticos: 0, yaExistentes: 0 },
    };
  }

  // Comprobación temprana para evitar confundir el archivo de movimientos con el de inmuebles.
  const pareceMovimientos = raiz.every(
    (item) => item && typeof item === 'object' && ('type' in item) && ('amount' in item) && !('address' in item)
  );
  if (pareceMovimientos) {
    return {
      ok: false,
      error: 'Este archivo parece ser de movimientos (gastos e ingresos), no de inmuebles. Usa el importador general de abajo (JSON/CSV/Excel) para esos apuntes.',
      planes: [],
      avisosGlobales: [],
      totales: { inmuebles: 0, contratosVigentes: 0, contratosHistoricos: 0, hipotecas: 0, conAvisosCriticos: 0, yaExistentes: 0 },
    };
  }

  const porCatastro = new Map<string, number>();
  const porFechaReg = new Map<string, number>();
  const existentesPorId = new Map(inmueblesExistentes.map((i) => [i.id, i.id]));
  const existentesPorDir = new Map(
    inmueblesExistentes.map((i) => [normalizarDireccionComparacion(i.direccion), i.id])
  );

  for (const item of raiz) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const cat = limpiarTexto(r.cadastralReference).toUpperCase();
    if (cat) porCatastro.set(cat, (porCatastro.get(cat) ?? 0) + 1);
    const fReg = parsearFechaCortaDMY(r.registrationDate);
    if (fReg) porFechaReg.set(fReg, (porFechaReg.get(fReg) ?? 0) + 1);
  }

  const fechaRegComun =
    raiz.length >= 2
      ? Array.from(porFechaReg.entries()).find(([, count]) => count === raiz.length)?.[0]
      : undefined;

  const avisosGlobales: AvisoMigracionRentasync[] = [];
  if (fechaRegComun) {
    avisosGlobales.push({
      codigo: 'FECHA_REGISTRO_REPETIDA',
      severidad: 'aviso',
      mensaje: `Todos los inmuebles traen la misma fecha de registro (${fechaRegComun}). Parece la fecha de alta en la otra app y no la compra real, así que por defecto no se guarda como fecha de adquisición.`,
    });
  }

  const planes: InmuebleRentasyncPlan[] = [];

  raiz.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) return;
    const r = rawItem as Record<string, unknown>;
    const direccion = limpiarTexto(r.address);
    if (!direccion) return;

    const avisos: AvisoMigracionRentasync[] = [];
    const origenId = limpiarTexto(r.id) || `idx_${idx}`;
    const idSugerido = `inm_rs_${slugId(origenId)}`;
    const yaExisteId = existentesPorId.get(idSugerido) ?? existentesPorDir.get(normalizarDireccionComparacion(direccion));

    if (yaExisteId) {
      avisos.push({
        codigo: 'YA_EXISTE',
        severidad: 'aviso',
        mensaje: `Ya existe una vivienda coincidente (${yaExisteId}): al importar se actualizarán sus datos sin duplicarla.`,
      });
    }

    const refCatRaw = limpiarTexto(r.cadastralReference).toUpperCase();
    const referenciaCatastral = refCatRaw || undefined;
    if (!referenciaCatastral) {
      avisos.push({
        codigo: 'SIN_CATASTRO',
        severidad: 'aviso',
        mensaje: 'No tiene referencia catastral en el archivo.',
      });
    } else if ((porCatastro.get(referenciaCatastral) ?? 0) > 1) {
      avisos.push({
        codigo: 'CATASTRO_DUPLICADO',
        severidad: 'critico',
        mensaje: `Referencia catastral compartida con otro inmueble del lote (${referenciaCatastral}). Se distinguen por su ID de origen y dirección para no pisarse.`,
      });
    }

    const rentaMensual = esNumeroFinito(r.monthlyRent) ? Math.max(0, r.monthlyRent) : 0;
    const valorAdquisicion = esNumeroPositivo(r.purchasePrice) ? r.purchasePrice : undefined;
    if (r.purchasePrice === 0 || valorAdquisicion === undefined) {
      avisos.push({
        codigo: 'COMPRA_CERO',
        severidad: 'aviso',
        mensaje: 'Precio de compra ausente o 0 €. Conviene completarlo después en la ficha.',
      });
    }

    const { lista: valoracionesAnuales, ultimoGastoCompra, ultimoValorMercado } = extraerValoracionesAnuales(r);
    let valoracionEstimada: number | undefined;
    if (esNumeroPositivo(r.currentValue)) {
      valoracionEstimada = r.currentValue;
    } else if (esNumeroPositivo(ultimoValorMercado)) {
      valoracionEstimada = ultimoValorMercado;
      avisos.push({
        codigo: 'VALORACION_ANIDADA',
        severidad: 'aviso',
        mensaje: `Valoración actual (${ultimoValorMercado.toLocaleString('es-ES')} €) recuperada del histórico anual (no venía en el nivel principal).`,
      });
    }

    const porcentajeSuelo =
      esNumeroFinito(r.landValuePercent) && r.landValuePercent > 0 && r.landValuePercent <= 100
        ? r.landValuePercent
        : undefined;

    const fechaRegistroOrigen = parsearFechaCortaDMY(r.registrationDate);

    // Titularidad user1 / user2
    const ownerPrincipalKey: 'user1' | 'user2' = r.owner === 'user2' ? 'user2' : 'user1';
    const pct1 = esNumeroFinito(r.ownershipPercentageUser1) ? Math.max(0, r.ownershipPercentageUser1) : 0;
    const pct2 = esNumeroFinito(r.ownershipPercentageUser2) ? Math.max(0, r.ownershipPercentageUser2) : 0;
    const titularidades: TitularidadPropuestaRentasync[] = [];
    if (pct1 > 0) titularidades.push({ claveOrigen: 'user1', porcentaje: pct1 });
    if (pct2 > 0) titularidades.push({ claveOrigen: 'user2', porcentaje: pct2 });
    if (titularidades.length === 0) {
      titularidades.push({ claveOrigen: ownerPrincipalKey, porcentaje: 100 });
    }

    // Contrato vigente + co-inquilinos
    const contractObj = r.contract && typeof r.contract === 'object' && !Array.isArray(r.contract)
      ? (r.contract as Record<string, unknown>)
      : undefined;
    const { lista: inquilinos, desajusteDni } = parsearInquilinos(r.tenantName, r.tenantDni);
    if (desajusteDni) {
      avisos.push({
        codigo: 'DESAJUSTE_DNI',
        severidad: 'aviso',
        mensaje: 'El número de inquilinos y de DNIs no coincide; revisa la ficha del contrato.',
      });
    }
    if (inquilinos.length > 0 && !inquilinos[0].dni) {
      avisos.push({
        codigo: 'SIN_DNI',
        severidad: 'aviso',
        mensaje: 'El inquilino actual no tiene DNI/NIE registrado en el archivo.',
      });
    }

    let contratoVigente: ContratoPropuestoRentasync | undefined;
    if (inquilinos.length > 0) {
      const rentaContrato =
        contractObj && esNumeroPositivo(contractObj.monthlyRent)
          ? contractObj.monthlyRent
          : rentaMensual;
      const startDate = contractObj ? parsearFechaCortaDMY(contractObj.startDate) : undefined;
      const endDate = contractObj ? parsearFechaCortaDMY(contractObj.endDate) : undefined;
      if (!contractObj && rentaMensual > 0) {
        avisos.push({
          codigo: 'SIN_BLOQUE_CONTRATO',
          severidad: 'aviso',
          mensaje: 'Tiene inquilino y renta mensual, pero no incluye fechas de contrato.',
        });
      }
      contratoVigente = {
        idSugerido: `ctr_rs_${slugId(origenId)}_vigente`,
        esVigente: true,
        titular: inquilinos[0],
        cotitular: inquilinos[1],
        rentaMensual: rentaContrato,
        fechaInicio: startDate,
        fechaFin: endDate,
      };
    }

    // Histórico de inquilinos
    const contratosHistoricos: ContratoPropuestoRentasync[] = [];
    if (Array.isArray(r.tenantHistory)) {
      r.tenantHistory.forEach((hRaw, hIdx) => {
        if (!hRaw || typeof hRaw !== 'object') return;
        const h = hRaw as Record<string, unknown>;
        const { lista: hInq } = parsearInquilinos(h.tenantName, h.tenantDni);
        if (hInq.length === 0) return;
        // Evitar duplicar el inquilino actual como histórico cerrado si no tiene fecha de fin
        const esMismoActualSinFin =
          !h.endDate &&
          contratoVigente &&
          hInq[0].nombre.toLowerCase() === contratoVigente.titular.nombre.toLowerCase();
        if (esMismoActualSinFin) return;

        let startDate = parsearFechaCortaDMY(h.startDate);
        let endDate = parsearFechaCortaDMY(h.endDate);
        let fechasInvertidas = Boolean(startDate && endDate && startDate > endDate);
        const intentarIntercambiarMD = (iso: string): string | undefined => {
          const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
          if (!m) return undefined;
          const a = Number(m[2]);
          const b = Number(m[3]);
          if (b >= 1 && b <= 12 && a >= 1 && a <= 31 && a !== b) {
            return `${m[1]}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`;
          }
          return undefined;
        };
        if (fechasInvertidas && startDate && endDate) {
          const startSwap = intentarIntercambiarMD(startDate);
          if (startSwap && startSwap <= endDate) {
            avisos.push({
              codigo: 'HISTORIAL_FECHA_CORREGIDA_MDY',
              severidad: 'aviso',
              mensaje: `Histórico de ${hInq[0].nombre}: fecha de inicio corregida de ${startDate} a ${startSwap} (formato día/mes intercambiado en origen). Fin: ${endDate}.`,
            });
            startDate = startSwap;
            fechasInvertidas = false;
          } else {
            const endSwap = intentarIntercambiarMD(endDate);
            if (endSwap && startDate <= endSwap) {
              avisos.push({
                codigo: 'HISTORIAL_FECHA_CORREGIDA_MDY',
                severidad: 'aviso',
                mensaje: `Histórico de ${hInq[0].nombre}: fecha de fin corregida de ${endDate} a ${endSwap} (formato día/mes intercambiado en origen). Inicio: ${startDate}.`,
              });
              endDate = endSwap;
              fechasInvertidas = false;
            } else {
              avisos.push({
                codigo: 'HISTORIAL_FECHAS_INVERTIDAS',
                severidad: 'critico',
                mensaje: `Histórico de inquilino con fechas invertidas (inicio ${startDate} > fin ${endDate}). Por defecto revisa las fechas tras importar.`,
              });
            }
          }
        }
        const pdfReferenciado = limpiarTexto(h.pdfName) || undefined;
        if (pdfReferenciado) {
          avisos.push({
            codigo: 'PDF_NO_INCLUIDO',
            severidad: 'aviso',
            mensaje: `El histórico menciona un PDF («${pdfReferenciado}»), pero el JSON no contiene el archivo; deberás subirlo aparte.`,
          });
        }
        contratosHistoricos.push({
          idSugerido: `ctr_rs_${slugId(origenId)}_hist_${hIdx}`,
          esVigente: false,
          titular: hInq[0],
          cotitular: hInq[1],
          rentaMensual: esNumeroPositivo(h.monthlyRent) ? h.monthlyRent : 0,
          fechaInicio: startDate,
          fechaFin: endDate,
          fechasInvertidas,
          pdfReferenciado,
        });
      });
    }

    // Hipoteca / Préstamo
    let prestamo: PrestamoPropuestoRentasync | undefined;
    const deuda = esNumeroFinito(r.mortgageDebt) ? Math.max(0, r.mortgageDebt) : 0;
    const cuota = esNumeroFinito(r.monthlyMortgagePayment) ? Math.max(0, r.monthlyMortgagePayment) : 0;
    if (deuda > 0 || cuota > 0) {
      const fInicioRaw = parsearFechaCortaDMY(r.mortgageStartDate);
      const plazoAnios = esNumeroPositivo(r.mortgageTermYears) ? r.mortgageTermYears : 25;
      prestamo = {
        idSugerido: `prest_rs_${slugId(origenId)}`,
        capitalInicial: deuda,
        saldoPendienteActual: deuda,
        fechaSaldoPendiente: fInicioRaw,
        tasaInteresAnual: esNumeroFinito(r.mortgageInterestRate) ? Math.max(0, r.mortgageInterestRate) : 0,
        plazoMeses: Math.round(plazoAnios * 12),
        fechaInicio: fInicioRaw ? fInicioRaw.slice(0, 7) : '2026-01',
        cuotaMensualOrigen: cuota > 0 ? cuota : undefined,
      };
    }

    // Resumen anual informativo de gastos (no se crea como Gasto para no duplicar movimientos)
    const resumenGastos: ResumenGastosOrigenRentasync = {
      ibi: esNumeroFinito(r.expensesIBI) ? Math.max(0, r.expensesIBI) : 0,
      comunidad: esNumeroFinito(r.expensesCommunity) ? Math.max(0, r.expensesCommunity) : 0,
      seguro: esNumeroFinito(r.expensesInsurance) ? Math.max(0, r.expensesInsurance) : 0,
      reparaciones: esNumeroFinito(r.expensesRepairs) ? Math.max(0, r.expensesRepairs) : 0,
    };

    planes.push({
      origenId,
      idSugerido,
      yaExisteId,
      direccion,
      ciudad: '',
      codigoPostal: extraerCodigoPostal(direccion),
      referenciaCatastral,
      rentaMensual,
      valorAdquisicion,
      gastosCompra: ultimoGastoCompra,
      porcentajeSuelo,
      valoracionEstimada,
      valoracionesAnuales,
      fechaRegistroOrigen,
      ownerPrincipalKey,
      titularidades,
      contratoVigente,
      contratosHistoricos,
      prestamo,
      resumenGastos,
      avisos,
    });
  });

  if (planes.length === 0) {
    return {
      ok: false,
      error: 'No se encontraron inmuebles reconocibles en este JSON.',
      planes: [],
      avisosGlobales: [],
      totales: { inmuebles: 0, contratosVigentes: 0, contratosHistoricos: 0, hipotecas: 0, conAvisosCriticos: 0, yaExistentes: 0 },
    };
  }

  return {
    ok: true,
    planes,
    avisosGlobales,
    totales: {
      inmuebles: planes.length,
      contratosVigentes: planes.filter((p) => Boolean(p.contratoVigente)).length,
      contratosHistoricos: planes.reduce((acc, p) => acc + p.contratosHistoricos.length, 0),
      hipotecas: planes.filter((p) => Boolean(p.prestamo)).length,
      conAvisosCriticos: planes.filter((p) => p.avisos.some((a) => a.severidad === 'critico')).length,
      yaExistentes: planes.filter((p) => Boolean(p.yaExisteId)).length,
    },
  };
}

/** Construye el objeto `Inmueble` listo para guardar en Firestore. */
export function construirInmuebleDesdePlanRentasync(
  plan: InmuebleRentasyncPlan,
  mapeo: MapeoPropietariosRentasync,
  opciones: OpcionesConstruccionRentasync
): Inmueble {
  const propietarioTitularRealId = mapeo[plan.ownerPrincipalKey] || mapeo.user1 || mapeo.user2;
  const propietarioScopeId = opciones.propietarioCuentaId || propietarioTitularRealId;
  const titularidadesResueltas = plan.titularidades
    .map((t) => ({ id: mapeo[t.claveOrigen], pct: t.porcentaje, clave: t.claveOrigen }))
    .filter((t) => Boolean(t.id));
  const titularesIds = Array.from(new Set(titularidadesResueltas.map((t) => t.id)));
  const id = plan.yaExisteId ?? plan.idSugerido;
  const ahora = new Date().toISOString();

  // Instantánea fiscal real (no confundir con `propietarioId` de ámbito de cuenta):
  const propPrincipalReal = opciones.propietariosPorId?.[propietarioTitularRealId];
  const secundarioResuelto = titularidadesResueltas.find((t) => t.id !== propietarioTitularRealId);
  const propSecundarioReal = secundarioResuelto
    ? opciones.propietariosPorId?.[secundarioResuelto.id]
    : undefined;

  const nombreInquilinoActual = plan.contratoVigente
    ? plan.contratoVigente.cotitular?.nombre
      ? `${plan.contratoVigente.titular.nombre} y ${plan.contratoVigente.cotitular.nombre}`
      : plan.contratoVigente.titular.nombre
    : undefined;

  const datosFiscales = propietarioTitularRealId
    ? {
        referenciaCatastral: plan.referenciaCatastral,
        codigoPostal: plan.codigoPostal,
        propietarioPrincipal: {
          propietarioId: propietarioTitularRealId,
          nombre: propPrincipalReal?.nombre || (plan.ownerPrincipalKey === 'user1' ? 'Santiago' : 'Yolanda'),
          nifDni: propPrincipalReal?.nifCif || '',
          direccion: propPrincipalReal?.direccion || '',
          telefono: propPrincipalReal?.telefono || undefined,
          email: propPrincipalReal?.email || undefined,
          esPersonaJuridica: propPrincipalReal?.tipoPropietario === 'persona_juridica',
        },
        tieneSegundoPropietario: Boolean(secundarioResuelto),
        ...(secundarioResuelto
          ? {
              segundoPropietario: {
                propietarioId: secundarioResuelto.id,
                nombre:
                  propSecundarioReal?.nombre ||
                  (secundarioResuelto.clave === 'user1' ? 'Santiago' : 'Yolanda'),
                nifDni: propSecundarioReal?.nifCif || '',
                direccion: propSecundarioReal?.direccion || '',
                telefono: propSecundarioReal?.telefono || undefined,
                email: propSecundarioReal?.email || undefined,
                esPersonaJuridica: propSecundarioReal?.tipoPropietario === 'persona_juridica',
              },
            }
          : {}),
      }
    : undefined;

  return {
    id,
    direccion: plan.direccion,
    ciudad: plan.ciudad,
    codigoPostal: plan.codigoPostal,
    precio: plan.rentaMensual,
    rentaMensual: plan.rentaMensual,
    estado: plan.contratoVigente ? 'alquilado' : 'disponible',
    habitaciones: 0,
    banos: 0,
    superficie: 0,
    candidatosCount: 0,
    fianzaMeses: 1,
    referenciaCatastral: plan.referenciaCatastral,
    // Ámbito de cuenta en Firestore (`propietarioId` / `propietarioPrincipalId`)
    // para que las reglas permitan guardar y actualizar viviendas gestionadas por
    // la cuenta activa (incluidas 100% Santiago o 50/50); la titularidad fiscal
    // real se conserva íntegra en `datosFiscales`, `titularesIds` y `titularidades`.
    propietarioId: propietarioScopeId,
    propietarioPrincipalId: propietarioScopeId,
    ...(secundarioResuelto ? { propietarioSecundarioId: secundarioResuelto.id } : {}),
    titularesIds: titularesIds.length > 0 ? titularesIds : [propietarioTitularRealId],
    ...(datosFiscales ? { datosFiscales } : {}),
    inquilinoActualNombre: nombreInquilinoActual,
    contratoActivoId: plan.contratoVigente?.idSugerido,
    valorAdquisicion: plan.valorAdquisicion,
    gastosCompra: plan.gastosCompra,
    porcentajeSuelo: plan.porcentajeSuelo,
    valoracionEstimada: plan.valoracionEstimada,
    valoracionesAnuales: plan.valoracionesAnuales.length > 0 ? plan.valoracionesAnuales : undefined,
    fechaAdquisicion: opciones.guardarFechaRegistroComoCompra ? plan.fechaRegistroOrigen : undefined,
    estadoPatrimonial: 'ACTIVO',
    estadoExplotacion: plan.contratoVigente || plan.rentaMensual > 0 ? 'EN_EXPLOTACION' : 'SIN_EXPLOTACION',
    createdAt: ahora,
    updatedAt: ahora,
  };
}

/**
 * Genera el histórico mensual de cuotas para un contrato importado desde RentaSync.
 * Toda cuota anterior o ya vencida (`fechaVencimiento <= fechaHoyISO`, o dentro de
 * un contrato histórico finalizado) queda marcada por defecto como `'PAGADO'` (abonada);
 * el propietario puede cambiar manualmente cualquier mensualidad a `'INCIDENCIA'` después.
 */
function generarCuotasImportadasAbonadasPorDefecto(params: {
  contratoId: string;
  inmueble: Inmueble;
  propietario: Propietario | undefined;
  contrato: ContratoPropuestoRentasync;
  fechaInicio: string;
  fechaHoyISO: string;
  ahora: string;
}): CobroPeriodo[] {
  const { contratoId, inmueble, propietario, contrato, fechaInicio, fechaHoyISO, ahora } = params;
  const parsedIni = new Date(`${fechaInicio.slice(0, 10)}T00:00:00`);
  if (isNaN(parsedIni.getTime())) return [];

  const limiteFinISO =
    !contrato.esVigente && contrato.fechaFin && contrato.fechaFin <= fechaHoyISO
      ? contrato.fechaFin.slice(0, 10)
      : fechaHoyISO.slice(0, 10);
  const parsedFin = new Date(`${limiteFinISO}T00:00:00`);
  if (isNaN(parsedFin.getTime()) || parsedIni > parsedFin) return [];

  const startYear = parsedIni.getFullYear();
  const startMonth = parsedIni.getMonth() + 1;
  const endYear = parsedFin.getFullYear();
  const endMonth = parsedFin.getMonth() + 1;

  const cuotas: CobroPeriodo[] = [];
  let y = startYear;
  let m = startMonth;
  let guard = 0;

  while ((y < endYear || (y === endYear && m <= endMonth)) && guard < 240) {
    guard += 1;
    const mesStr = String(m).padStart(2, '0');
    const periodo = `${y}-${mesStr}`;
    const fechaVencimiento = `${periodo}-05`;
    const esAbonadaPorDefecto = !contrato.esVigente || fechaVencimiento <= fechaHoyISO;
    const estado = esAbonadaPorDefecto ? 'PAGADO' : 'PENDIENTE';
    const nombreMes = `${NOMBRES_MESES_ES[m - 1] || 'Mes'} ${y}`;

    cuotas.push({
      id: `cobro_${contratoId}_${y}_${mesStr}`,
      inmuebleId: inmueble.id,
      contratoId,
      inquilinoId: `imp_rs_${slugId(inmueble.id)}`,
      propietarioId: inmueble.propietarioId || '',
      inmuebleDireccion: inmueble.direccion,
      inmuebleCiudad: inmueble.ciudad || '',
      inquilinoNombre: contrato.titular.nombre,
      inquilinoDni: contrato.titular.dni,
      propietarioNombre: propietario?.nombre || '',
      mes: m,
      anio: y,
      periodoMesAnio: periodo,
      nombreMes,
      importePrevisto: contrato.rentaMensual,
      importeRecibido: esAbonadaPorDefecto ? contrato.rentaMensual : 0,
      fechaVencimiento,
      fechaPago: esAbonadaPorDefecto ? fechaVencimiento : undefined,
      metodoPago: esAbonadaPorDefecto ? 'transferencia' : undefined,
      estado,
      observaciones: esAbonadaPorDefecto
        ? 'Cuota anterior importada como abonada por defecto (editable en caso de incidencia).'
        : undefined,
      fechaRegistro: ahora,
      ultimaModificacion: ahora,
      historialCambios: [
        {
          id: `hc_imp_def_${contratoId}_${periodo}`,
          fecha: ahora,
          usuarioNombre: 'Migración RentaSync',
          accion: esAbonadaPorDefecto
            ? 'Cuota anterior importada como abonada'
            : 'Periodo generado tras importación',
          estadoNuevo: estado,
          importeNuevo: esAbonadaPorDefecto ? contrato.rentaMensual : 0,
          detalles: esAbonadaPorDefecto
            ? `Cuota de ${nombreMes} marcada como abonada por defecto (${contrato.rentaMensual.toLocaleString('es-ES')} €).`
            : `Periodo futuro ${nombreMes} pendiente de vencimiento.`,
        },
      ],
    });

    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }

  return cuotas;
}

/**
 * Normaliza un contrato existente tras importar ingresos/gastos para que todas sus
 * cuotas anteriores (`fechaVencimiento <= fechaHoyISO`, o de contratos históricos)
 * que estuvieran pendientes o marcadas automáticamente como retrasadas sin incidencia
 * manual consten como `'PAGADO'` (abonadas). Respeta `'INCIDENCIA'`, `'ANULADO'`,
 * `'VERIFICADO'`, `'RECIBIDO'` y `'PAGADO'`.
 */
export function normalizarCuotasHistoricasAbonadas(
  contrato: ContratoFormalizacion,
  fechaHoyISO: string
): { contrato: ContratoFormalizacion; actualizados: number } {
  const cobros = Array.isArray(contrato.registroCobros) ? contrato.registroCobros : [];
  if (cobros.length === 0) return { contrato, actualizados: 0 };

  const ahora = new Date().toISOString();
  let actualizados = 0;

  const nuevos = cobros.map((c) => {
    const yaVencio = Boolean(c.fechaVencimiento && c.fechaVencimiento <= fechaHoyISO);
    const esAutomaticoNoPagado =
      (c.estado === 'RETRASADO' || c.estado === 'PENDIENTE') &&
      (c.importeRecibido || 0) === 0 &&
      !c.motivoIncidencia;

    if ((yaVencio || contrato.esVigente === false) && esAutomaticoNoPagado) {
      actualizados += 1;
      return {
        ...c,
        estado: 'PAGADO' as const,
        importeRecibido: c.importePrevisto || contrato.rentaMensual || 0,
        fechaPago: c.fechaPago || c.fechaVencimiento,
        metodoPago: c.metodoPago || ('transferencia' as const),
        observaciones:
          c.observaciones ||
          'Cuota anterior normalizada como abonada tras importación (editable si hubo incidencia).',
        ultimaModificacion: ahora,
        historialCambios: [
          {
            id: `hc_norm_${Date.now()}_${c.periodoMesAnio}`,
            fecha: ahora,
            usuarioNombre: 'Migración RentaSync',
            accion: 'Cuota anterior marcada como abonada',
            estadoAnterior: c.estado,
            estadoNuevo: 'PAGADO' as const,
            importeAnterior: c.importeRecibido || 0,
            importeNuevo: c.importePrevisto || contrato.rentaMensual || 0,
            detalles: `Cuota de ${c.nombreMes} regularizada como abonada por defecto.`,
          },
          ...(c.historialCambios || []),
        ],
      };
    }
    return c;
  });

  if (actualizados === 0) return { contrato, actualizados: 0 };
  return {
    contrato: {
      ...contrato,
      registroCobros: nuevos,
      fechaActualizacion: ahora,
    },
    actualizados,
  };
}

/** Construye un `ContratoFormalizacion` (vigente o histórico) listo para guardar en Firestore. */
export function construirContratoDesdePlanRentasync(
  plan: InmuebleRentasyncPlan,
  contrato: ContratoPropuestoRentasync,
  inmueble: Inmueble,
  propietario: Propietario | undefined,
  fechaHoyISO: string
): ContratoFormalizacion {
  const ahora = new Date().toISOString();
  const fechaInicio = contrato.fechaInicio || fechaHoyISO;
  const registroCobros = generarCuotasImportadasAbonadasPorDefecto({
    contratoId: contrato.idSugerido,
    inmueble,
    propietario,
    contrato,
    fechaInicio,
    fechaHoyISO,
    ahora,
  });

  return {
    id: contrato.idSugerido,
    candidatoId: `imp_rs_${slugId(plan.origenId)}`,
    inmuebleId: inmueble.id,
    propietarioId: inmueble.propietarioId,
    inmuebleNombre: inmueble.direccion,
    inmuebleDireccion: inmueble.direccion,
    inmuebleCiudad: inmueble.ciudad || '',
    inmuebleCodigoPostal: inmueble.codigoPostal,
    inmuebleReferenciaCatastral: inmueble.referenciaCatastral,
    propietarioNombre: propietario?.nombre || '',
    propietarioDni: propietario?.nifCif || '',
    propietarioDireccion: propietario?.direccion || '',
    propietarioTelefono: propietario?.telefono || '',
    propietarioEmail: propietario?.email || '',
    propietarioIban: '',
    candidatoNombre: contrato.titular.nombre,
    candidatoDni: contrato.titular.dni,
    candidatoTelefono: '',
    candidatoEmail: '',
    tieneCotitular: Boolean(contrato.cotitular),
    cotitularNombre: contrato.cotitular?.nombre,
    cotitularDni: contrato.cotitular?.dni,
    rentaMensual: contrato.rentaMensual,
    fianzaLegalMeses: 1,
    fianzaLegalImporte: contrato.rentaMensual,
    garantiaAdicionalMeses: 0,
    garantiaAdicionalImporte: 0,
    fechaInicioContrato: fechaInicio,
    fechaFinContrato: contrato.fechaFin,
    esVigente: contrato.esVigente,
    modalidadAlquiler: 'completo',
    registroCobros,
    duracionAnios: 1,
    diaLimitePagoMes: 5,
    permitirMascotas: false,
    permitirSubarriendo: false,
    incluyeMueblesInventario: false,
    gastosComunidadCargo: 'arrendador',
    ibiCargo: 'arrendador',
    suministrosCargo: 'arrendatario',
    clausulaDesistimientoAnticipado: true,
    clausulasPersonalizadas: [],
    estado: contrato.esVigente ? 'FORMALIZADO_ACTIVO' : 'FINALIZADO',
    evaluacionAsegurabilidad: {
      dictamen: 'APTO_RECOMENDADO',
      scoreSolvencia: 0,
      ratioEsfuerzo: 0,
      ingresosNetosMensuales: 0,
      rentaMensual: contrato.rentaMensual,
      ingresosSobrantes: 0,
      antiguedadSuficiente: true,
      documentosValidadosCount: 0,
      documentosObligatoriosCompletos: false,
      puntosPositivos: [],
      factoresRiesgo: [],
      recomendaciones: [],
      primaEstimadaAnual: 0,
      primaEstimadaMensual: 0,
      coberturasSugeridas: {
        mesesImpago: 0,
        defensaJuridicaImporte: 0,
        actosVandalicosImporte: 0,
      },
    },
    actaEntregaLlaves: {
      fechaEntrega: fechaInicio,
      juegosLlavesVivienda: 0,
      juegosLlavesPortal: 0,
      juegosLlavesBuzon: 0,
      juegosLlavesGarajeTrastero: 0,
    },
    firmaArrendador: {
      firmado: true,
      fecha: fechaInicio,
      firmanteNombre: propietario?.nombre,
    },
    firmaArrendatario: {
      firmado: true,
      fecha: fechaInicio,
      firmanteNombre: contrato.titular.nombre,
    },
    fechaCreacion: ahora,
    fechaActualizacion: ahora,
    historial: [
      {
        id: `hist_imp_${Date.now()}`,
        fecha: ahora,
        autor: 'sistema',
        accion: contrato.esVigente ? 'Contrato vigente importado' : 'Contrato histórico importado',
        detalle: contrato.pdfReferenciado
          ? `PDF original referenciado (no incluido): ${contrato.pdfReferenciado}`
          : 'Importado desde JSON de inmuebles RentaSync',
      },
    ],
    notasPrivadas: contrato.pdfReferenciado
      ? `PDF original en la otra app (subir manualmente): ${contrato.pdfReferenciado}`
      : undefined,
  };
}

/** Construye el `Prestamo` hipotecario listo para guardar en Firestore. */
export function construirPrestamoDesdePlanRentasync(
  plan: InmuebleRentasyncPlan,
  inmueble: Inmueble
): Prestamo | null {
  if (!plan.prestamo || !inmueble.propietarioId) return null;
  const ahora = new Date().toISOString();
  return {
    id: plan.prestamo.idSugerido,
    inmuebleId: inmueble.id,
    propietarioId: inmueble.propietarioId,
    tipo: 'HIPOTECARIO',
    descripcion: `Hipoteca importada (${plan.direccion})`,
    capitalInicial: plan.prestamo.capitalInicial,
    saldoPendienteActual: plan.prestamo.saldoPendienteActual,
    fechaSaldoPendiente: plan.prestamo.fechaSaldoPendiente,
    tasaInteresAnual: plan.prestamo.tasaInteresAnual,
    plazoMeses: plan.prestamo.plazoMeses,
    fechaInicio: plan.prestamo.fechaInicio,
    diaVencimiento: 1,
    activo: true,
    notas: plan.prestamo.cuotaMensualOrigen
      ? `Cuota mensual registrada en la otra app: ${plan.prestamo.cuotaMensualOrigen.toLocaleString('es-ES')} €`
      : undefined,
    createdAt: ahora,
    updatedAt: ahora,
  };
}

// =========================================================================
// PASO 2: MOVIMIENTOS DE GASTOS E INGRESOS (RENTASYNC JSON)
// =========================================================================

export interface MovimientoRentasyncPlan {
  origenId: string;
  idSugerido: string;
  tipo: 'gasto' | 'ingreso';
  fecha: string; // YYYY-MM-DD
  esFechaFutura: boolean;
  anio: number;
  mes: number;
  importe: number;
  concepto: string;
  propertyIdOrigen: string;
  inmuebleIdDestino?: string;
  inmuebleDireccion?: string;
  contratoIdDestino?: string;
  categoriaOrigen?: string;
  categoriaDestino?: CategoriaGasto;
  tipoGastoDestino?: TipoGasto;
  deducible?: boolean;
  adjuntoNombre?: string;
  yaExiste?: boolean;
  avisos: AvisoMigracionRentasync[];
}

export interface ResultadoAnalisisMovimientosRentasync {
  ok: boolean;
  error?: string;
  movimientos: MovimientoRentasyncPlan[];
  totales: {
    total: number;
    gastos: number;
    ingresos: number;
    importeGastos: number;
    importeIngresos: number;
    futuros: number;
    conAdjunto: number;
    sinInmueble: number;
    sinContrato: number;
    duplicados: number;
  };
}

const NOMBRES_MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function redondearImporte(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function mapearCategoriaMovimiento(
  categoriaRaw: string,
  concepto: string
): { categoria: CategoriaGasto; tipo: TipoGasto; deducible: boolean; aviso?: string } {
  const cat = categoriaRaw.trim().toLowerCase();
  const base = mapaCategoriaGasto(cat, concepto);
  if (base.categoria) {
    return {
      categoria: base.categoria,
      tipo: 'EXPLOTACION',
      deducible: true,
      aviso: base.ambigua,
    };
  }
  switch (cat) {
    case 'utilities':
    case 'supplies':
    case 'suministros':
      return { categoria: 'SUMINISTROS', tipo: 'EXPLOTACION', deducible: true };
    case 'cleaning':
    case 'limpieza':
      return { categoria: 'LIMPIEZA', tipo: 'EXPLOTACION', deducible: true };
    case 'management':
    case 'gestion':
    case 'agency':
      return { categoria: 'GESTION', tipo: 'EXPLOTACION', deducible: true };
    case 'taxes':
    case 'impuestos':
      return { categoria: 'IMPUESTOS_TASAS', tipo: 'EXPLOTACION', deducible: true };
    case 'mortgage':
    case 'hipoteca':
      return {
        categoria: 'CUOTA_HIPOTECARIA',
        tipo: 'FINANCIACION',
        deducible: false,
        aviso: 'Cuota de hipoteca: marcada como financiación (solo los intereses son deducibles).',
      };
    case 'interest':
    case 'intereses':
      return { categoria: 'INTERESES_PRESTAMO', tipo: 'FINANCIACION', deducible: true };
    case 'maintenance':
    case 'mantenimiento':
      return { categoria: 'MANTENIMIENTO', tipo: 'EXPLOTACION', deducible: true };
    case 'furniture':
    case 'mobiliario':
      return { categoria: 'MOBILIARIO', tipo: 'EXPLOTACION', deducible: true };
    case 'appliances':
    case 'electrodomesticos':
      return { categoria: 'ELECTRODOMESTICOS', tipo: 'EXPLOTACION', deducible: true };
    case 'renovation':
    case 'reforma':
    case 'reformas':
      return { categoria: 'REFORMAS', tipo: 'EXPLOTACION', deducible: true };
    default:
      return {
        categoria: 'OTRO_EXPLOTACION',
        tipo: 'EXPLOTACION',
        deducible: true,
        aviso: `Categoría «${categoriaRaw || 'sin indicar'}» asignada a OTRO_EXPLOTACION (revisa si procede).`,
      };
  }
}

function extraerAnioMesDeConceptoOFecha(concepto: string, fechaISO: string): { anio: number; mes: number } {
  const meses: Record<string, number> = {
    enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
    julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
  };
  const norm = concepto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const m = /\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b(?:\s+(?:de\s+)?(20\d{2}))?/.exec(norm);
  const fAnio = Number(fechaISO.slice(0, 4)) || new Date().getFullYear();
  const fMes = Number(fechaISO.slice(5, 7)) || 1;
  if (m) {
    return {
      mes: meses[m[1]] ?? fMes,
      anio: m[2] ? Number(m[2]) : fAnio,
    };
  }
  return { anio: fAnio, mes: fMes };
}

function vacioMovimientos(error: string): ResultadoAnalisisMovimientosRentasync {
  return {
    ok: false,
    error,
    movimientos: [],
    totales: {
      total: 0,
      gastos: 0,
      ingresos: 0,
      importeGastos: 0,
      importeIngresos: 0,
      futuros: 0,
      conAdjunto: 0,
      sinInmueble: 0,
      sinContrato: 0,
      duplicados: 0,
    },
  };
}

/**
 * Analiza un JSON de movimientos (gastos e ingresos) exportado desde RentaSync.
 * Enlaza automáticamente `propertyId` con los inmuebles ya importados (`inm_rs_*`)
 * o existentes por ID directo. 0 escrituras.
 */
export function analizarMovimientosRentasync(
  textoJson: string,
  inmuebles: readonly Inmueble[],
  contratos: readonly ContratoFormalizacion[],
  fechaHoyISO: string,
  gastosExistentes: readonly Pick<Gasto, 'id'>[] = []
): ResultadoAnalisisMovimientosRentasync {
  let raiz: unknown;
  try {
    raiz = JSON.parse(textoJson);
  } catch {
    return vacioMovimientos('El archivo no es un JSON válido.');
  }

  const lista: unknown[] = Array.isArray(raiz)
    ? raiz
    : raiz && typeof raiz === 'object' && Array.isArray((raiz as Record<string, unknown>).movements)
    ? ((raiz as Record<string, unknown>).movements as unknown[])
    : raiz && typeof raiz === 'object' && Array.isArray((raiz as Record<string, unknown>).transactions)
    ? ((raiz as Record<string, unknown>).transactions as unknown[])
    : [];

  if (lista.length === 0) {
    return vacioMovimientos('El archivo no contiene una lista de movimientos reconocible.');
  }

  // Evitar confundir el archivo de inmuebles con el de movimientos.
  const pareceInmuebles = lista.every(
    (item) => item && typeof item === 'object' && 'address' in item && !('amount' in item)
  );
  if (pareceInmuebles) {
    return vacioMovimientos(
      'Este archivo parece ser de inmuebles, no de gastos e ingresos. Cárgalo en la pestaña «1. Inmuebles».'
    );
  }

  const inmPorId = new Map<string, Inmueble>();
  for (const inm of inmuebles) inmPorId.set(inm.id, inm);

  const gastosIdsExistentes = new Set(gastosExistentes.map((g) => g.id));
  const cobrosIdsExistentes = new Set<string>();
  const cobrosPeriodoExistentes = new Set<string>();
  const contratosPorInmueble = new Map<string, ContratoFormalizacion[]>();
  const contratoVigentePorInmueble = new Map<string, ContratoFormalizacion>();
  for (const c of contratos) {
    const listaC = contratosPorInmueble.get(c.inmuebleId) ?? [];
    listaC.push(c);
    contratosPorInmueble.set(c.inmuebleId, listaC);
    if (c.esVigente || !contratoVigentePorInmueble.has(c.inmuebleId)) {
      contratoVigentePorInmueble.set(c.inmuebleId, c);
    }
    for (const cb of c.registroCobros ?? []) {
      cobrosIdsExistentes.add(cb.id);
      if (cb.estado !== 'ANULADO') {
        cobrosPeriodoExistentes.add(`${c.id}::${cb.anio}-${String(cb.mes).padStart(2, '0')}`);
      }
    }
  }

  const resolverContratoParaFecha = (
    inmuebleId: string,
    fechaISO: string
  ): ContratoFormalizacion | undefined => {
    const listaC = contratosPorInmueble.get(inmuebleId) ?? [];
    if (listaC.length === 0) return undefined;
    // 1) Coincidencia exacta por rango [inicio, fin] (prefiere histórico cerrado si la fecha cae dentro)
    const exactos = listaC.filter((c) => {
      const ini = (c.fechaInicioContrato || '').slice(0, 10);
      const fin = (c.fechaFinContrato || '').slice(0, 10);
      if (ini && fechaISO < ini) return false;
      if (fin && fechaISO > fin) return false;
      return Boolean(ini || fin);
    });
    if (exactos.length > 0) {
      const historicoExacto = exactos.find((c) => c.esVigente === false || c.estado === 'FINALIZADO');
      return historicoExacto ?? exactos[0];
    }
    // 2) Respaldo: contrato vigente del inmueble
    return contratoVigentePorInmueble.get(inmuebleId);
  };

  const resolverInmueble = (propertyIdRaw: string): Inmueble | undefined => {
    if (!propertyIdRaw) return undefined;
    return inmPorId.get(propertyIdRaw) ?? inmPorId.get(`inm_rs_${slugId(propertyIdRaw)}`);
  };

  const movimientos: MovimientoRentasyncPlan[] = [];
  const idsUsados = new Set<string>();
  let gastosCount = 0;
  let ingresosCount = 0;
  let importeGastos = 0;
  let importeIngresos = 0;
  let futuros = 0;
  let conAdjunto = 0;
  let sinInmueble = 0;
  let sinContrato = 0;
  let duplicados = 0;

  lista.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) return;
    const r = rawItem as Record<string, unknown>;
    const tipoRaw = limpiarTexto(r.type).toLowerCase();
    const importeRaw =
      typeof r.amount === 'number' ? r.amount : Number(String(r.amount ?? '').replace(',', '.'));
    if (!Number.isFinite(importeRaw) || importeRaw <= 0) return;

    const esIngreso = tipoRaw === 'ingreso' || tipoRaw === 'income';
    const importe = redondearImporte(Math.abs(importeRaw));
    const origenId = limpiarTexto(r.id) || `mov_${idx}`;
    const propertyIdOrigen = limpiarTexto(r.propertyId);
    const inm = resolverInmueble(propertyIdOrigen);
    const fecha = parsearFechaCortaDMY(r.date) || fechaHoyISO;
    const contrato = inm ? resolverContratoParaFecha(inm.id, fecha) : undefined;
    const esFechaFutura = fecha > fechaHoyISO;
    const { anio, mes } = extraerAnioMesDeConceptoOFecha(
      limpiarTexto(r.description) || limpiarTexto(r.category) || '',
      fecha
    );
    const descRaw = limpiarTexto(r.description);
    const catRaw = limpiarTexto(r.category);
    const fallbackConcepto =
      catRaw.toLowerCase() === 'ibi'
        ? 'IBI'
        : catRaw.toLowerCase() === 'community'
        ? 'Comunidad'
        : catRaw.toLowerCase() === 'insurance'
        ? 'Seguro'
        : catRaw || (esIngreso ? 'Cobro alquiler' : 'Gasto importado');
    const concepto = descRaw || fallbackConcepto;
    const adjuntoNombre =
      limpiarTexto(r.receiptName) || limpiarTexto(r.attachmentName) || limpiarTexto(r.pdfName) || undefined;

    const avisos: AvisoMigracionRentasync[] = [];
    if (!inm) {
      sinInmueble += 1;
      avisos.push({
        codigo: 'SIN_INMUEBLE',
        severidad: 'critico',
        mensaje: `Vivienda «${propertyIdOrigen || 'sin ID'}» no encontrada. Completa primero el Paso 1 (Inmuebles).`,
      });
    }
    if (esFechaFutura) {
      futuros += 1;
      avisos.push({
        codigo: 'FECHA_FUTURA',
        severidad: 'aviso',
        mensaje: `Fecha futura (${fecha}): se registrará como PENDIENTE.`,
      });
    }
    if (adjuntoNombre) {
      conAdjunto += 1;
      avisos.push({
        codigo: 'ADJUNTO_NO_INCLUIDO',
        severidad: 'aviso',
        mensaje: `Adjunto referenciado («${adjuntoNombre}»): el archivo no viene dentro del JSON; podrás subirlo aparte.`,
      });
    }

    if (esIngreso) {
      ingresosCount += 1;
      importeIngresos += importe;
      const conceptoNorm = concepto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (conceptoNorm.includes('ano completo') || conceptoNorm.includes('anual')) {
        avisos.push({
          codigo: 'INGRESO_ANUALIZADO',
          severidad: 'aviso',
          mensaje: `Importe anual concentrado en un único registro (${fecha}). Al importarlo aparecerá como cobro de ${NOMBRES_MESES_ES[mes - 1] || mes} ${anio}; tenlo en cuenta si luego registras meses sueltos.`,
        });
      }
      if (inm && !contrato) {
        sinContrato += 1;
        avisos.push({
          codigo: 'SIN_CONTRATO',
          severidad: 'critico',
          mensaje: 'La vivienda no tiene contrato vigente al que vincular este cobro.',
        });
      }
      const mesPadded = String(mes).padStart(2, '0');
      let idSugerido = contrato
        ? `cobro_${contrato.id}_${anio}_${mesPadded}`
        : `cobro_rs_${slugId(origenId)}`;
      if (idsUsados.has(idSugerido)) {
        idSugerido = `${idSugerido}_${slugId(origenId)}`;
      }
      idsUsados.add(idSugerido);
      const clavePeriodo = contrato ? `${contrato.id}::${anio}-${mesPadded}` : '';
      const yaExiste =
        cobrosIdsExistentes.has(idSugerido) || (clavePeriodo ? cobrosPeriodoExistentes.has(clavePeriodo) : false);
      if (yaExiste) {
        duplicados += 1;
        avisos.push({
          codigo: 'YA_EXISTE',
          severidad: 'aviso',
          mensaje: 'Ya existe un cobro para este contrato y periodo; al importar se actualizará sin duplicar.',
        });
      }

      movimientos.push({
        origenId,
        idSugerido,
        tipo: 'ingreso',
        fecha,
        esFechaFutura,
        anio,
        mes,
        importe,
        concepto,
        propertyIdOrigen,
        inmuebleIdDestino: inm?.id,
        inmuebleDireccion: inm?.direccion,
        contratoIdDestino: contrato?.id,
        adjuntoNombre,
        yaExiste,
        avisos,
      });
    } else {
      gastosCount += 1;
      importeGastos += importe;
      const categoriaOrigen = catRaw;
      const catRes = mapearCategoriaMovimiento(categoriaOrigen, concepto);
      if (catRes.aviso) {
        avisos.push({
          codigo: 'CATEGORIA_REVISAR',
          severidad: 'aviso',
          mensaje: catRes.aviso,
        });
      }
      let idSugerido = inm
        ? `gas_${inm.id}_${slugId(origenId)}`
        : `gas_rs_${slugId(origenId)}`;
      if (idsUsados.has(idSugerido)) {
        idSugerido = `${idSugerido}_${idx}`;
      }
      idsUsados.add(idSugerido);
      const yaExiste = gastosIdsExistentes.has(idSugerido);
      if (yaExiste) {
        duplicados += 1;
        avisos.push({
          codigo: 'YA_EXISTE',
          severidad: 'aviso',
          mensaje: 'Este gasto ya existe en la app; si lo mantienes marcado se actualizará sin duplicar.',
        });
      }

      movimientos.push({
        origenId,
        idSugerido,
        tipo: 'gasto',
        fecha,
        esFechaFutura,
        anio,
        mes,
        importe,
        concepto,
        propertyIdOrigen,
        inmuebleIdDestino: inm?.id,
        inmuebleDireccion: inm?.direccion,
        contratoIdDestino: contrato?.id,
        categoriaOrigen,
        categoriaDestino: catRes.categoria,
        tipoGastoDestino: catRes.tipo,
        deducible: catRes.deducible,
        adjuntoNombre,
        yaExiste,
        avisos,
      });
    }
  });

  if (movimientos.length === 0) {
    return vacioMovimientos('No se encontraron gastos ni ingresos válidos en este archivo.');
  }

  movimientos.sort((a, b) => b.fecha.localeCompare(a.fecha));

  return {
    ok: true,
    movimientos,
    totales: {
      total: movimientos.length,
      gastos: gastosCount,
      ingresos: ingresosCount,
      importeGastos: redondearImporte(importeGastos),
      importeIngresos: redondearImporte(importeIngresos),
      futuros,
      conAdjunto,
      sinInmueble,
      sinContrato,
      duplicados,
    },
  };
}

/** Construye un `Gasto` listo para persistir en Firestore desde un movimiento planificado. */
export function construirGastoDesdeMovimientoRentasync(
  mov: MovimientoRentasyncPlan,
  inmueble: Inmueble
): Gasto | null {
  if (!inmueble.propietarioId) return null;
  const ahora = new Date().toISOString();
  const estado = mov.esFechaFutura ? 'PENDIENTE' : 'PAGADO';
  return {
    id: mov.idSugerido,
    inmuebleId: inmueble.id,
    inmuebleDireccion: inmueble.direccion,
    propietarioId: inmueble.propietarioId,
    contratoId: mov.contratoIdDestino,
    tipo: mov.tipoGastoDestino ?? 'EXPLOTACION',
    categoria: mov.categoriaDestino ?? 'OTRO_EXPLOTACION',
    concepto: mov.concepto,
    importe: mov.importe,
    estado,
    fechaDevengo: mov.fecha,
    fechaPago: mov.esFechaFutura ? undefined : mov.fecha,
    periodoMesAnio: mov.fecha.slice(0, 7),
    ejercicioFiscal: Number(mov.fecha.slice(0, 4)) || undefined,
    aCargoDe: 'arrendador',
    deducible: mov.deducible ?? true,
    origen: 'IMPORTACION_RENTASYNC',
    origenId: mov.origenId,
    notas: [
      `Importado desde RentaSync (${mov.origenId})`,
      mov.adjuntoNombre ? `Justificante original no incluido: ${mov.adjuntoNombre}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
    creadoPor: 'Migración RentaSync',
    createdAt: ahora,
    updatedAt: ahora,
  };
}

/** Indica si un ingreso importado representa un acumulado anual o multi-mes. */
export function esMovimientoIngresoAnualizado(
  mov: Pick<MovimientoRentasyncPlan, 'concepto' | 'importe'>,
  rentaMensualRef?: number
): boolean {
  const norm = (mov.concepto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (norm.includes('ano completo') || norm.includes('anual')) return true;
  if (typeof rentaMensualRef === 'number' && rentaMensualRef > 0 && mov.importe >= rentaMensualRef * 1.8) {
    return true;
  }
  return false;
}

const ACCIONES_CUOTA_AUTOGENERADA = new Set([
  'Cuota anterior importada como abonada',
  'Periodo generado tras importación',
  'Periodo generado según contrato vigente',
  'Vencimiento superado sin pago registrado',
  'Cuota anterior marcada como abonada',
  'Mes dado por abonado al ajustar fechas del contrato',
  'Periodo generado al ajustar fechas del contrato',
]);

/**
 * Determina de forma conservadora si un `CobroPeriodo` fue autogenerado por
 * defecto al importar contratos o sincronizar el calendario (y NO editado ni
 * cobrado manualmente ni importado desde movimientos de RentaSync).
 */
export function esCobroAutoGeneradoPorDefecto(cb: CobroPeriodo): boolean {
  if (cb.estado === 'ANULADO') return false;
  if (cb.justificante || cb.referenciaBancaria || cb.motivoIncidencia) return false;
  const obs = cb.observaciones || '';
  if (obs.includes('Importado desde RentaSync')) return false;
  if (
    obs.startsWith('Cuota anterior importada como abonada') ||
    obs.startsWith('Cuota anterior normalizada como abonada') ||
    obs.startsWith('Abonado automáticamente al ampliar fechas')
  ) {
    return true;
  }
  const historial = Array.isArray(cb.historialCambios) ? cb.historialCambios : [];
  if (historial.length === 0) return false;
  return historial.every((h) => ACCIONES_CUOTA_AUTOGENERADA.has(h.accion));
}

function esCobroImportadoAnualizado(cb: CobroPeriodo): boolean {
  if (cb.estado === 'ANULADO') return false;
  const obs = cb.observaciones || '';
  if (!obs.includes('Importado desde RentaSync')) return false;
  const obsNorm = obs.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (obsNorm.includes('ano completo') || obsNorm.includes('anual')) return true;
  return (cb.importePrevisto || 0) > 0 && (cb.importeRecibido || 0) >= (cb.importePrevisto || 0) * 1.8;
}

/** Construye un `CobroPeriodo` listo para añadir al `registroCobros[]` del contrato. */
export function construirCobroDesdeMovimientoRentasync(
  mov: MovimientoRentasyncPlan,
  inmueble: Inmueble,
  contrato: ContratoFormalizacion
): CobroPeriodo | null {
  const ahora = new Date().toISOString();
  const periodo = `${mov.anio}-${String(mov.mes).padStart(2, '0')}`;
  const estado = mov.esFechaFutura ? 'PENDIENTE' : 'PAGADO';
  const esAnualizado = esMovimientoIngresoAnualizado(mov, contrato.rentaMensual);
  return {
    id: mov.idSugerido,
    inmuebleId: inmueble.id,
    contratoId: contrato.id,
    inquilinoId: contrato.candidatoId,
    propietarioId: contrato.propietarioId || inmueble.propietarioId || '',
    inmuebleDireccion: contrato.inmuebleDireccion || inmueble.direccion,
    inmuebleCiudad: contrato.inmuebleCiudad || inmueble.ciudad,
    inquilinoNombre: contrato.candidatoNombre,
    inquilinoDni: contrato.candidatoDni,
    propietarioNombre: contrato.propietarioNombre,
    mes: mov.mes,
    anio: mov.anio,
    periodoMesAnio: periodo,
    nombreMes: `${NOMBRES_MESES_ES[mov.mes - 1] || 'Mes'} ${mov.anio}`,
    importePrevisto: mov.esFechaFutura && !esAnualizado ? contrato.rentaMensual || mov.importe : mov.importe,
    importeRecibido: mov.esFechaFutura ? 0 : mov.importe,
    fechaVencimiento: `${periodo}-05`,
    fechaPago: mov.esFechaFutura ? undefined : mov.fecha,
    estado,
    observaciones: [
      `Importado desde RentaSync (${mov.concepto})`,
      mov.adjuntoNombre ? `Adjunto original no incluido: ${mov.adjuntoNombre}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
    fechaRegistro: ahora,
    ultimaModificacion: ahora,
    historialCambios: [
      {
        id: `hc_imp_${mov.origenId}`,
        fecha: ahora,
        usuarioNombre: 'Migración RentaSync',
        accion: 'Cobro importado',
        detalles: `${mov.concepto} · ${mov.importe.toLocaleString('es-ES')} €`,
        estadoNuevo: estado,
        importeNuevo: mov.esFechaFutura ? 0 : mov.importe,
      },
    ],
  };
}

/**
 * Aplica los movimientos de ingreso importados desde RentaSync sobre los contratos
 * destino y evita la doble contabilidad cuando para un mismo `(inmuebleId, anio)`
 * se importa un apunte anualizado («Alquiler año completo», etc.): todas las cuotas
 * autogeneradas por defecto de ese inmueble y año (en contrato vigente e históricos)
 * pasan a `ANULADO` con importe 0, dejando únicamente los apuntes reales importados
 * y cualquier cobro editado manualmente.
 */
export function aplicarMovimientosIngresoAContratosRentasync(params: {
  contratos: readonly ContratoFormalizacion[];
  movimientosIngreso: readonly MovimientoRentasyncPlan[];
  inmueblesPorId: Map<string, Inmueble>;
  fechaHoyISO: string;
}): {
  contratosActualizados: ContratoFormalizacion[];
  contratosModificados: ContratoFormalizacion[];
  ingresosAplicados: number;
  cuotasReconciliadas: number;
} {
  const { contratos, movimientosIngreso, inmueblesPorId, fechaHoyISO } = params;
  const contratosPorId = new Map(contratos.map((c) => [c.id, c]));
  const movsPorContrato = new Map<string, MovimientoRentasyncPlan[]>();
  const inmuebleAniosAnualizados = new Set<string>();

  for (const mov of movimientosIngreso) {
    if (!mov.contratoIdDestino || !contratosPorId.has(mov.contratoIdDestino)) continue;
    const list = movsPorContrato.get(mov.contratoIdDestino) ?? [];
    list.push(mov);
    movsPorContrato.set(mov.contratoIdDestino, list);

    const ctr = contratosPorId.get(mov.contratoIdDestino);
    const inmId = mov.inmuebleIdDestino || ctr?.inmuebleId;
    if (inmId && esMovimientoIngresoAnualizado(mov, ctr?.rentaMensual)) {
      inmuebleAniosAnualizados.add(`${inmId}::${mov.anio}`);
    }
  }

  const ahora = new Date().toISOString();
  const contratosActualizados: ContratoFormalizacion[] = [];
  const contratosModificados: ContratoFormalizacion[] = [];
  let ingresosAplicados = 0;
  let cuotasReconciliadas = 0;

  for (const contrato of contratos) {
    const movs = movsPorContrato.get(contrato.id) ?? [];
    const tieneAnioAnualizadoEnInmueble = (contrato.registroCobros ?? []).some((c) =>
      inmuebleAniosAnualizados.has(`${contrato.inmuebleId}::${c.anio}`)
    );
    if (movs.length === 0 && !tieneAnioAnualizadoEnInmueble) {
      contratosActualizados.push(contrato);
      continue;
    }

    const baseNorm = normalizarCuotasHistoricasAbonadas(contrato, fechaHoyISO);
    const ctrBase = baseNorm.contrato;
    const existentes: CobroPeriodo[] = Array.isArray(ctrBase.registroCobros)
      ? [...ctrBase.registroCobros]
      : [];
    const indicePorId = new Map(existentes.map((c, idx) => [c.id, idx]));
    const indicePorPeriodo = new Map(
      existentes
        .filter((c) => c.estado !== 'ANULADO')
        .map((c, idx) => [`${c.anio}-${String(c.mes).padStart(2, '0')}`, idx])
    );

    const idsYPeriodosImportados = new Set<string>();
    let anadidosContrato = 0;

    for (const mov of movs) {
      const inm = mov.inmuebleIdDestino ? inmueblesPorId.get(mov.inmuebleIdDestino) : undefined;
      if (!inm) continue;
      const cobro = construirCobroDesdeMovimientoRentasync(mov, inm, ctrBase);
      if (!cobro) continue;
      const clavePeriodo = `${cobro.anio}-${String(cobro.mes).padStart(2, '0')}`;
      idsYPeriodosImportados.add(cobro.id);
      idsYPeriodosImportados.add(clavePeriodo);

      const idxExist = indicePorId.get(cobro.id) ?? indicePorPeriodo.get(clavePeriodo);
      if (idxExist !== undefined) {
        existentes[idxExist] = cobro;
        indicePorId.set(cobro.id, idxExist);
        indicePorPeriodo.set(clavePeriodo, idxExist);
      } else {
        const nuevaPos = existentes.length;
        indicePorId.set(cobro.id, nuevaPos);
        indicePorPeriodo.set(clavePeriodo, nuevaPos);
        existentes.push(cobro);
      }
      anadidosContrato += 1;
      ingresosAplicados += 1;
    }

    let anuladosContrato = 0;
    const reconciliados = existentes.map((cb) => {
      if (!inmuebleAniosAnualizados.has(`${contrato.inmuebleId}::${cb.anio}`)) {
        return cb;
      }
      const clavePeriodo = `${cb.anio}-${String(cb.mes).padStart(2, '0')}`;
      if (idsYPeriodosImportados.has(cb.id) || idsYPeriodosImportados.has(clavePeriodo)) {
        return cb;
      }
      if (!esCobroAutoGeneradoPorDefecto(cb)) {
        return cb;
      }
      anuladosContrato += 1;
      cuotasReconciliadas += 1;
      return {
        ...cb,
        estado: 'ANULADO' as const,
        importePrevisto: 0,
        importeRecibido: 0,
        fechaPago: undefined,
        observaciones: 'Cubierto por apunte anual importado desde RentaSync.',
        ultimaModificacion: ahora,
        historialCambios: [
          {
            id: `hc_reconcil_${cb.anio}_${cb.mes}_${anuladosContrato}`,
            fecha: ahora,
            usuarioNombre: 'Migración RentaSync',
            accion: 'Cuota regularizada por importe anual importado',
            estadoAnterior: cb.estado,
            estadoNuevo: 'ANULADO' as const,
            importeAnterior: cb.importeRecibido || 0,
            importeNuevo: 0,
            detalles: `Anulada cuota autogenerada de ${cb.nombreMes} para no duplicar el total anual importado.`,
          },
          ...(cb.historialCambios || []),
        ],
      };
    });

    if (anadidosContrato === 0 && anuladosContrato === 0 && baseNorm.actualizados === 0) {
      contratosActualizados.push(contrato);
      continue;
    }

    const actualizado: ContratoFormalizacion = {
      ...ctrBase,
      registroCobros: reconciliados,
      fechaActualizacion: ahora,
    };
    contratosActualizados.push(actualizado);
    contratosModificados.push(actualizado);
  }

  return {
    contratosActualizados,
    contratosModificados,
    ingresosAplicados,
    cuotasReconciliadas,
  };
}

/**
 * Reconciliación idempotente para contratos ya persistidos en Firestore que
 * contengan un cobro anualizado importado desde RentaSync (`Alquiler año completo`)
 * coexistiendo con cuotas autogeneradas del mismo `(inmuebleId, anio)`.
 */
export function reconciliarCobrosAnualizadosImportados(
  contratos: readonly ContratoFormalizacion[]
): {
  contratosActualizados: ContratoFormalizacion[];
  contratosModificados: ContratoFormalizacion[];
  cuotasAnuladas: number;
} {
  const inmuebleAniosAnualizados = new Set<string>();
  for (const c of contratos) {
    for (const cb of c.registroCobros ?? []) {
      if (esCobroImportadoAnualizado(cb)) {
        inmuebleAniosAnualizados.add(`${c.inmuebleId}::${cb.anio}`);
      }
    }
  }

  if (inmuebleAniosAnualizados.size === 0) {
    return {
      contratosActualizados: [...contratos],
      contratosModificados: [],
      cuotasAnuladas: 0,
    };
  }

  const ahora = new Date().toISOString();
  const contratosActualizados: ContratoFormalizacion[] = [];
  const contratosModificados: ContratoFormalizacion[] = [];
  let cuotasAnuladas = 0;

  for (const c of contratos) {
    const cobros = Array.isArray(c.registroCobros) ? c.registroCobros : [];
    let cambioEnContrato = false;

    const nuevos = cobros.map((cb) => {
      const claveInmAnio = `${c.inmuebleId}::${cb.anio}`;
      const esImportadoRs = (cb.observaciones || '').includes('Importado desde RentaSync');
      if (
        (esCobroImportadoAnualizado(cb) || (esImportadoRs && inmuebleAniosAnualizados.has(claveInmAnio))) &&
        cb.estado === 'PAGADO' &&
        cb.importeRecibido > 0 &&
        cb.importePrevisto !== cb.importeRecibido
      ) {
        cambioEnContrato = true;
        return {
          ...cb,
          importePrevisto: cb.importeRecibido,
          ultimaModificacion: ahora,
        };
      }
      if (!inmuebleAniosAnualizados.has(claveInmAnio)) {
        return cb;
      }
      if (!esCobroAutoGeneradoPorDefecto(cb)) {
        return cb;
      }
      cambioEnContrato = true;
      cuotasAnuladas += 1;
      return {
        ...cb,
        estado: 'ANULADO' as const,
        importePrevisto: 0,
        importeRecibido: 0,
        fechaPago: undefined,
        observaciones: 'Cubierto por apunte anual importado desde RentaSync.',
        ultimaModificacion: ahora,
        historialCambios: [
          {
            id: `hc_reconcil_auto_${cb.anio}_${cb.mes}_${cuotasAnuladas}`,
            fecha: ahora,
            usuarioNombre: 'Sistema',
            accion: 'Cuota regularizada por importe anual importado',
            estadoAnterior: cb.estado,
            estadoNuevo: 'ANULADO' as const,
            importeAnterior: cb.importeRecibido || 0,
            importeNuevo: 0,
            detalles: `Anulada cuota autogenerada de ${cb.nombreMes} para evitar duplicidad con apunte anual importado.`,
          },
          ...(cb.historialCambios || []),
        ],
      };
    });

    if (!cambioEnContrato) {
      contratosActualizados.push(c);
      continue;
    }

    const actualizado: ContratoFormalizacion = {
      ...c,
      registroCobros: nuevos,
      fechaActualizacion: ahora,
    };
    contratosActualizados.push(actualizado);
    contratosModificados.push(actualizado);
  }

  return {
    contratosActualizados,
    contratosModificados,
    cuotasAnuladas,
  };
}

/**
 * Recuperación segura e idempotente para contratos `ctr_rs_*` ya persistidos en
 * Firestore que perdieron su apunte anual importado de RentaSync (p. ej. `2026-07`
 * de 6.000 € en CL ESPAÑOLA VICAR cuando `fechaInicioContrato` era `2026-12-*` y
 * `generarPeriodosParaContrato` recortaba fuera del rango antes del parche).
 *
 * Condiciones estrictas para NO tocar ediciones manuales ni cuentas sin Paso 2:
 *  - Al menos otro contrato `ctr_rs_*` ya tiene cobros `'Importado desde RentaSync'`.
 *  - El contrato objetivo NO tiene ningún cobro `'Importado desde RentaSync'` en el año
 *    del movimiento, y todas sus cuotas actuales de ese año son autogeneradas por defecto
 *    (sin justificante, sin incidencia y sin cambios manuales).
 */
export function repararContratosRentasyncSinApunteAnual(params: {
  contratos: readonly ContratoFormalizacion[];
  inmuebles: readonly Inmueble[];
  textoJsonMovimientos: string;
  fechaHoyISO: string;
}): {
  contratosActualizados: ContratoFormalizacion[];
  contratosModificados: ContratoFormalizacion[];
  ingresosRecuperados: number;
} {
  const { contratos, inmuebles, textoJsonMovimientos, fechaHoyISO } = params;
  const hayOtrosImportadosRs = contratos.some(
    (c) =>
      c.id.startsWith('ctr_rs_') &&
      (c.registroCobros ?? []).some((cb) => (cb.observaciones || '').includes('Importado desde RentaSync'))
  );
  if (!hayOtrosImportadosRs) {
    return { contratosActualizados: [...contratos], contratosModificados: [], ingresosRecuperados: 0 };
  }

  const anMov = analizarMovimientosRentasync(textoJsonMovimientos, inmuebles, contratos, fechaHoyISO, []);
  if (!anMov.ok) {
    return { contratosActualizados: [...contratos], contratosModificados: [], ingresosRecuperados: 0 };
  }

  const contratosPorId = new Map(contratos.map((c) => [c.id, c]));
  const movsRecuperables = anMov.movimientos.filter((mov) => {
    if (mov.tipo !== 'ingreso' || !mov.contratoIdDestino || !mov.inmuebleIdDestino) return false;
    if (!mov.contratoIdDestino.startsWith('ctr_rs_')) return false;
    const ctr = contratosPorId.get(mov.contratoIdDestino);
    if (!ctr) return false;

    const cobrosAnio = (ctr.registroCobros ?? []).filter((cb) => cb.anio === mov.anio);
    const yaTieneImportadoRs = cobrosAnio.some(
      (cb) => (cb.observaciones || '').includes('Importado desde RentaSync') || cb.id === mov.idSugerido
    );
    if (yaTieneImportadoRs) return false;

    const tieneEdicionManual = cobrosAnio.some((cb) => {
      if (cb.estado === 'ANULADO' && (cb.observaciones || '').includes('Cubierto por apunte anual')) {
        return false;
      }
      return !esCobroAutoGeneradoPorDefecto(cb);
    });
    if (tieneEdicionManual) return false;

    return true;
  });

  if (movsRecuperables.length === 0) {
    return { contratosActualizados: [...contratos], contratosModificados: [], ingresosRecuperados: 0 };
  }

  const inmueblesPorId = new Map(inmuebles.map((i) => [i.id, i]));
  const aplicados = aplicarMovimientosIngresoAContratosRentasync({
    contratos,
    movimientosIngreso: movsRecuperables,
    inmueblesPorId,
    fechaHoyISO,
  });
  const reconciliados = reconciliarCobrosAnualizadosImportados(aplicados.contratosActualizados);

  const modificadosMap = new Map<string, ContratoFormalizacion>();
  for (const c of aplicados.contratosModificados) modificadosMap.set(c.id, c);
  for (const c of reconciliados.contratosModificados) modificadosMap.set(c.id, c);

  return {
    contratosActualizados: reconciliados.contratosActualizados,
    contratosModificados: Array.from(modificadosMap.values()),
    ingresosRecuperados: aplicados.ingresosAplicados,
  };
}

