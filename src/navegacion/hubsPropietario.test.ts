import { describe, expect, it, beforeEach } from 'vitest';
import {
  ACCIONES_BUSCADOR_PROPIETARIO,
  HUBS_PROPIETARIO,
  MAX_FAVORITOS_PROPIETARIO,
  buscarAccionesPropietario,
  cargarFavoritosPropietario,
  cargarRecientesPropietario,
  esHubPropietario,
  guardarFavoritosPropietario,
  hubPadreDeSeccion,
  itemMenuActivoPropietario,
  registrarRecientePropietario,
} from './hubsPropietario';
import { origenesDePantalla } from '../estadoDatos/canalIncidencias';

function crearMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
}

describe('hubsPropietario — estructura y navegación', () => {
  it('define exactamente 5 áreas principales para el propietario', () => {
    expect(HUBS_PROPIETARIO.map((h) => h.id)).toEqual([
      'dashboard',
      'hub_viviendas',
      'hub_economico',
      'hub_alquiler',
      'hub_operaciones',
    ]);
  });

  it('identifica correctamente qué secciones son hubs', () => {
    expect(esHubPropietario('hub_viviendas')).toBe(true);
    expect(esHubPropietario('hub_economico')).toBe(true);
    expect(esHubPropietario('hub_alquiler')).toBe(true);
    expect(esHubPropietario('hub_operaciones')).toBe(true);
    expect(esHubPropietario('dashboard')).toBe(false);
    expect(esHubPropietario('inmuebles')).toBe(false);
    expect(esHubPropietario('configuracion')).toBe(false);
  });

  it('resuelve el hub padre para volver atrás desde cualquier subpantalla', () => {
    expect(hubPadreDeSeccion('inmuebles')?.id).toBe('hub_viviendas');
    expect(hubPadreDeSeccion('fiscal')?.id).toBe('hub_economico');
    expect(hubPadreDeSeccion('cobros')?.id).toBe('hub_economico');
    expect(hubPadreDeSeccion('formalizacion')?.id).toBe('hub_alquiler');
    expect(hubPadreDeSeccion('incidencias')?.id).toBe('hub_operaciones');
    expect(hubPadreDeSeccion('polizas')?.id).toBe('hub_operaciones');
    expect(hubPadreDeSeccion('dashboard')).toBeNull();
    expect(hubPadreDeSeccion('hub_economico')).toBeNull();
    expect(hubPadreDeSeccion('configuracion')).toBeNull();
    expect(hubPadreDeSeccion('ayuda')).toBeNull();
  });

  it('resalta el área padre correcta en el menú lateral/inferior', () => {
    expect(itemMenuActivoPropietario('fiscal')).toBe('hub_economico');
    expect(itemMenuActivoPropietario('suministros')).toBe('hub_viviendas');
    expect(itemMenuActivoPropietario('candidatos')).toBe('hub_alquiler');
    expect(itemMenuActivoPropietario('actas')).toBe('hub_operaciones');
    expect(itemMenuActivoPropietario('configuracion')).toBe('configuracion');
    expect(itemMenuActivoPropietario('ayuda')).toBe('ayuda');
  });

  it('declara dependencias de lectura para los 4 hubs y destino coherente para baja de inquilino', () => {
    expect(origenesDePantalla('hub_viviendas')).toContain('inmuebles');
    expect(origenesDePantalla('hub_economico')).toContain('gastos');
    expect(origenesDePantalla('hub_alquiler')).toContain('contratos');
    expect(origenesDePantalla('hub_operaciones')).toContain('incidencias');
    const baja = ACCIONES_BUSCADOR_PROPIETARIO.find((a) => a.id === 'act_baja_inquilino');
    expect(baja?.section).toBe('formalizacion');
  });
});

describe('hubsPropietario — buscador con sinónimos cotidianos', () => {
  it('encuentra «Subir o actualizar renta» buscando "ipc"', () => {
    const res = buscarAccionesPropietario('ipc');
    expect(res.length).toBeGreaterThan(0);
    expect(res[0].id).toBe('act_subir_renta');
  });

  it('encuentra «Añadir contrato anterior» buscando "antiguo" o "ex inquilino"', () => {
    expect(buscarAccionesPropietario('antiguo').some((a) => a.id === 'act_contrato_anterior')).toBe(true);
    expect(buscarAccionesPropietario('ex inquilino').some((a) => a.id === 'act_contrato_anterior')).toBe(true);
  });

  it('encuentra «Preparar declaración IRPF» buscando "hacienda", "modelo 100" o sin tildes', () => {
    expect(buscarAccionesPropietario('hacienda').some((a) => a.id === 'act_fiscal_irpf')).toBe(true);
    expect(buscarAccionesPropietario('modelo 100').some((a) => a.id === 'act_fiscal_irpf')).toBe(true);
    expect(buscarAccionesPropietario('declaracion').some((a) => a.id === 'act_fiscal_irpf')).toBe(true);
  });

  it('encuentra «Añadir gasto o ingreso» buscando "ibi" o "recibo"', () => {
    expect(buscarAccionesPropietario('ibi').some((a) => a.id === 'act_gasto_ingreso')).toBe(true);
    expect(buscarAccionesPropietario('recibo').some((a) => a.id === 'act_gasto_ingreso')).toBe(true);
  });

  it('encuentra «Registrar incidencia o avería» buscando "avería" o "grifo"', () => {
    expect(buscarAccionesPropietario('avería').some((a) => a.id === 'act_incidencias')).toBe(true);
    expect(buscarAccionesPropietario('grifo').some((a) => a.id === 'act_incidencias')).toBe(true);
  });
});

describe('hubsPropietario — favoritos y recientes por usuario', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: crearMockStorage() },
      configurable: true,
      writable: true,
    });
  });

  it('arranca sin favoritos impuestos y respeta el límite de 6 por usuario', () => {
    expect(cargarFavoritosPropietario('user_1')).toEqual([]);
    const muchos = ACCIONES_BUSCADOR_PROPIETARIO.slice(0, 9).map((a) => a.id);
    guardarFavoritosPropietario('user_1', muchos);
    const guardados = cargarFavoritosPropietario('user_1');
    expect(guardados.length).toBe(MAX_FAVORITOS_PROPIETARIO);
    // Otro usuario no ve los favoritos de user_1
    expect(cargarFavoritosPropietario('user_2')).toEqual([]);
  });

  it('registra acciones recientes en orden LIFO sin duplicados y con máximo 4', () => {
    registrarRecientePropietario('user_1', 'act_ibi_inexistente');
    registrarRecientePropietario('user_1', 'act_fiscal_irpf');
    registrarRecientePropietario('user_1', 'act_gasto_ingreso');
    registrarRecientePropietario('user_1', 'act_subir_renta');
    registrarRecientePropietario('user_1', 'act_ver_viviendas');
    registrarRecientePropietario('user_1', 'act_fiscal_irpf');
    const recientes = cargarRecientesPropietario('user_1');
    expect(recientes).toEqual([
      'act_fiscal_irpf',
      'act_ver_viviendas',
      'act_subir_renta',
      'act_gasto_ingreso',
    ]);
  });
});
