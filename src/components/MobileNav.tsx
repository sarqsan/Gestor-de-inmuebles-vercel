import React, { useMemo, useRef, useState, useEffect, useId } from 'react';
import { SectionType, Candidato, UsuarioApp } from '../types';
import { Plus, ChevronDown, Check, Search } from 'lucide-react';

import { AsistentePanel } from './experiencia/AsistentePanel';
import { NotificacionesBell, NotificacionAppItem } from './notifications/NotificacionesBell';
import type { CobroPeriodo } from '../types';
import type { AccionHost, ExperienceContext, ProveedorIA, ResultadoConsultaERP } from '../experiencia';
// BLOQUE 10 · UX-1: fuente única de navegación (sin listas locales de secciones).
import {
  ATRIBUTO_TOUR_NAV,
  ContadoresNav,
  gruposDePerfil,
  idTourDeSeccion,
  perfilNavegacionDe,
  valorBadge,
} from '../navegacion/navegacion';
import {
  HUBS_PROPIETARIO,
  SYSTEM_ITEMS_PROPIETARIO,
  itemMenuActivoPropietario,
  type HubPropietarioId,
} from '../navegacion/hubsPropietario';

interface MobileNavProps {
  activeSection: SectionType;
  onSelectSection: (section: SectionType) => void;
  candidatos: Candidato[];
  inmueblesCount?: number;
  propietariosCount?: number;
  solicitudesCount?: number;
  preseleccionadosCount?: number;
  contratosCount?: number;
  solicitudesSeguroCount?: number;
  cobrosPendientesCount?: number;
  /** BLOQUE C: expedientes de morosidad con saldo pendiente. */
  morosidadAbiertaCount?: number;
  /** Incidencias sin cerrar (mismo contador que el menú lateral). */
  incidenciasAbiertasCount?: number;
  currentUser?: UsuarioApp;
  onOpenAddCandidateModal?: () => void;
  onOpenAuthModal?: () => void;
  /** §6 F4: asistente transversal (misma acción que el Header). */
  onAccionAsistente?: (accion: Exclude<AccionHost, { tipo: 'NINGUNA' }>) => void;
  proveedorIA?: ProveedorIA;
  contextoIA?: ExperienceContext;
  onConsultarAsistente?: (accion: Extract<AccionHost, { tipo: 'CONSULTAR' }>) => Promise<ResultadoConsultaERP>;
  accessibleSections?: SectionType[];
  notificaciones?: NotificacionAppItem[];
  onConfirmarCobroBanco?: (cobro: CobroPeriodo) => Promise<void> | void;
  /** Activa el menú simplificado de 5 áreas y la barra inferior para PROPIETARIO. */
  usarHubsPropietario?: boolean;
  /** Abre el buscador instantáneo «¿Qué quieres hacer?». */
  onOpenBuscador?: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  activeSection,
  onSelectSection,
  candidatos,
  inmueblesCount = 0,
  propietariosCount = 0,
  solicitudesCount = 0,
  preseleccionadosCount = 0,
  contratosCount = 0,
  solicitudesSeguroCount = 0,
  cobrosPendientesCount = 0,
  morosidadAbiertaCount = 0,
  incidenciasAbiertasCount = 0,
  currentUser,
  onOpenAddCandidateModal,
  onOpenAuthModal,
  onAccionAsistente,
  proveedorIA,
  contextoIA,
  onConsultarAsistente,
  accessibleSections,
  notificaciones = [],
  onConfirmarCobroBanco,
  usarHubsPropietario = false,
  onOpenBuscador,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const panelId = useId();

  const perfil = perfilNavegacionDe(currentUser?.tipoPerfil);
  const contadores: ContadoresNav = {
    inmuebles: inmueblesCount,
    propietarios: propietariosCount,
    solicitudes: solicitudesCount,
    preseleccionados: preseleccionadosCount,
    contratos: contratosCount,
    solicitudesSeguro: solicitudesSeguroCount,
    cobrosPendientes: cobrosPendientesCount,
    morosidadAbierta: morosidadAbiertaCount,
    incidenciasAbiertas: incidenciasAbiertasCount,
    candidatos: candidatos.length,
  };
  const gestorPatrimonial = Boolean(currentUser?.roles?.includes('GESTOR_PATRIMONIAL'));
  const grupos = useMemo(
    () => gruposDePerfil(perfil, { gestorPatrimonial }),
    [perfil, gestorPatrimonial]
  );
  const items = useMemo(() => grupos.flatMap((grupo) => grupo.items), [grupos]);

  const activeHubItem = useMemo(() => {
    if (!usarHubsPropietario) return null;
    const itemId = itemMenuActivoPropietario(activeSection);
    const hub = HUBS_PROPIETARIO.find((h) => h.id === itemId);
    if (hub) return { id: hub.id, etiqueta: hub.titulo, icono: hub.icono };
    const sys = SYSTEM_ITEMS_PROPIETARIO.find((s) => s.id === itemId);
    if (sys) return { id: sys.id, etiqueta: sys.titulo, icono: sys.icono };
    return { id: HUBS_PROPIETARIO[0].id, etiqueta: HUBS_PROPIETARIO[0].titulo, icono: HUBS_PROPIETARIO[0].icono };
  }, [usarHubsPropietario, activeSection]);

  const currentSectionItem = activeHubItem || items.find((s) => s.id === activeSection) || items[0];
  const CurrentIcon = currentSectionItem.icono;
  const currentBadge = activeHubItem
    ? undefined
    : valorBadge(items.find((s) => s.id === activeSection)?.contador ?? items[0]?.contador, contadores);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // BLOQUE 10 · UX-6 §12: el menú móvil se cierra con Escape y el foco vuelve al botón
  // que lo abrió; al abrirse, el foco entra en el menú (antes sólo funcionaba con ratón).
  useEffect(() => {
    if (!isOpen) return;
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key !== 'Escape') return;
      evento.stopPropagation();
      setIsOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const panel = panelRef.current;
    if (!panel) return;
    const destino =
      panel.querySelector<HTMLButtonElement>('button[aria-current="page"]') ||
      panel.querySelector<HTMLButtonElement>('button');
    destino?.focus();
  }, [isOpen]);

  const handleSelect = (sectionId: SectionType) => {
    onSelectSection(sectionId);
    setIsOpen(false);
  };

  return (
    <>
    <header className="md:hidden sticky top-0 z-50 w-full max-w-full bg-slate-900 text-white border-b border-slate-800 shadow-md">
      <div className="px-2.5 py-2 flex items-center justify-between gap-1.5 min-w-0" ref={dropdownRef}>
        {/* Brand & Section Dropdown Selector */}
        <div className="relative flex-1 min-w-0">
          <button
            ref={triggerRef}
            type="button"
            aria-expanded={isOpen}
            aria-controls={panelId}
            onClick={() => setIsOpen(!isOpen)}
            className="flex items-center gap-2 px-2 py-1.5 bg-slate-800/90 hover:bg-slate-800 border border-slate-700/80 rounded-xl transition-all text-left w-full min-w-0"
          >
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
              <CurrentIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <span className="font-bold text-xs text-white truncate">{currentSectionItem.etiqueta}</span>
                {currentBadge !== undefined && (
                  <span className="px-1.5 py-0.2 text-[10px] font-bold bg-blue-500 text-white rounded-full shrink-0">
                    {currentBadge}
                  </span>
                )}
              </div>
              <p className="hidden sm:block text-[10px] text-slate-400 leading-none truncate">RentSelect Menu</p>
            </div>

            <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180 text-blue-400' : ''}`} />
          </button>

          {/* Top Dropdown Menu Overlay */}
          {isOpen && (
            <div className="absolute top-full left-0 mt-2 w-[min(88vw,20rem)] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden z-50 animate-fadeIn">
              <div className="p-2.5 bg-slate-950/60 border-b border-slate-800/80 flex items-center justify-between text-xs text-slate-400 font-semibold uppercase tracking-wider">
                <span>Navegación</span>
                <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded-sm">
                  {usarHubsPropietario ? `${HUBS_PROPIETARIO.length} áreas` : `${items.length} módulos`}
                </span>
              </div>

              <nav ref={panelRef} id={panelId} aria-label="Navegación del ERP" className="p-1.5 max-h-[60vh] overflow-y-auto space-y-3">
                {usarHubsPropietario ? (
                  <>
                    <div className="space-y-1">
                      <h3 className="px-2.5 py-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Mis Áreas
                      </h3>
                      {HUBS_PROPIETARIO.map((hub) => {
                        const Icon = hub.icono;
                        const isSelected = itemMenuActivoPropietario(activeSection) === hub.id;
                        return (
                          <button
                            key={hub.id}
                            type="button"
                            {...{ [ATRIBUTO_TOUR_NAV]: idTourDeSeccion(hub.id as SectionType) }}
                            aria-current={isSelected ? 'page' : undefined}
                            onClick={() => handleSelect(hub.id as HubPropietarioId)}
                            className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs transition-colors cursor-pointer ${
                              isSelected ? 'bg-blue-600 text-white font-bold shadow-xs' : 'hover:bg-slate-800/80 text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'}`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="text-left truncate">
                                <p className="truncate font-semibold">{hub.titulo}</p>
                                <p className={`text-[10px] truncate ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                                  {hub.descripcion}
                                </p>
                              </div>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 text-white shrink-0 ml-2" />}
                          </button>
                        );
                      })}
                    </div>
                    <div className="space-y-1 pt-2 border-t border-slate-800/80">
                      <h3 className="px-2.5 py-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Sistema
                      </h3>
                      {SYSTEM_ITEMS_PROPIETARIO.map((item) => {
                        const Icon = item.icono;
                        const isSelected = activeSection === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            {...{ [ATRIBUTO_TOUR_NAV]: idTourDeSeccion(item.id) }}
                            aria-current={isSelected ? 'page' : undefined}
                            onClick={() => handleSelect(item.id)}
                            className={`w-full flex items-center justify-between p-2 rounded-xl text-xs transition-colors cursor-pointer ${
                              isSelected ? 'bg-blue-600 text-white font-bold shadow-xs' : 'hover:bg-slate-800/80 text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'}`}>
                                <Icon className="w-3.5 h-3.5" />
                              </div>
                              <div className="text-left truncate">
                                <p className="truncate font-medium">{item.titulo}</p>
                                <p className={`text-[10px] truncate ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                                  {item.descripcion}
                                </p>
                              </div>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 text-white shrink-0 ml-2" />}
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  grupos.map((grupo) => (
                    <div key={grupo.id} className="space-y-1">
                      <h3 className="px-2.5 py-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        {grupo.nombre}
                      </h3>

                      {grupo.items.map((item) => {
                        const Icon = item.icono;
                        const isSelected = activeSection === item.id;
                        const badge = valorBadge(item.contador, contadores);

                        return (
                          <button
                            key={item.id}
                            type="button"
                            {...{ [ATRIBUTO_TOUR_NAV]: idTourDeSeccion(item.id) }}
                            aria-current={isSelected ? 'page' : undefined}
                            onClick={() => handleSelect(item.id)}
                            className={`w-full flex items-center justify-between p-2 rounded-xl text-xs transition-colors cursor-pointer ${
                              isSelected ? 'bg-blue-600 text-white font-bold shadow-xs' : 'hover:bg-slate-800/80 text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                              </div>
                              <div className="text-left truncate">
                                <p className="truncate font-medium">{item.etiqueta}</p>
                                <p className={`text-[10px] truncate ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                                  {item.descripcion}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0 ml-2">
                              {badge !== undefined && (
                                <span
                                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                    isSelected ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300 border border-slate-700'
                                  }`}
                                >
                                  {badge}
                                </span>
                              )}
                              {isSelected && <Check className="w-3.5 h-3.5 text-white ml-1" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ))
                )}
              </nav>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Botón lupa: buscador «¿Qué quieres hacer?» */}
          {onOpenBuscador && (
            <button
              type="button"
              onClick={onOpenBuscador}
              className="p-1.5 bg-slate-800 border border-slate-700 rounded-xl text-slate-300 hover:text-white cursor-pointer shrink-0"
              title="¿Qué quieres hacer?"
              aria-label="Buscar acción"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          {/* §6 F4: asistente (móvil) */}
          {currentUser && onAccionAsistente && (
            <AsistentePanel usuario={currentUser} section={activeSection} contexto={contextoIA} accessibleSections={accessibleSections} proveedor={proveedorIA} onAccion={onAccionAsistente} onConsultar={onConsultarAsistente} tema="oscuro" />
          )}

          {/* Campanita de notificaciones (móvil) */}
          <NotificacionesBell
            items={notificaciones}
            onSelectSection={onSelectSection}
            onConfirmarCobroBanco={onConfirmarCobroBanco}
            tema="oscuro"
          />

          {/* User Profile on Mobile */}
          {onOpenAuthModal && (
            <button
              onClick={onOpenAuthModal}
              className="p-1 bg-slate-800 border border-slate-700 rounded-xl text-slate-300 hover:text-white flex items-center cursor-pointer shrink-0"
              title="Mi Perfil"
            >
              <div className="w-5 h-5 rounded-md bg-blue-600/40 text-blue-300 flex items-center justify-center font-bold text-[10px]">
                {currentUser?.nombre ? currentUser.nombre.charAt(0).toUpperCase() : 'U'}
              </div>
            </button>
          )}

          {/* Quick Add Button */}
          {currentUser?.tipoPerfil !== 'PROFESIONAL' && onOpenAddCandidateModal && (
            <button
              onClick={onOpenAddCandidateModal}
              className="p-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
              title="Añadir Candidato"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>

    {/* Barra inferior fija de 5 áreas para PROPIETARIO */}
    {usarHubsPropietario && (
      <nav
        aria-label="Accesos principales"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur border-t border-slate-800 px-1 py-1.5 grid grid-cols-5 gap-0.5 shadow-2xl"
      >
        {HUBS_PROPIETARIO.map((hub) => {
          const Icon = hub.icono;
          const isActive = itemMenuActivoPropietario(activeSection) === hub.id;
          const badgeAlerta =
            hub.id === 'hub_economico'
              ? cobrosPendientesCount
              : hub.id === 'hub_operaciones'
              ? incidenciasAbiertasCount
              : 0;
          return (
            <button
              key={hub.id}
              type="button"
              onClick={() => onSelectSection(hub.id as HubPropietarioId)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[10px] font-semibold transition-colors cursor-pointer ${
                isActive ? 'text-blue-400 bg-slate-800/90' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="relative">
                <Icon className="w-4 h-4 shrink-0" />
                {badgeAlerta > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-bold leading-[15px] text-center tabular-nums">
                    {badgeAlerta > 9 ? '9+' : badgeAlerta}
                  </span>
                )}
              </div>
              <span className="truncate max-w-full">{hub.tituloCorto}</span>
            </button>
          );
        })}
      </nav>
    )}
    </>
  );
};
