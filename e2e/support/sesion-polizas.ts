import { BrowserContext, Page } from '@playwright/test';
import * as CryptoJS from 'crypto-js';
import { secretKey } from '../../src/app/core/constants/secret-key';

export const MINUTA_APROBADA = 6817;
export const RECTORIA = 6818;

export interface SesionPrueba {
  /** Token que el MF envía como Bearer; el WSO2 simulado lo traduce a un email. */
  token: string;
  roles: string[];
  /** persona_id; null para probar la sesión sin usuario. */
  personaId: number | null;
  /** Rutas del menú de Configuración que habilitan las pantallas (authGuard). */
  menu: string[];
}

export const ABOGADO_RECTORIA: SesionPrueba = {
  token: 'abogado',
  roles: ['ABOGADO_CONTRATACION_RECTOR'],
  personaId: 7,
  menu: [
    '/gestion-contractual/polizas/registrar',
    '/gestion-contractual/polizas/consultar',
    '/gestion-contractual/polizas/listado',
    '/gestion-contractual/actas/registrar',
  ],
};

/** Valores de localStorage de la sesión, como los guarda el core-mf. */
export function valoresSesion(sesion: SesionPrueba): Record<string, string | null> {
  return {
    access_token: sesion.token,
    user: Buffer.from(JSON.stringify({ user: { role: sesion.roles }, userService: { role: [] } })).toString('base64'),
    menu: Buffer.from(JSON.stringify(sesion.menu.map((Url) => ({ Url })))).toString('base64'),
    persona_id:
      sesion.personaId === null ? null : CryptoJS.AES.encrypt(JSON.stringify(sesion.personaId), secretKey).toString(),
  };
}

/** La sesión queda en cada página nueva del contexto. */
export async function iniciarSesion(context: BrowserContext, sesion: SesionPrueba) {
  await context.addInitScript((valores: Record<string, string | null>) => {
    for (const [clave, valor] of Object.entries(valores)) {
      if (valor === null) localStorage.removeItem(clave);
      else localStorage.setItem(clave, valor);
    }
  }, valoresSesion(sesion));
}

/** Cambia la sesión de una página ya abierta (recargar o navegar después). */
export async function cambiarSesion(page: Page, sesion: SesionPrueba) {
  await page.evaluate((valores: Record<string, string | null>) => {
    for (const [clave, valor] of Object.entries(valores)) {
      if (valor === null) localStorage.removeItem(clave);
      else localStorage.setItem(clave, valor);
    }
  }, valoresSesion(sesion));
}

async function postJson(url: string, cuerpo: unknown) {
  const respuesta = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const json = await respuesta.json();
  if (!respuesta.ok) throw new Error(`POST ${url} → ${respuesta.status}: ${JSON.stringify(json)}`);
  return json;
}

export async function crearContratoEnMinutaAprobada(crudUrl: string, vigenciaId: number): Promise<number> {
  const base = crudUrl.replace(/\/$/, '');
  const contrato = await postJson(`${base}/v1/contratos-generales/`, {
    unidad_ejecutora_id: RECTORIA,
    vigencia_id: vigenciaId,
  });
  const id = Number(contrato.Data.id);
  await postJson(`${base}/v1/estados-contrato/`, {
    contrato_general_id: { id },
    estado_interno_parametro_id: MINUTA_APROBADA,
    actual: true,
    activo: true,
    usuario_id: 7,
    usuario_rol: 'ABOGADO_CONTRATACION_RECTOR',
  });
  return id;
}
