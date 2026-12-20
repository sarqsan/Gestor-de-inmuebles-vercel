/**
 * Motor puro de retención, limpieza y exportación de datos (RGPD · Fase 2).
 *
 * Sin dependencias de React ni Firestore para poder reutilizarlo y probarlo
 * de forma determinista tanto en el portal de inquilino como en gestión.
 */
import type {
  Candidato,
  ContratoFormalizacion,
  InvitacionVisita,
  SolicitudAlquiler,
  SolicitudDocumentacion,
  SolicitudSeguroImpago,
  UsuarioApp,
} from '../types';
import { VERSION_POLITICA_PRIVACIDAD } from './politicaPrivacidad';

export const DIAS_RETENCION_CANDIDATOS_DEFECTO = 180;
export const OPCIONES_DIAS_RETENCION_CANDIDATOS = [90, 180, 365] as const;

export interface RelacionesCandidato {
  solicitudesIds: string[];
  solicitudesDocIds: string[];
  invitacionesIds: string[];
  solicitudesSeguroIds: string[];
}

export interface CandidatoClasificadoRetencion {
  candidato: Candidato;
  diasTranscurridos: number;
  fechaReferencia: string;
}

export interface ResultadoClasificacionRetencion {
  diasRetencion: number;
  /** Candidatos no seleccionados sin contrato que superaron el plazo. */
  vencidos: CandidatoClasificadoRetencion[];
  /** Candidatos no seleccionados aún dentro del plazo configurado. */
  enPlazo: CandidatoClasificadoRetencion[];
  /** Candidatos con contrato vinculado (conservación legal obligatoria). */
  protegidosPorContrato: Candidato[];
}

function parsearFechaMs(fecha?: string): number | null {
  if (!fecha || typeof fecha !== 'string') return null;
  const trimmed = fecha.trim();
  if (!trimmed) return null;
  // Soporta tanto YYYY-MM-DD como ISO completo
  const normalizada = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T00:00:00.000Z`
    : trimmed;
  const ms = Date.parse(normalizada);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Clasifica candidatos no seleccionados según el plazo de conservación en días.
 * Nunca marca como vencido a ningún candidato vinculado a un contrato (4–6 años).
 */
export function clasificarCandidatosParaLimpieza(
  candidatos: Candidato[],
  contratos: ContratoFormalizacion[],
  diasRetencion: number = DIAS_RETENCION_CANDIDATOS_DEFECTO,
  ahoraMs: number = Date.now()
): ResultadoClasificacionRetencion {
  const diasValidos =
    Number.isFinite(diasRetencion) && diasRetencion >= 30
      ? Math.round(diasRetencion)
      : DIAS_RETENCION_CANDIDATOS_DEFECTO;

  const candidatoIdsConContrato = new Set<string>();
  const emailsConContrato = new Set<string>();
  for (const c of contratos || []) {
    if (c.candidatoId) candidatoIdsConContrato.add(c.candidatoId);
    if (c.candidatoEmail) emailsConContrato.add(c.candidatoEmail.trim().toLowerCase());
  }

  const vencidos: CandidatoClasificadoRetencion[] = [];
  const enPlazo: CandidatoClasificadoRetencion[] = [];
  const protegidosPorContrato: Candidato[] = [];

  for (const cand of candidatos || []) {
    if (cand.estado !== 'no_seleccionado') continue;

    const emailNorm = (cand.email || '').trim().toLowerCase();
    const tieneContrato =
      candidatoIdsConContrato.has(cand.id) ||
      (emailNorm !== '' && emailsConContrato.has(emailNorm));

    if (tieneContrato) {
      protegidosPorContrato.push(cand);
      continue;
    }

    const ms = parsearFechaMs(cand.fechaCreacion);
    if (ms === null) {
      // Sin fecha fiable: conservar en plazo para evitar borrados accidentales.
      enPlazo.push({
        candidato: cand,
        diasTranscurridos: 0,
        fechaReferencia: cand.fechaCreacion || 'Sin fecha',
      });
      continue;
    }

    const diasTranscurridos = Math.max(0, Math.floor((ahoraMs - ms) / 86_400_000));
    const entry: CandidatoClasificadoRetencion = {
      candidato: cand,
      diasTranscurridos,
      fechaReferencia: cand.fechaCreacion,
    };

    if (diasTranscurridos >= diasValidos) {
      vencidos.push(entry);
    } else {
      enPlazo.push(entry);
    }
  }

  vencidos.sort((a, b) => b.diasTranscurridos - a.diasTranscurridos);
  enPlazo.sort((a, b) => b.diasTranscurridos - a.diasTranscurridos);

  return {
    diasRetencion: diasValidos,
    vencidos,
    enPlazo,
    protegidosPorContrato,
  };
}

/**
 * Encuentra documentos relacionados con un candidato para borrado coordinado.
 */
export function encontrarRelacionesCandidato(
  candidato: Candidato,
  solicitudes: SolicitudAlquiler[] = [],
  solicitudesDoc: SolicitudDocumentacion[] = [],
  invitaciones: InvitacionVisita[] = [],
  solicitudesSeguro: SolicitudSeguroImpago[] = []
): RelacionesCandidato {
  const emailNorm = (candidato.email || '').trim().toLowerCase();

  const solicitudesIds = solicitudes
    .filter(
      (s) =>
        s.candidatoId === candidato.id ||
        (emailNorm !== '' && (s.candidatoEmail || '').trim().toLowerCase() === emailNorm && s.inmuebleId === candidato.inmuebleId)
    )
    .map((s) => s.id);

  const solicitudesDocIds = solicitudesDoc
    .filter((s) => s.candidatoId === candidato.id)
    .map((s) => s.id);

  const invitacionesIds = invitaciones
    .filter((inv) => inv.candidateId === candidato.id)
    .map((inv) => inv.id);

  const solicitudesSeguroIds = solicitudesSeguro
    .filter((seg) => seg.candidatoId === candidato.id)
    .map((seg) => seg.id);

  return {
    solicitudesIds,
    solicitudesDocIds,
    invitacionesIds,
    solicitudesSeguroIds,
  };
}

/**
 * Elimina recursivamente campos binarios pesados (`base64Data`) y secretos
 * antes de generar una exportación JSON legible para el titular de los datos.
 */
function limpiarParaExportacion(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(limpiarParaExportacion);
  if (valor && typeof valor === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
      if (k === 'passwordHash' || k === 'base64Data' || k === 'secret' || k === 'token') continue;
      out[k] = limpiarParaExportacion(v);
    }
    return out;
  }
  return valor;
}

export interface ExtrasExportacionRGPD {
  contratos?: unknown[];
  incidencias?: unknown[];
  mensajes?: unknown[];
  lecturas?: unknown[];
  suministros?: unknown[];
  inmuebles?: unknown[];
  candidatos?: unknown[];
  polizas?: unknown[];
}

/**
 * Genera el paquete JSON de portabilidad/acceso RGPD para el usuario en sesión.
 */
export function construirPaqueteExportacionRGPD(
  usuario: UsuarioApp,
  extras: ExtrasExportacionRGPD = {}
): Record<string, unknown> {
  return {
    exportadoEn: new Date().toISOString(),
    normativa: 'RGPD (UE) 2016/679 · LOPDGDD',
    politicaPrivacidad: {
      versionActual: VERSION_POLITICA_PRIVACIDAD,
      aceptada: usuario.privacidadAceptada === true,
      versionAceptada: usuario.privacidadVersion ?? null,
      aceptadaEn: usuario.privacidadAceptadaEn ?? null,
    },
    cuenta: limpiarParaExportacion({
      id: usuario.id,
      nombre: usuario.nombre,
      apellidos: usuario.apellidos ?? null,
      email: usuario.email,
      telefono: usuario.telefono ?? null,
      tipoPerfil: usuario.tipoPerfil,
      estado: usuario.estado,
      createdAt: usuario.createdAt,
      updatedAt: usuario.updatedAt,
      lastLoginAt: usuario.lastLoginAt ?? null,
      contratoIds: usuario.contratoIds ?? [],
      habitacionIdentificador: usuario.habitacionIdentificador ?? null,
      solicitudBorradoRGPD: usuario.solicitudBorradoRGPD ?? null,
    }),
    datosVinculados: limpiarParaExportacion({
      ...(extras.contratos ? { contratos: extras.contratos } : {}),
      ...(extras.incidencias ? { incidencias: extras.incidencias } : {}),
      ...(extras.mensajes ? { mensajes: extras.mensajes } : {}),
      ...(extras.lecturas ? { lecturasSuministros: extras.lecturas } : {}),
      ...(extras.suministros ? { suministros: extras.suministros } : {}),
      ...(extras.inmuebles ? { inmuebles: extras.inmuebles } : {}),
      ...(extras.candidatos ? { candidatos: extras.candidatos } : {}),
      ...(extras.polizas ? { polizas: extras.polizas } : {}),
    }),
  };
}

/**
 * Dispara la descarga de un objeto JSON en el navegador del usuario.
 */
export function descargarJsonArchivo(datos: unknown, nombreArchivo: string): void {
  const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
