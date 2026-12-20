/**
 * Tarjeta reutilizable de derechos de privacidad (RGPD · Fase 2):
 *  - Consulta de política vigente y fecha/versión de aceptación
 *  - Descarga en JSON de los datos propios (acceso / portabilidad)
 *  - Solicitud y cancelación de supresión / baja de cuenta
 */
import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { SolicitudBorradoRGPD, UsuarioApp } from '../../types';
import {
  VERSION_POLITICA_PRIVACIDAD,
  type PerfilPrivacidad,
} from '../../privacidad/politicaPrivacidad';
import {
  construirPaqueteExportacionRGPD,
  descargarJsonArchivo,
  type ExtrasExportacionRGPD,
} from '../../privacidad/retencionRGPD';
import {
  cancelarSolicitudBorradoRGPDUsuario,
  solicitarBorradoRGPDUsuario,
} from '../../lib/privacidadFirestore';
import { PoliticaPrivacidadModal } from './PoliticaPrivacidadModal';

interface Props {
  usuario: UsuarioApp;
  perfil: PerfilPrivacidad;
  extrasExportacion?: ExtrasExportacionRGPD;
  onSolicitudActualizada?: (solicitud: SolicitudBorradoRGPD) => void;
  compacto?: boolean;
}

export const DerechosPrivacidadCard: React.FC<Props> = ({
  usuario,
  perfil,
  extrasExportacion,
  onSolicitudActualizada,
  compacto = false,
}) => {
  const [mostrarPolitica, setMostrarPolitica] = useState(false);
  const [mostrarConfirmacionBaja, setMostrarConfirmacionBaja] = useState(false);
  const [motivoBaja, setMotivoBaja] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [solicitudLocal, setSolicitudLocal] = useState<SolicitudBorradoRGPD | undefined>(
    usuario.solicitudBorradoRGPD
  );
  const [mensajeOk, setMensajeOk] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const solicitudActual = solicitudLocal ?? usuario.solicitudBorradoRGPD;
  const bajaPendiente = solicitudActual?.estado === 'PENDIENTE';

  const handleDescargarMisDatos = () => {
    setErrorMsg('');
    setMensajeOk('');
    try {
      const paquete = construirPaqueteExportacionRGPD(usuario, extrasExportacion);
      const fecha = new Date().toISOString().slice(0, 10);
      descargarJsonArchivo(paquete, `mis_datos_rgpd_${fecha}.json`);
      setMensajeOk('Archivo descargado con tus datos personales y registros vinculados.');
    } catch {
      setErrorMsg('No se pudo generar el archivo de descarga. Inténtalo de nuevo.');
    }
  };

  const handleSolicitarBaja = async () => {
    setGuardando(true);
    setErrorMsg('');
    setMensajeOk('');
    try {
      const solicitud = await solicitarBorradoRGPDUsuario(usuario.id, motivoBaja);
      setSolicitudLocal(solicitud);
      onSolicitudActualizada?.(solicitud);
      setMostrarConfirmacionBaja(false);
      setMotivoBaja('');
      setMensajeOk(
        'Solicitud de supresión registrada. Administración revisará tu cuenta y te confirmará la baja.'
      );
    } catch {
      setErrorMsg('No se pudo registrar la solicitud. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const handleCancelarBaja = async () => {
    setGuardando(true);
    setErrorMsg('');
    setMensajeOk('');
    try {
      const solicitud = await cancelarSolicitudBorradoRGPDUsuario(usuario.id);
      setSolicitudLocal(solicitud);
      onSolicitudActualizada?.(solicitud);
      setMensajeOk('Solicitud de eliminación cancelada.');
    } catch {
      setErrorMsg('No se pudo cancelar la solicitud. Inténtalo de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const fechaAceptacion = usuario.privacidadAceptadaEn
    ? new Date(usuario.privacidadAceptadaEn).toLocaleDateString('es-ES')
    : null;

  return (
    <section
      className={`bg-white rounded-2xl border border-slate-200 shadow-sm ${
        compacto ? 'p-4 space-y-3' : 'p-6 space-y-4'
      }`}
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className={`font-bold text-slate-900 ${compacto ? 'text-sm' : 'text-base'}`}>
              Tus datos y privacidad (RGPD)
            </h3>
            <p className="text-[11px] text-slate-500">
              {fechaAceptacion
                ? `Política aceptada (${usuario.privacidadVersion || VERSION_POLITICA_PRIVACIDAD}) el ${fechaAceptacion}.`
                : `Versión vigente: ${VERSION_POLITICA_PRIVACIDAD}.`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMostrarPolitica(true)}
          className="px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          <FileText className="w-3.5 h-3.5" />
          Ver política
        </button>
      </div>

      {mensajeOk && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{mensajeOk}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {bajaPendiente && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Solicitud de eliminación pendiente de revisión</p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Enviada el{' '}
                {solicitudActual?.solicitadaEn
                  ? new Date(solicitudActual.solicitadaEn).toLocaleDateString('es-ES')
                  : '—'}
                {solicitudActual?.motivo ? ` · Motivo: "${solicitudActual.motivo}"` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={guardando}
            onClick={handleCancelarBaja}
            className="px-3 py-1.5 bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
          >
            {guardando ? 'Cancelando...' : 'Cancelar solicitud'}
          </button>
        </div>
      )}

      <div className={`flex flex-wrap gap-2 ${compacto ? 'flex-col' : 'flex-row'}`}>
        <button
          type="button"
          onClick={handleDescargarMisDatos}
          className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Download className="w-4 h-4" />
          Descargar mis datos (JSON)
        </button>

        {!bajaPendiente && !mostrarConfirmacionBaja && (
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setMensajeOk('');
              setMostrarConfirmacionBaja(true);
            }}
            className="px-4 py-2.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Solicitar eliminación de datos
          </button>
        )}
      </div>

      {mostrarConfirmacionBaja && (
        <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200 space-y-3 text-xs text-slate-700">
          <p className="font-bold text-rose-900 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            ¿Confirmar solicitud de supresión de datos?
          </p>
          <p className="leading-relaxed text-[11px] text-slate-700">
            Se registrará tu solicitud para dar de baja tu acceso y eliminar tus datos personales.
            Por obligación legal en España, los contratos, recibos, facturas e información fiscal
            deben conservarse bloqueados durante 4 a 6 años.
          </p>
          <div>
            <label htmlFor={`motivo-baja-${usuario.id}`} className="block text-[11px] font-semibold text-slate-700 mb-1">
              Motivo (opcional)
            </label>
            <textarea
              id={`motivo-baja-${usuario.id}`}
              rows={2}
              value={motivoBaja}
              onChange={(e) => setMotivoBaja(e.target.value)}
              maxLength={400}
              placeholder="Ej. Ya no utilizo la aplicación / fin de contrato"
              className="w-full px-3 py-2 text-xs bg-white border border-rose-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-400"
            />
          </div>
          <div className="flex flex-wrap gap-2 justify-end">
            <button
              type="button"
              disabled={guardando}
              onClick={() => {
                setMostrarConfirmacionBaja(false);
                setMotivoBaja('');
              }}
              className="px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={guardando}
              onClick={handleSolicitarBaja}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {guardando && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Enviar solicitud de baja
            </button>
          </div>
        </div>
      )}

      <p className="text-[11px] text-slate-500 leading-relaxed">
        Derechos de acceso, rectificación, supresión y portabilidad conforme al RGPD.
      </p>

      <PoliticaPrivacidadModal
        isOpen={mostrarPolitica}
        onClose={() => setMostrarPolitica(false)}
        perfil={perfil}
      />
    </section>
  );
};
