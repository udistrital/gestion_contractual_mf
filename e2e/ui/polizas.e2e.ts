import { test, expect, APIRequestContext, BrowserContext, Page, Route, request } from '@playwright/test';
import {
  AMPARO_CALIDAD,
  AMPARO_CUMPLIMIENTO,
  CRUD_URL,
  MID_URL,
  PREFIJO,
  crearAmparos,
  limpiarContrato,
  listarAmparos,
  obtenerPoliza,
} from '../support/api';
import { CORE_MF_STUB, VIGENCIA_ACTUAL_ID, responderServicioExterno } from '../support/servicios-simulados';
import { ABOGADO_RECTORIA, crearContratoEnMinutaAprobada, iniciarSesion } from '../support/sesion-polizas';

/**
 * E2E de #352, actualizada al flujo del acta (#447): pólizas y amparos a través del root,
 * con el CRUD y el MID reales en local (CRUD_URL y MID_URL). Las rutas del CRUD y de
 * pólizas/amparos del MID se reenvían a esos servidores; lo demás (core-mf, Parámetros,
 * minuta_contractual_mid y gestor documental) se simula y ninguna petición sale a un ambiente.
 *
 * Cada ejecución crea su propio contrato de Rectoría en MINUTA_APROBADA (6817) y entra con
 * la sesión de un abogado de Rectoría (usuario y rol que exige el MID).
 *
 * Ejecutar: CRUD_URL=http://localhost:8080 MID_URL=http://localhost:8081 pnpm run test:e2e -- polizas.e2e
 * El MID necesita las variables POLIZA_* y un WSO2/autenticacion_mid que reconozcan el token.
 *
 * Fechas: el selector del MF interpreta DD/MM/YYYY.
 */
test.skip(!process.env.CRUD_URL || !process.env.MID_URL, 'Requiere CRUD_URL y MID_URL locales');
test.describe.configure({ mode: 'serial' });

const NUMERO_POLIZA = `${PREFIJO}POL-UI`;
const VIGENCIA = String(new Date().getFullYear());

let api: APIRequestContext;
let context: BrowserContext;
let page: Page;
let contratoId = 0;
const noSimuladas: string[] = [];

/**
 * Registrar amparos en Rectoría ya no genera, sube ni asocia el acta sin firmar (#447):
 * estas llamadas deben quedar vacías.
 */
const llamadasGuardadoActa: string[] = [];

async function reenviar(route: Route, destino: string) {
  return route.fulfill({ response: await route.fetch({ url: destino }) });
}

async function responder(route: Route): Promise<void> {
  const url = new URL(route.request().url());
  const ruta = url.pathname.replace('/apioas/', '');
  if (ruta.startsWith('gestion_contractual_crud/v1/')) {
    return reenviar(route, `${CRUD_URL}/${ruta.replace('gestion_contractual_crud/', '')}${url.search}`);
  }
  if (/^gestion_contractual_mid\/(polizas|amparos-polizas|amparos-contratos)/.test(ruta)) {
    return reenviar(route, `${MID_URL}/${ruta.replace('gestion_contractual_mid/', '')}${url.search}`);
  }
  if (/\/acta-poliza\/contratos\/\d+$/.test(ruta) || /\/document\/upload$/.test(ruta)) {
    llamadasGuardadoActa.push(`${route.request().method()} ${ruta}`);
    return route.fulfill({ status: 500, json: { Message: 'No se debería llamar' } });
  }
  const externa = responderServicioExterno(route, ruta, url.searchParams);
  if (externa) return externa;
  noSimuladas.push(`${route.request().method()} ${url.pathname}${url.search}`);
  return route.fulfill({ status: 404, json: { Success: false, Status: 404, Message: 'Ruta no simulada', Data: null } });
}

async function aislar(ctx: BrowserContext) {
  await ctx.route(/pruebascoreclientes.portaloas.udistrital.edu.co/, (route) =>
    route.fulfill({ contentType: 'application/javascript', body: CORE_MF_STUB })
  );
  await ctx.route(/autenticacion\.portaloas\.udistrital\.edu\.co\/apioas\//, responder);
}

async function seleccionar(pagina: Page, formControlName: string, opcion: string | RegExp) {
  const select = pagina.locator(`mat-select[formcontrolname="${formControlName}"]`);
  const elegida = pagina.getByRole('option', { name: opcion, exact: typeof opcion === 'string' }).first();
  await expect(async () => {
    // `force`: sin la fuente de iconos (la cargaba el core-mf) las ligaduras tapan el select.
    await select.click({ force: true });
    await expect(elegida).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await elegida.click();
  await expect(pagina.locator('.cdk-overlay-backdrop-showing')).toHaveCount(0);
}

test.beforeAll(async ({ browser }) => {
  api = await request.newContext();
  contratoId = await crearContratoEnMinutaAprobada(CRUD_URL, VIGENCIA_ACTUAL_ID);
  // Lo que en producción hace el paso Garantías: amparos sin póliza.
  await crearAmparos(api, [AMPARO_CUMPLIMIENTO, AMPARO_CALIDAD], contratoId);

  // bypassCSP: el root solo permite `connect-src https:` y los servicios locales son http.
  context = await browser.newContext({ bypassCSP: true });
  await iniciarSesion(context, ABOGADO_RECTORIA);
  await aislar(context);
  page = await context.newPage();
});

test.afterAll(async () => {
  await limpiarContrato(api, contratoId);
  await context?.close();
  await api?.dispose();
  expect(noSimuladas, 'peticiones sin simular').toEqual([]);
});

test('registrar póliza: guarda los datos básicos y el botón pasa a "Actualizar"', async () => {
  await page.goto('/gestion-contractual/polizas/registrar');
  await expect(page.getByText('Asociar Contratos')).toBeVisible();

  await seleccionar(page, 'vigencia', VIGENCIA);
  await seleccionar(page, 'consecutivo', String(contratoId));

  // Sin póliza previa, el formulario arranca vacío.
  await expect(page.locator('input[formcontrolname="numero_poliza"]')).toHaveValue('');
  const guardar = page.getByRole('button', { name: /Guardar póliza/ });
  await expect(guardar).toBeDisabled();

  await page.locator('input[formcontrolname="numero_poliza"]').fill(NUMERO_POLIZA);
  await page.locator('input[formcontrolname="fecha_inicio"]').fill('15/01/2026');
  await page.locator('input[formcontrolname="fecha_fin"]').fill('15/12/2026');
  await page.locator('input[formcontrolname="fecha_expedicion"]').fill('10/01/2026');
  await page.locator('input[formcontrolname="fecha_aprobacion"]').fill('12/01/2026');
  await seleccionar(page, 'entidad_aseguradora_id', /Seguros del Estado/);
  await page.locator('textarea[formcontrolname="descripcion"]').fill('Póliza creada por E2E');

  await expect(guardar).toBeEnabled();
  await guardar.click();

  await expect(page.locator('.swal2-popup')).toContainText('Póliza guardada exitosamente');
  await page.locator('.swal2-confirm').click();
  await expect(page.getByRole('button', { name: /Actualizar póliza/ })).toBeVisible();
  // #447: la póliza de Rectoría arranca en "Por registrar acta".
  await expect(page.locator('app-acta-poliza .chip-estado')).toHaveText('Por registrar acta');

  const poliza = await obtenerPoliza(api, contratoId);
  expect(poliza.numero_poliza).toBe(NUMERO_POLIZA);
  expect(poliza.fecha_inicio).toContain('2026-01-15');
  expect(poliza.fecha_fin).toContain('2026-12-15');
  expect(poliza.fecha_aprobacion).toContain('2026-01-12');
});

test('registrar póliza: vincula amparos con valor y fechas, sin generar el acta sin firmar', async () => {
  const registrar = page.getByRole('button', { name: /Registrar$/ });
  await expect(registrar).toBeDisabled(); // sin filas aún

  await seleccionar(page, 'amparoSeleccionado', `${PREFIJO}amparo ${AMPARO_CUMPLIMIENTO}`);
  await page.getByRole('button', { name: /Agregar Amparo/ }).click();

  const fila = page.locator('table.amparos-table tr.mat-mdc-row');
  await expect(fila).toHaveCount(1);
  await fila.locator('input[placeholder="Ingrese el valor"]').fill('17000000');
  await fila.locator('input[placeholder="DD/MM/YYYY"]').nth(0).fill('15/01/2026');
  await fila.locator('input[placeholder="DD/MM/YYYY"]').nth(1).fill('15/12/2026');

  await expect(registrar).toBeEnabled();
  await registrar.click();

  await expect(page.locator('.swal2-popup')).toContainText('¿Registrar los amparos?');
  await page.locator('.swal2-confirm').click();
  await expect(
    page.locator('.mat-mdc-snack-bar-container').filter({ hasText: 'Amparos registrados correctamente para la póliza' })
  ).toBeVisible();
  expect(llamadasGuardadoActa).toEqual([]);

  const poliza = await obtenerPoliza(api, contratoId);
  const amparos = await listarAmparos(api, contratoId);
  const vinculado = amparos.find((a) => a.amparo_id === AMPARO_CUMPLIMIENTO);
  const libre = amparos.find((a) => a.amparo_id === AMPARO_CALIDAD);
  expect(vinculado.poliza_id).toBe(poliza.id);
  expect(Number(vinculado.valor)).toBe(17000000);
  expect(vinculado.fecha_fin).toContain('2026-12-15');
  expect(libre.poliza_id).toBeNull();
});

test('registrar póliza: al volver al contrato precarga póliza y amparo, y edita sin duplicar', async () => {
  await page.goto('/gestion-contractual/polizas/registrar');
  await seleccionar(page, 'vigencia', VIGENCIA);
  await seleccionar(page, 'consecutivo', String(contratoId));

  await expect(page.locator('input[formcontrolname="numero_poliza"]')).toHaveValue(NUMERO_POLIZA);
  await expect(page.getByRole('button', { name: /Actualizar póliza/ })).toBeVisible();
  await expect(page.locator('table.amparos-table tr.mat-mdc-row')).toHaveCount(1);
  // En "Por registrar acta" la póliza y los amparos se editan.
  await expect(page.locator('app-acta-poliza .chip-estado')).toHaveText('Por registrar acta');

  const antes = await obtenerPoliza(api, contratoId);
  await page.locator('textarea[formcontrolname="descripcion"]').fill('Póliza editada por E2E');
  await page.getByRole('button', { name: /Actualizar póliza/ }).click();
  await expect(page.locator('.swal2-popup')).toContainText('Póliza guardada exitosamente');
  await page.locator('.swal2-confirm').click();

  const despues = await obtenerPoliza(api, contratoId);
  expect(despues.id).toBe(antes.id); // PUT, no POST
  expect(despues.descripcion).toBe('Póliza editada por E2E');
});

test('registrar póliza: quitar un amparo vinculado lo desvincula', async () => {
  const fila = page.locator('table.amparos-table tr.mat-mdc-row');
  await fila.locator('button[color="warn"]').click();
  await expect(fila).toHaveCount(0);

  await seleccionar(page, 'amparoSeleccionado', `${PREFIJO}amparo ${AMPARO_CALIDAD}`);
  await page.getByRole('button', { name: /Agregar Amparo/ }).click();
  const nueva = page.locator('table.amparos-table tr.mat-mdc-row');
  await nueva.locator('input[placeholder="Ingrese el valor"]').fill('5000000');
  await nueva.locator('input[placeholder="DD/MM/YYYY"]').nth(0).fill('15/01/2026');
  await nueva.locator('input[placeholder="DD/MM/YYYY"]').nth(1).fill('15/12/2026');
  await page.getByRole('button', { name: /Registrar$/ }).click();
  await page.locator('.swal2-confirm').click();
  await expect(
    page.locator('.mat-mdc-snack-bar-container').filter({ hasText: 'Amparos registrados correctamente para la póliza' })
  ).toBeVisible();

  const poliza = await obtenerPoliza(api, contratoId);
  const amparos = await listarAmparos(api, contratoId);
  expect(amparos.find((a) => a.amparo_id === AMPARO_CUMPLIMIENTO).poliza_id).toBeNull();
  expect(amparos.find((a) => a.amparo_id === AMPARO_CALIDAD).poliza_id).toBe(poliza.id);
});

test('consultar pólizas: el contrato aparece con póliza y su detalle muestra el estado del acta', async () => {
  await page.goto('/gestion-contractual/polizas/consultar');
  const fila = page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: String(contratoId), exact: true }) });

  // El listado carga un contrato por petición al MID y pagina de a 10.
  await expect(page.locator('tr.mat-mdc-row').first()).toBeVisible({ timeout: 30_000 });
  const siguiente = page.locator('button.mat-mdc-paginator-navigation-next');
  for (let i = 0; i < 10 && (await fila.count()) === 0 && (await siguiente.isEnabled()); i++) {
    await siguiente.click();
  }
  await expect(fila).toBeVisible();
  await expect(fila).toContainText('Sí');
  // El MID resuelve el nombre del amparo desde Parámetros (no la descripción).
  await expect(fila).toContainText('Amparo de Cumplimiento');
  await expect(fila).toContainText('Amparo de Salarios, Prestaciones e Indemnizaciones');

  await fila.getByRole('button', { name: /Ver Detalles/ }).click();
  const modal = page.locator('mat-dialog-container');
  await expect(modal).toContainText(`DETALLE PÓLIZA — CONTRATO ${contratoId}`);
  await expect(modal).toContainText(NUMERO_POLIZA);
  await expect(modal).toContainText('Porcentaje');
  await expect(modal.locator('app-acta-poliza .chip-estado')).toHaveText('Por registrar acta');
});

test('autorización: sin menú con la ruta, el authGuard bloquea el acceso', async ({ browser }) => {
  const sinPermisos = await browser.newContext({ bypassCSP: true });
  await aislar(sinPermisos);
  const p = await sinPermisos.newPage();
  await p.goto('/gestion-contractual/polizas/registrar');
  await expect(p.locator('.swal2-popup')).toContainText('No tiene permisos para realizar esta acción');
  await expect(p.getByText('Asociar Contratos')).toHaveCount(0);
  await sinPermisos.close();
});
