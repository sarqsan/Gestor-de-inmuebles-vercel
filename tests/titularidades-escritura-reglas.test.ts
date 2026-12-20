import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { crearEvaluadorReglas, type Peticion } from './harness/firestoreRulesEval';
import { completarPerfilesSinteticos } from './harness/perfilesSinteticos';

const RULES = readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8');
const emailMaster = RULES.match(/function\s+isMasterAdmin\(\)\s*\{[\s\S]*?'([^'@\s]+@[^'\s]+)'/)?.[1] as string;
const evaluador = crearEvaluadorReglas(RULES);

const autenticar = (uid: string, email: string) => ({ uid, token: { email, email_verified: true } });
const MASTER = autenticar('uid_M', emailMaster);
const OWNER_Y = autenticar('uid_Y', 'yolanda@test.local');
const OWNER_OTHER = autenticar('uid_X', 'otro@test.local');
const GESTOR_E = autenticar('uid_GE', 'gestorE@test.local');
const GESTOR_L = autenticar('uid_GL', 'gestorL@test.local');
const INQ = autenticar('uid_INQ', 'inq@test.local');

function baseDB(): Peticion['db'] {
  const db: Peticion['db'] = {
    'usuarios_auth/uid_M': { estado: 'ACTIVO', tipoPerfil: 'ADMINISTRADOR', propietarioId: '', profesionalId: '', inmuebleIds: [], carterasL: [], carterasE: [] },
    // Usuario propietario SIN el campo inmuebleIds en usuarios_auth (caso legado / perfil básico)
    'usuarios_auth/uid_Y': { estado: 'ACTIVO', usuarioId: 'usr_Y', tipoPerfil: 'PROPIETARIO', propietarioId: 'prop_Y', profesionalId: '', carterasL: [], carterasE: [] },
    'usuarios_auth/uid_X': { estado: 'ACTIVO', usuarioId: 'usr_X', tipoPerfil: 'PROPIETARIO', propietarioId: 'prop_X', profesionalId: '', inmuebleIds: [], carterasL: [], carterasE: [] },
    'usuarios_auth/uid_GE': { estado: 'ACTIVO', usuarioId: 'usr_GE', tipoPerfil: 'PROFESIONAL', propietarioId: '', profesionalId: 'prof_GE', inmuebleIds: [], carterasL: ['prop_Y'], carterasE: ['prop_Y'] },
    'usuarios_auth/uid_GL': { estado: 'ACTIVO', usuarioId: 'usr_GL', tipoPerfil: 'PROFESIONAL', propietarioId: '', profesionalId: 'prof_GL', inmuebleIds: [], carterasL: ['prop_Y'], carterasE: [] },
    'usuarios_auth/uid_INQ': { estado: 'ACTIVO', usuarioId: 'usr_INQ', tipoPerfil: 'INQUILINO', propietarioId: '', profesionalId: '', inmuebleIds: [], carterasL: [], carterasE: [] },
    'inmuebles/inm_Y': { id: 'inm_Y', propietarioId: 'prop_Y', propietarioPrincipalId: 'prop_Y', titularesIds: ['prop_Y'] },
    'inmuebles/inm_principal_Y': { id: 'inm_principal_Y', propietarioId: 'prop_COP', propietarioPrincipalId: 'prop_Y', titularesIds: ['prop_COP', 'prop_Y'] },
    'inmuebles/inm_legacy': { id: 'inm_legacy', direccion: 'Sin propietarioId', titularesIds: [] },
  };
  completarPerfilesSinteticos(db);
  return db;
}

describe('Titularidades · Reglas de escritura y cobertura de espejo sin errores', () => {
  it('permite re-guardar (update) una titularidad existente aunque cambie fechaInicio', () => {
    const db = baseDB();
    const previa = {
      id: 'inm_Y__prop_Y',
      inmuebleId: 'inm_Y',
      propietarioId: 'prop_Y',
      porcentajeTitularidad: 100,
      estado: 'VIGENTE',
      fechaInicio: '2026-01-01T10:00:00.000Z',
    };
    const nueva = {
      ...previa,
      fechaInicio: '2026-12-17T00:00:00.000Z',
    };

    expect(
      evaluador.permite('titularidades', 'update', {
        auth: MASTER,
        db,
        docId: 'inm_Y__prop_Y',
        resource: previa,
        requestResource: nueva,
      }),
    ).toBe(true);

    expect(
      evaluador.permite('titularidades', 'update', {
        auth: OWNER_Y,
        db,
        docId: 'inm_Y__prop_Y',
        resource: previa,
        requestResource: nueva,
      }),
    ).toBe(true);
  });

  it('permite escribir titularidad cuando el usuario es propietarioPrincipalId o el inmueble legacy carece de propietarioId (master/asignado)', () => {
    const db = baseDB();
    const docPrincipal = {
      id: 'inm_principal_Y__prop_Y',
      inmuebleId: 'inm_principal_Y',
      propietarioId: 'prop_Y',
      porcentajeTitularidad: 50,
      estado: 'VIGENTE',
      fechaInicio: '2026-12-17T00:00:00.000Z',
    };

    expect(
      evaluador.permite('titularidades', 'create', {
        auth: OWNER_Y,
        db,
        docId: 'inm_principal_Y__prop_Y',
        resource: null,
        requestResource: docPrincipal,
      }),
    ).toBe(true);

    expect(
      evaluador.permite('titularidades', 'create', {
        auth: MASTER,
        db,
        docId: 'inm_legacy__prop_Y',
        resource: null,
        requestResource: {
          ...docPrincipal,
          id: 'inm_legacy__prop_Y',
          inmuebleId: 'inm_legacy',
        },
      }),
    ).toBe(true);

    // Gestor con cartera de escritura sí; solo lectura / otro propietario / inquilino denegados
    expect(
      evaluador.permite('titularidades', 'create', {
        auth: GESTOR_E,
        db,
        docId: 'inm_Y__prop_Y',
        resource: null,
        requestResource: { ...docPrincipal, id: 'inm_Y__prop_Y', inmuebleId: 'inm_Y' },
      }),
    ).toBe(true);
    expect(
      evaluador.permite('titularidades', 'create', {
        auth: GESTOR_L,
        db,
        docId: 'inm_Y__prop_Y',
        resource: null,
        requestResource: { ...docPrincipal, id: 'inm_Y__prop_Y', inmuebleId: 'inm_Y' },
      }),
    ).toBe(false);
    expect(
      evaluador.permite('titularidades', 'create', {
        auth: OWNER_OTHER,
        db,
        docId: 'inm_Y__prop_Y',
        resource: null,
        requestResource: { ...docPrincipal, id: 'inm_Y__prop_Y', inmuebleId: 'inm_Y' },
      }),
    ).toBe(false);
    expect(
      evaluador.permite('titularidades', 'create', {
        auth: INQ,
        db,
        docId: 'inm_Y__prop_Y',
        resource: null,
        requestResource: { ...docPrincipal, id: 'inm_Y__prop_Y', inmuebleId: 'inm_Y' },
      }),
    ).toBe(false);
  });

  it('un propietario sin campo inmuebleIds en usuarios_auth puede leer habitaciones e inventario de su vivienda', () => {
    const db = baseDB();
    const hab = { id: 'hab_1', inmuebleId: 'inm_Y', nombre: 'H1', estado: 'disponible' };
    const inv = { id: 'inv_1', inmuebleId: 'inm_Y', nombre: 'Mesa', categoria: 'mobiliario', estado: 'bueno' };

    expect(
      evaluador.permite('habitaciones_inmueble', 'get', {
        auth: OWNER_Y,
        db,
        docId: 'hab_1',
        resource: hab,
        requestResource: null,
      }),
    ).toBe(true);

    expect(
      evaluador.permite('inventario_inmuebles', 'get', {
        auth: OWNER_Y,
        db,
        docId: 'inv_1',
        resource: inv,
        requestResource: null,
      }),
    ).toBe(true);

    expect(
      evaluador.permite('habitaciones_inmueble', 'get', {
        auth: OWNER_OTHER,
        db,
        docId: 'hab_1',
        resource: hab,
        requestResource: null,
      }),
    ).toBe(false);
  });
});
