/** BLOQUE E — Inicio del portal: vivienda, avisos automáticos, renta del mes y accesos rápidos. */
import React, { useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  FileText,
  Mail,
  Wrench,
  Zap,
} from 'lucide-react';
import type { ContratoFormalizacion, Incidencia, Inmueble, Suministro, UsuarioApp } from '../../types';
import { resumirAvisosContrato } from '../../utils/avisosInquilinoEngine';

interface Props {
  usuario: UsuarioApp;
  contrato: ContratoFormalizacion;
  inmueble: Inmueble | null;
  incidencias: Incidencia[];
  mensajesNoLeidos: number;
  suministros: Suministro[];
  ir: (pantalla: 'recibos' | 'incidencias' | 'suministros' | 'mensajes' | 'contrato') => void;
}

export const PortalInicio: React.FC<Props> = ({
  usuario, contrato, inmueble, incidencias, mensajesNoLeidos, suministros, ir,
}) => {
  const periodoActual = useMemo(() => {
    const f = new Date();
    return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const avisos = useMemo(() => resumirAvisosContrato(contrato), [contrato]);
  const cobroMes = (contrato.registroCobros || []).find((c) => c.periodoMesAnio === periodoActual);
  const abiertas = incidencias.filter((i) => i.estado !== 'CERRADA' && i.estado !== 'RESUELTA').length;
  const foto = inmueble?.imagenUrl || inmueble?.images?.[0]?.downloadURL;
  const nombre = (usuario.nombre || 'Inquilino').split(' ')[0];

  const pagado = cobroMes && (cobroMes.estado === 'RECIBIDO' || cobroMes.estado === 'VERIFICADO');

  return (
    <div className="space-y-4">
      {/* Aviso prioritario: pago fuera de plazo */}
      {avisos.pago.tipo === 'RETRASADO' && (
        <section className="bg-rose-50 border border-rose-300 rounded-2xl p-4 shadow-sm space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-rose-950">{avisos.pago.titulo}</h3>
              <p className="text-xs text-rose-900 leading-relaxed">{avisos.pago.detalle}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => ir('recibos')}
              className="flex-1 py-2 px-3 bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
            >
              Ver recibos y justificante
            </button>
            <button
              type="button"
              onClick={() => ir('mensajes')}
              className="py-2 px-3 bg-white hover:bg-rose-100 text-rose-900 border border-rose-200 text-xs font-bold rounded-xl cursor-pointer transition-colors"
            >
              Escribir
            </button>
          </div>
        </section>
      )}

      {/* Aviso suave: recibo pendiente dentro de plazo */}
      {avisos.pago.tipo === 'PENDIENTE_EN_PLAZO' && (
        <section className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="flex-1 space-y-1">
            <p className="text-xs font-extrabold text-amber-950">{avisos.pago.titulo}</p>
            <p className="text-[11px] text-amber-900 leading-snug">{avisos.pago.detalle}</p>
            <button
              type="button"
              onClick={() => ir('recibos')}
              className="text-[11px] font-bold text-amber-900 underline cursor-pointer"
            >
              Ir a recibos y datos de pago →
            </button>
          </div>
        </section>
      )}

      {/* Aviso de renovación / revisión anual de renta con explicación legal */}
      {avisos.renovacion && (
        <section className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 shadow-sm space-y-2.5">
          <div className="flex items-start gap-2.5">
            <CalendarClock className="w-5 h-5 text-indigo-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                {avisos.renovacion.tipoEvento === 'FIN_CONTRATO'
                  ? `Próxima renovación (${avisos.renovacion.diasRestantes} días)`
                  : `Próxima revisión anual (${avisos.renovacion.diasRestantes} días)`}
              </p>
              <h3 className="text-sm font-extrabold text-indigo-950">
                Cuota orientativa: {avisos.renovacion.nuevaRentaOrientativa.toFixed(2)} €/mes
                <span className="ml-1.5 text-xs font-bold text-indigo-700">
                  (+{avisos.renovacion.porcentajeAplicadoPct.toFixed(2)}%)
                </span>
              </h3>
              <p className="text-[11px] text-indigo-900">
                Renta actual: <strong>{avisos.renovacion.rentaActual.toFixed(2)} €</strong> · Variación orientativa:{' '}
                <strong>+{avisos.renovacion.incrementoMensualEur.toFixed(2)} €/mes</strong>
              </p>
              <p className="text-xs text-slate-700 bg-white/80 border border-indigo-100 rounded-xl p-2.5 leading-relaxed">
                {avisos.renovacion.explicacionMotivo}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => ir('mensajes')}
            className="w-full py-2 px-3 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
          >
            Consultar o confirmar con el propietario
          </button>
        </section>
      )}

      {/* Tarjeta vivienda */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {foto && <img src={foto} alt="Mi vivienda" className="w-full h-36 object-cover" />}
        <div className="p-4">
          <p className="text-xs text-slate-500 font-medium">Hola, {nombre}</p>
          <h2 className="text-base font-extrabold leading-snug">{contrato.inmuebleDireccion}</h2>
          <p className="text-xs text-slate-500">
            {contrato.inmuebleCiudad}
            {contrato.modalidadAlquiler === 'habitaciones' && contrato.habitacionIdentificador
              ? ` · Habitación ${contrato.habitacionIdentificador}`
              : ''}
          </p>
          <div className="mt-3 flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2.5">
            <div>
              <p className="text-[11px] uppercase tracking-wide text-slate-500 font-bold">Renta mensual</p>
              <p className="text-xl font-black text-indigo-800">{contrato.rentaMensual.toFixed(2)} €</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wide text-slate-500 font-bold">Este mes</p>
              {cobroMes ? (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full ${
                    pagado
                      ? 'bg-emerald-100 text-emerald-800'
                      : avisos.pago.tipo === 'RETRASADO'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {pagado ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                  {pagado ? 'Pagado' : avisos.pago.tipo === 'RETRASADO' ? 'Retrasado' : 'Pendiente'}
                </span>
              ) : (
                <span className="text-xs text-slate-400 font-medium">Sin recibo generado</span>
              )}
            </div>
          </div>
          <button
            onClick={() => ir('recibos')}
            className="mt-3 w-full flex items-center justify-center gap-1 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-bold rounded-xl cursor-pointer"
          >
            Ver recibos y cómo pagar <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Avisos de averías y mensajes */}
      {(abiertas > 0 || mensajesNoLeidos > 0) && (
        <section className="space-y-2">
          {abiertas > 0 && (
            <button
              onClick={() => ir('incidencias')}
              className="w-full flex items-center gap-3 p-3 bg-amber-50 border border-amber-200 rounded-2xl text-left cursor-pointer"
            >
              <Wrench className="w-5 h-5 text-amber-700 shrink-0" />
              <span className="text-xs font-bold text-amber-900">
                Tienes {abiertas} {abiertas === 1 ? 'avería abierta' : 'averías abiertas'} en seguimiento
              </span>
            </button>
          )}
          {mensajesNoLeidos > 0 && (
            <button
              onClick={() => ir('mensajes')}
              className="w-full flex items-center gap-3 p-3 bg-indigo-50 border border-indigo-200 rounded-2xl text-left cursor-pointer"
            >
              <Mail className="w-5 h-5 text-indigo-700 shrink-0" />
              <span className="text-xs font-bold text-indigo-900">
                {mensajesNoLeidos} {mensajesNoLeidos === 1 ? 'mensaje nuevo' : 'mensajes nuevos'} de tu propietario
              </span>
            </button>
          )}
        </section>
      )}

      {/* Accesos rápidos */}
      <section className="grid grid-cols-2 gap-2">
        {(
          [
            { id: 'incidencias', icono: Wrench, titulo: 'Notificar avería', desc: 'Con fotos e IA' },
            { id: 'mensajes', icono: Mail, titulo: 'Mensajes', desc: 'Habla con el propietario' },
            { id: 'suministros', icono: Zap, titulo: 'Dar lectura', desc: `${suministros.length} suministros` },
            { id: 'contrato', icono: FileText, titulo: 'Mi contrato', desc: 'Condiciones y fianza' },
          ] as const
        ).map((a) => (
          <button
            key={a.id}
            onClick={() => ir(a.id)}
            className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm text-left cursor-pointer active:scale-[0.98] transition-transform"
          >
            <a.icono className="w-6 h-6 text-indigo-700" />
            <span className="block mt-2 text-sm font-bold">{a.titulo}</span>
            <span className="block text-xs text-slate-500">{a.desc}</span>
          </button>
        ))}
      </section>
    </div>
  );
};
