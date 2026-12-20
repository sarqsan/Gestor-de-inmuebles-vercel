import React from 'react';
import { Search, SlidersHorizontal, Star } from 'lucide-react';
import {
  ACCIONES_BUSCADOR_PROPIETARIO,
  MAX_FAVORITOS_PROPIETARIO,
  type AccionBuscadorDef,
} from '../../navegacion/hubsPropietario';

interface FavoritosPropietarioBarProps {
  favoritosIds: readonly string[];
  onOpenBuscador: (modoPersonalizar?: boolean) => void;
  onEjecutarAccion: (accion: AccionBuscadorDef) => void;
}

export const FavoritosPropietarioBar: React.FC<FavoritosPropietarioBarProps> = ({
  favoritosIds,
  onOpenBuscador,
  onEjecutarAccion,
}) => {
  const favoritos = favoritosIds
    .map((id) => ACCIONES_BUSCADOR_PROPIETARIO.find((a) => a.id === id))
    .filter((a): a is AccionBuscadorDef => Boolean(a))
    .slice(0, MAX_FAVORITOS_PROPIETARIO);

  return (
    <div
      className="rounded-2xl border p-3.5 sm:p-4 space-y-3"
      style={{
        backgroundColor: 'var(--app-surface)',
        borderColor: 'var(--app-border)',
      }}
    >
      {/* Barra principal «¿Qué quieres hacer?» */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <button
          type="button"
          onClick={() => onOpenBuscador(false)}
          className="flex-1 flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors hover:border-blue-400 cursor-pointer"
          style={{
            backgroundColor: 'var(--app-bg)',
            borderColor: 'var(--app-border)',
            color: 'var(--app-muted)',
          }}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Search className="w-4 h-4 shrink-0 text-blue-500" />
            <span className="text-sm truncate">
              ¿Qué quieres hacer? Ej: subir renta, IBI, contrato antiguo…
            </span>
          </span>
          <kbd
            className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded border shrink-0 opacity-75"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-border)',
            }}
          >
            Ctrl+K
          </kbd>
        </button>

        <button
          type="button"
          onClick={() => onOpenBuscador(true)}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors hover:border-amber-400 cursor-pointer shrink-0"
          style={{
            backgroundColor: 'var(--app-surface)',
            borderColor: 'var(--app-border)',
            color: 'var(--app-text)',
          }}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500" />
          <span>Personalizar ({favoritos.length}/{MAX_FAVORITOS_PROPIETARIO})</span>
        </button>
      </div>

      {/* Accesos favoritos elegidos por el usuario */}
      {favoritos.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider opacity-70" style={{ color: 'var(--app-muted)' }}>
            <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
            <span>Mis accesos favoritos</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {favoritos.map((accion) => {
              const Icon = accion.icono;
              return (
                <button
                  key={accion.id}
                  type="button"
                  onClick={() => onEjecutarAccion(accion)}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all hover:border-blue-400 hover:shadow-xs cursor-pointer"
                  style={{
                    backgroundColor: 'var(--app-bg)',
                    borderColor: 'var(--app-border)',
                    color: 'var(--app-text)',
                  }}
                  title={accion.descripcion}
                >
                  <span className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${accion.colorIcono}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span>{accion.titulo}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs" style={{ color: 'var(--app-muted)' }}>
          <span className="flex items-center gap-1.5">
            <Star className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>Aún no has fijado tus accesos favoritos. Elige hasta {MAX_FAVORITOS_PROPIETARIO} acciones que uses a menudo.</span>
          </span>
          <button
            type="button"
            onClick={() => onOpenBuscador(true)}
            className="text-blue-500 hover:underline font-semibold cursor-pointer shrink-0"
          >
            Elegir mis accesos →
          </button>
        </div>
      )}
    </div>
  );
};
