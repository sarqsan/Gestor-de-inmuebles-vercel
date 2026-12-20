/**
 * Motor puro de avisos automáticos dentro de la app para inquilinos y propietarios.
 *
 * Calcula, a partir del contrato real y su calendario de cobros:
 *  - Si hay recibos pendientes o retrasados respecto al `diaLimitePagoMes`.
 *  - Si el contrato cumple anualidad o finaliza en el próximo mes/45 días,
 *    mostrando una estimación orientativa de la nueva renta y explicando el
 *    motivo (índice IRAV / IPC / tope legal vigente según legislación española).
 *  - Textos listos para que el propietario pueda enviar el aviso en 1 clic por
 *    el chat interno (`mensajes_portal`), sin coste ni API externa.
 */
import type { CobroPeriodo, ContratoFormalizacion } from '../types';
import {
  FECHA_ENTRADA_RDL_29_2026,
  FIN_LIMITE_EXTRAORDINARIO_PCT,
  FIN_LIMITE_EXTRAORDINARIO_RDL_29_2026,
  FUENTES_IRAV_OFICIALES,
} from './actualizacionRentaEngine';

export interface AvisoPagoInquilino {
  tipo: 'RETRASADO' | 'PENDIENTE_EN_PLAZO' | 'AL_DIA';
  periodoActual: string;
  diaLimitePago: number;
  diasRetraso: number;
  diasParaVencer: number;
  importePendienteTotal: number;
  importeMesActual: number;
  recibosPendientes: CobroPeriodo[];
  titulo: string;
  detalle: string;
  mensajePlantilla: string;
}

export interface AvisoRenovacionInquilino {
  aplica: boolean;
  tipoEvento: 'ANUALIDAD_RENTA' | 'FIN_CONTRATO';
  fechaEvento: string; // YYYY-MM-DD
  diasRestantes: number;
  rentaActual: number;
  porcentajeAplicadoPct: number;
  incrementoMensualEur: number;
  nuevaRentaOrientativa: number;
  referenciaLegalCorta: string;
  explicacionMotivo: string;
  mensajePlantilla: string;
}

export interface ResumenAvisosContrato {
  pago: AvisoPagoInquilino;
  renovacion: AvisoRenovacionInquilino | null;
}

function parseFechaYMD(valor?: string): Date | null {
  if (!valor) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt;
}

function formatYMD(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatFechaES(ymd: string): string {
  const dt = parseFechaYMD(ymd);
  if (!dt) return ymd;
  return dt.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

function diffDias(desde: Date, hasta: Date): number {
  const a = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate()).getTime();
  const b = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate()).getTime();
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

function esPagado(c: CobroPeriodo): boolean {
  return c.estado === 'RECIBIDO' || c.estado === 'VERIFICADO';
}

function nombreMesActualES(dt: Date): string {
  return dt.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
}

export function calcularAvisoPago(
  contrato: ContratoFormalizacion,
  ahora: Date = new Date()
): AvisoPagoInquilino {
  const diaLimite = Math.min(Math.max(Number(contrato.diaLimitePagoMes) || 5, 1), 28);
  const periodoActual = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
  const hoyDia = ahora.getDate();
  const cobros = Array.isArray(contrato.registroCobros) ? contrato.registroCobros : [];

  const cobroMesActual = cobros.find((c) => c.periodoMesAnio === periodoActual);
  const recibosAnterioresPendientes = cobros.filter(
    (c) => c.periodoMesAnio < periodoActual && !esPagado(c) && (c.estado === 'PENDIENTE' || c.estado === 'RETRASADO' || c.estado === 'INCIDENCIA')
  );
  const mesActualPendiente =
    cobroMesActual
      ? !esPagado(cobroMesActual) && cobroMesActual.estado !== 'INCIDENCIA'
      : false;

  const recibosPendientes: CobroPeriodo[] = [
    ...recibosAnterioresPendientes,
    ...(cobroMesActual && !esPagado(cobroMesActual) ? [cobroMesActual] : []),
  ];

  const importePendienteDeRecibos = recibosPendientes.reduce(
    (acc, c) => acc + Math.max(0, Number(c.importePrevisto || 0) - Number(c.importeRecibido || 0)),
    0
  );

  const importeMesActual = cobroMesActual
    ? Math.max(0, Number(cobroMesActual.importePrevisto || contrato.rentaMensual || 0) - Number(cobroMesActual.importeRecibido || 0))
    : Number(contrato.rentaMensual || 0);

  const mesActualRetrasado =
    (cobroMesActual?.estado === 'RETRASADO') ||
    (hoyDia > diaLimite && (mesActualPendiente || (!cobroMesActual && contrato.esVigente !== false)));

  const hayAnterioresSinPagar = recibosAnterioresPendientes.length > 0;
  const diasRetraso = hoyDia > diaLimite ? hoyDia - diaLimite : 0;
  const diasParaVencer = diaLimite >= hoyDia ? diaLimite - hoyDia : 0;
  const importeTotal =
    importePendienteDeRecibos > 0
      ? Number(importePendienteDeRecibos.toFixed(2))
      : mesActualRetrasado
        ? Number(importeMesActual.toFixed(2))
        : 0;

  const ibanTexto = contrato.propietarioIban ? ` IBAN: ${contrato.propietarioIban}.` : '';
  const nombreMes = nombreMesActualES(ahora);
  const primerNombre = (contrato.candidatoNombre || 'inquilino/a').split(' ')[0];

  if (mesActualRetrasado || hayAnterioresSinPagar) {
    const detallePartes: string[] = [];
    if (diasRetraso > 0 && (mesActualPendiente || !cobroMesActual)) {
      detallePartes.push(
        `El pago de ${nombreMes} vencía el día ${diaLimite} (llevas ${diasRetraso} ${diasRetraso === 1 ? 'día' : 'días'} de retraso).`
      );
    }
    if (hayAnterioresSinPagar) {
      detallePartes.push(
        `Además consta${recibosAnterioresPendientes.length === 1 ? '' : 'n'} ${recibosAnterioresPendientes.length} ${recibosAnterioresPendientes.length === 1 ? 'recibo anterior' : 'recibos anteriores'} pendiente${recibosAnterioresPendientes.length === 1 ? '' : 's'}.`
      );
    }
    return {
      tipo: 'RETRASADO',
      periodoActual,
      diaLimitePago: diaLimite,
      diasRetraso,
      diasParaVencer: 0,
      importePendienteTotal: importeTotal,
      importeMesActual,
      recibosPendientes,
      titulo:
        diasRetraso > 0
          ? `Pago fuera de plazo (${diasRetraso} ${diasRetraso === 1 ? 'día' : 'días'} de retraso)`
          : 'Tienes recibos pendientes de pago',
      detalle: `${detallePartes.join(' ')} Importe pendiente: ${importeTotal.toFixed(2)} €. Si ya has hecho la transferencia, sube el justificante en la pestaña Recibos.`,
      mensajePlantilla: `Hola ${primerNombre}, te escribimos un recordatorio amable sobre el alquiler de ${contrato.inmuebleDireccion}: consta pendiente el abono de ${importeTotal.toFixed(2)} € (la fecha límite habitual es el día ${diaLimite} de cada mes). Si ya realizaste la transferencia, por favor adjunta el justificante desde la pestaña Recibos de la app. ¡Gracias!${ibanTexto}`,
    };
  }

  if (cobroMesActual && !esPagado(cobroMesActual)) {
    return {
      tipo: 'PENDIENTE_EN_PLAZO',
      periodoActual,
      diaLimitePago: diaLimite,
      diasRetraso: 0,
      diasParaVencer,
      importePendienteTotal: importeTotal,
      importeMesActual,
      recibosPendientes,
      titulo:
        diasParaVencer === 0
          ? `Hoy es el último día para pagar (${diaLimite} del mes)`
          : `Recibo pendiente — vence en ${diasParaVencer} ${diasParaVencer === 1 ? 'día' : 'días'}`,
      detalle: `Recuerda abonar la renta de ${nombreMes} (${importeMesActual.toFixed(2)} €) antes del día ${diaLimite}.`,
      mensajePlantilla: `Hola ${primerNombre}, te recordamos que la renta de ${nombreMes} (${importeMesActual.toFixed(2)} €) correspondiente a ${contrato.inmuebleDireccion} vence el día ${diaLimite}. Puedes consultar el importe y subir el justificante desde la pestaña Recibos.${ibanTexto}`,
    };
  }

  return {
    tipo: 'AL_DIA',
    periodoActual,
    diaLimitePago: diaLimite,
    diasRetraso: 0,
    diasParaVencer,
    importePendienteTotal: 0,
    importeMesActual,
    recibosPendientes: [],
    titulo: 'Pagos al día',
    detalle: 'No hay recibos pendientes en este momento.',
    mensajePlantilla: `Hola ${primerNombre}, te confirmamos que los pagos de ${contrato.inmuebleDireccion} están al día. Cualquier duda, puedes respondernos por aquí.`,
  };
}

function obtenerProximaAnualidad(inicio: Date, ahora: Date): Date {
  const anioBase = ahora.getFullYear();
  let candidato = new Date(anioBase, inicio.getMonth(), inicio.getDate());
  // Evitar fecha inexistente en 29 feb
  if (candidato.getMonth() !== inicio.getMonth()) {
    candidato = new Date(anioBase, inicio.getMonth(), 28);
  }
  if (diffDias(ahora, candidato) < 0) {
    candidato = new Date(anioBase + 1, inicio.getMonth(), inicio.getDate());
    if (candidato.getMonth() !== inicio.getMonth()) {
      candidato = new Date(anioBase + 1, inicio.getMonth(), 28);
    }
  }
  // Si todavía no ha cumplido el primer año desde el inicio, la primera anualidad es inicio + 1 año
  const primeraAnualidad = new Date(inicio.getFullYear() + 1, inicio.getMonth(), inicio.getDate());
  if (candidato.getTime() < primeraAnualidad.getTime()) {
    return primeraAnualidad;
  }
  return candidato;
}

export function calcularAvisoRenovacion(
  contrato: ContratoFormalizacion,
  ahora: Date = new Date(),
  ventanaDias: number = 45
): AvisoRenovacionInquilino | null {
  if (contrato.estado === 'FINALIZADO' || contrato.estado === 'CANCELADO' || contrato.estado === 'RESCINDIDO') {
    return null;
  }
  const inicio = parseFechaYMD(contrato.fechaInicioContrato);
  if (!inicio) return null;

  const rentaActual = Number(contrato.rentaMensual || 0);
  if (rentaActual <= 0) return null;

  const finExplicito = parseFechaYMD(contrato.fechaFinContrato);
  const proximaAnualidad = obtenerProximaAnualidad(inicio, ahora);
  const diasHastaAnualidad = diffDias(ahora, proximaAnualidad);
  const diasHastaFin = finExplicito ? diffDias(ahora, finExplicito) : null;

  let tipoEvento: 'ANUALIDAD_RENTA' | 'FIN_CONTRATO' = 'ANUALIDAD_RENTA';
  let fechaEventoDt: Date | null = null;
  let diasRestantes = -1;

  if (diasHastaFin !== null && diasHastaFin >= 0 && diasHastaFin <= ventanaDias) {
    tipoEvento = 'FIN_CONTRATO';
    fechaEventoDt = finExplicito!;
    diasRestantes = diasHastaFin;
  } else if (diasHastaAnualidad >= 0 && diasHastaAnualidad <= ventanaDias) {
    tipoEvento = 'ANUALIDAD_RENTA';
    fechaEventoDt = proximaAnualidad;
    diasRestantes = diasHastaAnualidad;
  } else {
    return null;
  }

  const fechaEvento = formatYMD(fechaEventoDt);
  const ultimoIRAV = FUENTES_IRAV_OFICIALES[FUENTES_IRAV_OFICIALES.length - 1];
  const enVentanaRdl29 =
    fechaEvento >= FECHA_ENTRADA_RDL_29_2026 &&
    fechaEvento <= FIN_LIMITE_EXTRAORDINARIO_RDL_29_2026 &&
    (contrato.modalidadContractual ?? 'VIVIENDA_HABITUAL') === 'VIVIENDA_HABITUAL';

  const porcentajeAplicadoPct = enVentanaRdl29
    ? FIN_LIMITE_EXTRAORDINARIO_PCT
    : ultimoIRAV?.variacionAnualPct ?? FIN_LIMITE_EXTRAORDINARIO_PCT;

  const incrementoMensualEur = Number(((rentaActual * porcentajeAplicadoPct) / 100).toFixed(2));
  const nuevaRentaOrientativa = Number((rentaActual + incrementoMensualEur).toFixed(2));

  const referenciaLegalCorta = enVentanaRdl29
    ? `Límite legal vigente: máx. ${FIN_LIMITE_EXTRAORDINARIO_PCT}% (RDL 29/2026)`
    : `Referencia oficial INE (IRAV ${ultimoIRAV?.periodo || ''}: ${porcentajeAplicadoPct.toFixed(2)}%)`;

  const explicacionMotivo = enVentanaRdl29
    ? `El contrato cumple anualidad el ${formatFechaES(fechaEvento)}. Con la normativa vigente en España (RDL 29/2026, aplicable hasta finales de 2027 a contratos de vivienda habitual), la actualización anual a falta de otro acuerdo tiene un tope orientativo del ${FIN_LIMITE_EXTRAORDINARIO_PCT}%. El propietario debe confirmar el importe definitivo y la cláusula del contrato antes de aplicarlo.`
    : `El contrato cumple anualidad el ${formatFechaES(fechaEvento)}. La revisión anual de la renta se calcula tomando como referencia el índice oficial publicado por el INE (IRAV / IPC según la fecha y condiciones de tu contrato). Último dato IRAV registrado: ${porcentajeAplicadoPct.toFixed(2)}% (orientativo hasta confirmación del propietario).`;

  const primerNombre = (contrato.candidatoNombre || 'inquilino/a').split(' ')[0];
  const textoEvento =
    tipoEvento === 'FIN_CONTRATO'
      ? `la próxima finalización / renovación de tu contrato prevista para el ${formatFechaES(fechaEvento)}`
      : `la próxima anualidad de tu contrato prevista para el ${formatFechaES(fechaEvento)}`;

  const mensajePlantilla = `Hola ${primerNombre}, te informamos con antelación sobre ${textoEvento} en ${contrato.inmuebleDireccion}.

• Renta actual: ${rentaActual.toFixed(2)} €/mes
• Variación orientativa según legislación vigente (${referenciaLegalCorta}): +${porcentajeAplicadoPct.toFixed(2)}% (+${incrementoMensualEur.toFixed(2)} €/mes)
• Nueva cuota orientativa: ${nuevaRentaOrientativa.toFixed(2)} €/mes

Motivo: ${enVentanaRdl29 ? 'Actualización anual prevista en contrato limitada por el tope legal en vigor (RDL 29/2026, máx. 2% sin nuevo pacto).' : 'Actualización anual prevista en contrato según el índice oficial vigente (IRAV/IPC publicado por el INE).'}

Por favor, respóndenos por aquí si tienes cualquier duda o si quieres revisar el acuerdo de renovación.`;

  return {
    aplica: true,
    tipoEvento,
    fechaEvento,
    diasRestantes,
    rentaActual,
    porcentajeAplicadoPct,
    incrementoMensualEur,
    nuevaRentaOrientativa,
    referenciaLegalCorta,
    explicacionMotivo,
    mensajePlantilla,
  };
}

export function resumirAvisosContrato(
  contrato: ContratoFormalizacion,
  ahora: Date = new Date()
): ResumenAvisosContrato {
  return {
    pago: calcularAvisoPago(contrato, ahora),
    renovacion: calcularAvisoRenovacion(contrato, ahora, 45),
  };
}
