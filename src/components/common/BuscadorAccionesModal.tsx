import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  FileText,
  Home,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import type { ContratoFormalizacion, Inmueble, SectionType } from '../../types';
import {
  ACCIONES_BUSCADOR_PROPIETARIO,
  MAX_FAVORITOS_PROPIETARIO,
  buscarAccionesPropietario,
  type AccionBuscadorDef,
} from '../../navegacion/hubsPropietario';
import { useDialogoAccesible } from '../../accesibilidad/dialogo';

interface BuscadorAccionesModalProps {
  abierto: boolean;
  modoPersonalizarInicial?: boolean;
  onCerrar: () => void;
  inmuebles: Inmueble[];
  contratos: ContratoFormalizacion[];
  favoritosIds: readonly string[];
  recientesIds: readonly string[];
  onToggleFavorito: (accionId: string) => void;
  onEjecutarAccion: (accion: AccionBuscadorDef) => void;
  onIrASeccion: (section: SectionType) => void;
}

function normalizar(s?: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

type ItemSeleccionable =
  | { tipo: 'accion'; key: string; accion: AccionBuscadorDef }
  | { tipo: 'inmueble'; key: string; inmueble: Inmueble }
  | { tipo: 'contrato'; key: string; contrato: ContratoFormalizacion };

export const BuscadorAccionesModal: React.FC<BuscadorAccionesModalProps> = ({
  abierto,
  modoPersonalizarInicial = false,
  onCerrar,
  inmuebles,
  contratos,
  favoritosIds,
  recientesIds,
  onToggleFavorito,
  onEjecutarAccion,
  onIrASeccion,
}) => {
  const [consulta, setConsulta] = useState('');
  const [modoPersonalizar, setModoPersonalizar] = useState(modoPersonalizarInicial);
  const [indiceActivo, setIndiceActivo] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const { refDialogo, propsDialogo } = useDialogoAccesible(
    { abierto, onCerrar },
    'Buscador de acciones y accesos favoritos'
  );

  useEffect(() => {
    if (abierto) {
      setConsulta('');
      setModoPersonalizar(modoPersonalizarInicial);
      setIndiceActivo(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [abierto, modoPersonalizarInicial]);

  const favoritosSet = useMemo(() => new Set(favoritosIds), [favoritosIds]);
  const limiteAlcanzado = favoritosIds.length >= MAX_FAVORITOS_PROPIETARIO;

  const accionesFavoritas = useMemo(
    () =>
      favoritosIds
        .map((id) => ACCIONES_BUSCADOR_PROPIETARIO.find((a) => a.id === id))
        .filter((a): a is AccionBuscadorDef => Boolean(a))
        .slice(0, MAX_FAVORITOS_PROPIETARIO),
    [favoritosIds]
  );

  const accionesRecientes = useMemo(
    () =>
      recientesIds
        .map((id) => ACCIONES_BUSCADOR_PROPIETARIO.find((a) => a.id === id))
        .filter((a): a is AccionBuscadorDef => Boolean(a))
        .slice(0, 4),
    [recientesIds]
  );

  const qNorm = normalizar(consulta);

  const accionesFiltradas = useMemo(() => {
    if (!qNorm) return [];
    return buscarAccionesPropietario(consulta).slice(0, 8);
  }, [consulta, qNorm]);

  const inmueblesCoincidentes = useMemo(() => {
    if (qNorm.length < 2) return [];
    return inmuebles
      .filter((i) => {
        const campos = [i.alias, i.direccion, i.ciudad, i.referenciaCatastral, i.codigoPostal];
        return campos.some((c) => normalizar(c).includes(qNorm));
      })
      .slice(0, 4);
  }, [inmuebles, qNorm]);

  const contratosCoincidentes = useMemo(() => {
    if (qNorm.length < 2) return [];
    return contratos
      .filter((c) => {
        const campos = [
          c.inquilinoNombre,
          c.inquilinoDni,
          c.arrendatarioNombre,
          c.arrendatarioDni,
          c.inmuebleDireccion,
        ];
        return campos.some((f) => normalizar(f).includes(qNorm));
      })
      .slice(0, 4);
  }, [contratos, qNorm]);

  const itemsNavegables = useMemo<ItemSeleccionable[]>(() => {
    if (modoPersonalizar) return [];
    if (qNorm) {
      return [
        ...accionesFiltradas.map((accion) => ({ tipo: 'accion' as const, key: `a:${accion.id}`, accion })),
        ...inmueblesCoincidentes.map((inmueble) => ({ tipo: 'inmueble' as const, key: `i:${inmueble.id}`, inmueble })),
        ...contratosCoincidentes.map((contrato) => ({ tipo: 'contrato' as const, key: `c:${contrato.id}`, contrato })),
      ];
    }
    const lista: ItemSeleccionable[] = [];
    for (const accion of accionesFavoritas) {
      lista.push({ tipo: 'accion', key: `fav:${accion.id}`, accion });
    }
    for (const accion of accionesRecientes) {
      if (!favoritosSet.has(accion.id)) {
        lista.push({ tipo: 'accion', key: `rec:${accion.id}`, accion });
      }
    }
    return lista;
  }, [
    modoPersonalizar,
    qNorm,
    accionesFiltradas,
    inmueblesCoincidentes,
    contratosCoincidentes,
    accionesFavoritas,
    accionesRecientes,
    favoritosSet,
  ]);

  useEffect(() => {
    setIndiceActivo(0);
  }, [consulta, modoPersonalizar]);

  const activarItem = (item: ItemSeleccionable) => {
    if (item.tipo === 'accion') {
      onEjecutarAccion(item.accion);
    } else if (item.tipo === 'inmueble') {
      onIrASeccion('inmuebles');
    } else {
      onIrASeccion('formalizacion');
    }
    onCerrar();
  };

  const manejarKeyDown = (e: React.KeyboardEvent) => {
    if (modoPersonalizar || itemsNavegables.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndiceActivo((prev) => (prev + 1) % itemsNavegables.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndiceActivo((prev) => (prev - 1 + itemsNavegables.length) % itemsNavegables.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = itemsNavegables[indiceActivo];
      if (target) activarItem(target);
    }
  };

  if (!abierto) return null;

  const renderBotonEstrella = (accionId: string) => {
    const esFav = favoritosSet.has(accionId);
    const bloqueado = !esFav && limiteAlcanzado;
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!bloqueado) onToggleFavorito(accionId);
        }}
        disabled={bloqueado}
        title={
          esFav
            ? 'Quitar de mis accesos favoritos'
            : bloqueado
            ? `Máximo ${MAX_FAVORITOS_PROPIETARIO} favoritos alcanzado`
            : 'Fijar en mis accesos favoritos'
        }
        aria-label={esFav ? 'Quitar de favoritos' : 'Fijar en favoritos'}
        className={`p-1.5 rounded-lg transition-colors shrink-0 ${
          esFav
            ? 'text-amber-500 hover:bg-amber-50 cursor-pointer'
            : bloqueado
            ? 'text-slate-200 cursor-not-allowed'
            : 'text-slate-300 hover:text-amber-500 hover:bg-slate-100 cursor-pointer'
        }`}
      >
        <Star className={`w-4 h-4 ${esFav ? 'fill-amber-400' : ''}`} />
      </button>
    );
  };

  const renderFilaAccion = (accion: AccionBuscadorDef, selected: boolean, onClick: () => void) => {
    const Icon = accion.icono;
    return (
      <div
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors cursor-pointer ${
          selected ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-slate-50'
        }`}
        onClick={onClick}
        role="button"
        tabIndex={-1}
      >
        <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${accion.colorIcono}`}>
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-semibold truncate ${selected ? 'text-blue-900' : 'text-slate-900'}`}>
            {accion.titulo}
          </p>
          <p className="text-xs text-slate-500 truncate">{accion.rutaLabel}</p>
        </div>
        {renderBotonEstrella(accion.id)}
        <ArrowRight className={`w-4 h-4 shrink-0 ${selected ? 'text-blue-600' : 'text-slate-300'}`} />
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 backdrop-blur-[2px] p-3 sm:pt-16"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <div
        ref={refDialogo}
        {...propsDialogo}
        className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[82vh] animate-fadeIn"
        onKeyDown={manejarKeyDown}
      >
        {/* Barra superior de búsqueda */}
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200/80">
          <Search className="w-5 h-5 text-blue-600 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={consulta}
            onChange={(e) => {
              setConsulta(e.target.value);
              if (modoPersonalizar && e.target.value.trim().length > 0) {
                setModoPersonalizar(false);
              }
            }}
            placeholder="¿Qué quieres hacer? Ej: subir renta, IBI, contrato antiguo…"
            className="flex-1 bg-transparent text-sm sm:text-base text-slate-900 placeholder:text-slate-400 outline-none"
          />
          {consulta && (
            <button
              type="button"
              onClick={() => setConsulta('')}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Limpiar búsqueda"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setModoPersonalizar((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
              modoPersonalizar
                ? 'bg-amber-50 text-amber-800 border-amber-300'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{modoPersonalizar ? 'Listo' : 'Personalizar'}</span>
          </button>
          <button
            type="button"
            onClick={onCerrar}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Cerrar buscador"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cuerpo */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4">
          {/* MODO PERSONALIZAR FAVORITOS */}
          {modoPersonalizar ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-1">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Elige tus accesos favoritos ({favoritosIds.length}/{MAX_FAVORITOS_PROPIETARIO})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Marca las acciones que más usas para tenerlas siempre a un clic en tu Panel Principal.
                  </p>
                </div>
                {limiteAlcanzado && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                    Límite {MAX_FAVORITOS_PROPIETARIO}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ACCIONES_BUSCADOR_PROPIETARIO.map((accion) => {
                  const Icon = accion.icono;
                  const activo = favoritosSet.has(accion.id);
                  const bloqueado = !activo && limiteAlcanzado;
                  return (
                    <button
                      key={accion.id}
                      type="button"
                      disabled={bloqueado}
                      onClick={() => onToggleFavorito(accion.id)}
                      className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                        activo
                          ? 'bg-amber-50/70 border-amber-300 text-slate-900 cursor-pointer'
                          : bloqueado
                          ? 'bg-slate-50 border-slate-100 text-slate-400 opacity-60 cursor-not-allowed'
                          : 'bg-white border-slate-200 hover:border-blue-300 text-slate-800 cursor-pointer'
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${accion.colorIcono}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate">{accion.titulo}</p>
                        <p className="text-[11px] text-slate-500 truncate">{accion.rutaLabel}</p>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          activo ? 'bg-amber-500 border-amber-500 text-white' : 'border-slate-300 bg-white'
                        }`}
                      >
                        {activo && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : qNorm ? (
            /* RESULTADOS DE BÚSQUEDA */
            <div className="space-y-4">
              {accionesFiltradas.length > 0 && (
                <div className="space-y-1">
                  <h3 className="px-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Acciones ({accionesFiltradas.length})
                  </h3>
                  {accionesFiltradas.map((accion, idx) => (
                    <React.Fragment key={accion.id}>
                      {renderFilaAccion(accion, idx === indiceActivo, () => {
                        onEjecutarAccion(accion);
                        onCerrar();
                      })}
                    </React.Fragment>
                  ))}
                </div>
              )}

              {inmueblesCoincidentes.length > 0 && (
                <div className="space-y-1">
                  <h3 className="px-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Tus viviendas ({inmueblesCoincidentes.length})
                  </h3>
                  {inmueblesCoincidentes.map((inm, i) => {
                    const globalIdx = accionesFiltradas.length + i;
                    const selected = globalIdx === indiceActivo;
                    return (
                      <button
                        key={inm.id}
                        type="button"
                        onClick={() => {
                          onIrASeccion('inmuebles');
                          onCerrar();
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                          selected ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-xl border bg-emerald-50 text-emerald-700 border-emerald-200 flex items-center justify-center shrink-0">
                          <Home className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {inm.alias || inm.direccion}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {[inm.direccion, inm.ciudad].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-300 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}

              {contratosCoincidentes.length > 0 && (
                <div className="space-y-1">
                  <h3 className="px-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Inquilinos y contratos ({contratosCoincidentes.length})
                  </h3>
                  {contratosCoincidentes.map((c, i) => {
                    const globalIdx = accionesFiltradas.length + inmueblesCoincidentes.length + i;
                    const selected = globalIdx === indiceActivo;
                    const nombre = c.inquilinoNombre || c.arrendatarioNombre || 'Inquilino';
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onIrASeccion('formalizacion');
                          onCerrar();
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                          selected ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-xl border bg-purple-50 text-purple-700 border-purple-200 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 truncate">{nombre}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {[c.inmuebleDireccion, c.esVigente === false ? 'Anterior' : 'En vigor'].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-300 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}

              {accionesFiltradas.length === 0 &&
                inmueblesCoincidentes.length === 0 &&
                contratosCoincidentes.length === 0 && (
                  <div className="py-10 text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-700">
                      No encontramos coincidencias para «{consulta}»
                    </p>
                    <p className="text-xs text-slate-500">
                      Prueba con palabras como: <span className="font-medium">ipc, ibi, contrato antiguo, hacienda, avería, luz</span>.
                    </p>
                  </div>
                )}
            </div>
          ) : (
            /* ESTADO INICIAL: FAVORITOS + RECIENTES */
            <div className="space-y-5">
              {/* Mis accesos favoritos */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-2">
                  <h3 className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                    <span>Mis accesos favoritos</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setModoPersonalizar(true)}
                    className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    {accionesFavoritas.length > 0 ? 'Editar' : 'Elegir accesos'}
                  </button>
                </div>

                {accionesFavoritas.length > 0 ? (
                  <div className="space-y-1">
                    {accionesFavoritas.map((accion, idx) => (
                      <React.Fragment key={accion.id}>
                        {renderFilaAccion(accion, idx === indiceActivo, () => {
                          onEjecutarAccion(accion);
                          onCerrar();
                        })}
                      </React.Fragment>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-5 text-center space-y-2.5">
                    <p className="text-sm font-medium text-slate-700">
                      Elige tú mismo tus accesos rápidos
                    </p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Marca hasta {MAX_FAVORITOS_PROPIETARIO} tareas habituales con la estrella ★ en los resultados o desde el botón «Personalizar».
                    </p>
                    <button
                      type="button"
                      onClick={() => setModoPersonalizar(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5" />
                      <span>Elegir mis accesos</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Usado recientemente */}
              {accionesRecientes.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="flex items-center gap-1.5 px-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Usado recientemente</span>
                  </h3>
                  <div className="space-y-1">
                    {accionesRecientes.map((accion) => {
                      const idxEnLista = itemsNavegables.findIndex(
                        (it) => it.tipo === 'accion' && it.accion.id === accion.id && it.key.startsWith('rec:')
                      );
                      return (
                        <React.Fragment key={accion.id}>
                          {renderFilaAccion(accion, idxEnLista >= 0 && idxEnLista === indiceActivo, () => {
                            onEjecutarAccion(accion);
                            onCerrar();
                          })}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pie compacto */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500">
          <span>Pulsa <strong className="text-slate-700">★</strong> en cualquier acción para fijarla o quitarla</span>
          <span className="hidden sm:inline">↑↓ moverse · Enter abrir · Esc cerrar</span>
        </div>
      </div>
    </div>
  );
};
