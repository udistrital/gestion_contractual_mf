import { test, expect, BrowserContext, Page, Route } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { CORE_MF_STUB, VIGENCIA_ACTUAL_ID, responderServicioExterno } from '../support/servicios-simulados';
import { ABOGADO_RECTORIA, crearContratoEnMinutaAprobada, iniciarSesion } from '../support/sesion-polizas';

/**
 * Pantallas de pólizas y actas contra el CRUD y el MID REALES (#397).
 *
 * Las peticiones a gestion_contractual_crud van a CRUD_URL y las de pólizas y
 * amparos del MID a MID_URL (MID de mid#28 apuntando a ese mismo CRUD). Se simulan
 * core-mf, Parámetros, minuta_contractual_mid y el gestor documental.
 *
 * Flujo del acta (#447): el contrato de Rectoría se crea en MINUTA_APROBADA (6817), la
 * sesión es la de un abogado de Rectoría (usuario y rol), registrar los amparos ya no guarda
 * el acta y el acta firmada se carga desde la sección del acta (registrar-acta en el MID).
 *
 * Ejecutar: CRUD_URL=http://localhost:8080/ MID_URL=http://localhost:8081/
 *           pnpm run test:e2e -- polizas-actas-crud
 */
const CRUD_URL = process.env.CRUD_URL?.replace(/\/$/, '');
const MID_URL = process.env.MID_URL?.replace(/\/$/, '');
const CONTENEDOR_BD = process.env.CRUD_DB_CONTAINER ?? 'gestion_contractual_crud_390_db';
const EVIDENCIAS = process.env.EVIDENCIAS_397 ?? join(homedir(), 'argo_repos', 'evidencias-397');
const VIGENCIA = String(new Date().getFullYear());
const DESCRIPCION_AMPARO = 'Amparo de cumplimiento de prueba';
const NUMERO_POLIZA = 'POL-PRUEBA-397';
const ACTA_PDF = 'JVBERi0xLjQK';
const ENLACE_ACTA = '00000000-0000-4000-8000-000000000000';

test.skip(!CRUD_URL || !MID_URL, 'Requiere CRUD_URL y MID_URL');
test.describe.configure({ mode: 'serial' });

const noSimuladas: string[] = [];
let context: BrowserContext;
let page: Page;
let contratoId = 0;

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
  if (/\/acta-poliza\/contratos\/\d+$/.test(ruta)) {
    return route.fulfill({ json: { Success: true, Status: 200, Data: ACTA_PDF } });
  }
  if (/\/document\/upload$/.test(ruta)) {
    return route.fulfill({ json: { Status: '200', res: { Id: 1, Enlace: ENLACE_ACTA } } });
  }
  if (ruta.endsWith(`/document/${ENLACE_ACTA}`)) return route.fulfill({ json: { file: ACTA_PDF } });
  const externa = responderServicioExterno(route, ruta, url.searchParams);
  if (externa) return externa;
  noSimuladas.push(`${route.request().method()} ${url.pathname}${url.search}`);
  return route.fulfill({ status: 404, json: { Success: false, Status: 404, Message: 'Ruta no simulada', Data: null } });
}

function sql(consulta: string): string {
  return execFileSync('docker', ['exec', CONTENEDOR_BD, 'psql', '-U', 'postgres', '-d', 'administrativa', '-tAc', consulta], {
    encoding: 'utf-8',
  }).trim();
}

async function postJson(url: string, cuerpo: unknown) {
  const respuesta = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  return respuesta.json();
}

async function seleccionar(formControlName: string, opcion: string | RegExp) {
  const select = page.locator(`mat-select[formcontrolname="${formControlName}"]`);
  const elegida = page.getByRole('option', { name: opcion }).first();
  await expect(select).not.toHaveAttribute('aria-disabled', 'true');
  // Un select sin opciones no abre: se reintenta mientras llegan.
  await expect(async () => {
    // `force`: sin la fuente de iconos del core-mf las ligaduras tapan el select.
    await select.click({ force: true });
    await expect(elegida).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await elegida.click();
  await expect(page.locator('.cdk-overlay-backdrop-showing')).toHaveCount(0);
}

async function capturar(archivo: string) {
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(EVIDENCIAS, `${archivo}.png`), fullPage: true });
}

test.beforeAll(async ({ browser }) => {
  mkdirSync(EVIDENCIAS, { recursive: true });
  contratoId = await crearContratoEnMinutaAprobada(CRUD_URL as string, VIGENCIA_ACTUAL_ID);
  await postJson(`${MID_URL}/amparos-polizas`, [
    {
      contrato_general_id: contratoId,
      amparo_id: 6602,
      suficiencia: 10,
      tipo_valor_amparo_id: 2,
      descripcion: DESCRIPCION_AMPARO,
    },
  ]);

  context = await browser.newContext({ bypassCSP: true, viewport: { width: 1440, height: 900 } });
  await context.route(/pruebascoreclientes.portaloas.udistrital.edu.co/, (route) =>
    route.fulfill({ contentType: 'application/javascript', body: CORE_MF_STUB })
  );
  await context.route(/autenticacion\.portaloas\.udistrital\.edu\.co\/apioas\//, responder);
  await context.route(/\/v1\/parametro(\?|$)/, responder);
  await iniciarSesion(context, ABOGADO_RECTORIA);
  page = await context.newPage();
});

test.afterAll(async () => {
  await context?.close();
});

test('registrar póliza: la vigencia lista los contratos y el acta firmada queda en la póliza', async () => {
  test.setTimeout(120_000);
  await page.goto('/gestion-contractual/polizas/registrar');
  await expect(page.getByText('Asociar Contratos')).toBeVisible();
  await seleccionar('vigencia', VIGENCIA);
  await seleccionar('consecutivo', String(contratoId));
  await capturar('10-poliza-contrato-por-vigencia');

  await page.locator('input[formcontrolname="numero_poliza"]').fill(NUMERO_POLIZA);
  await page.locator('input[formcontrolname="fecha_inicio"]').fill('15/01/2026');
  await page.locator('input[formcontrolname="fecha_fin"]').fill('15/12/2026');
  await page.locator('input[formcontrolname="fecha_expedicion"]').fill('10/01/2026');
  await page.locator('input[formcontrolname="fecha_aprobacion"]').fill('12/01/2026');
  await seleccionar('entidad_aseguradora_id', /Seguros del Estado/);
  await page.locator('textarea[formcontrolname="descripcion"]').fill('Póliza de prueba');
  await page.getByRole('button', { name: /Guardar póliza/ }).click();
  await expect(page.locator('.swal2-popup')).toContainText('Póliza guardada exitosamente');
  await page.locator('.swal2-confirm').click();

  await seleccionar('amparoSeleccionado', DESCRIPCION_AMPARO);
  await page.getByRole('button', { name: /Agregar Amparo/ }).click();
  const fila = page.locator('table.amparos-table tr.mat-mdc-row');
  await expect(fila).toHaveCount(1);
  await fila.locator('input[placeholder="Ingrese el valor"]').fill('17000000');
  await fila.locator('input[placeholder="DD/MM/YYYY"]').nth(0).fill('15/01/2026');
  await fila.locator('input[placeholder="DD/MM/YYYY"]').nth(1).fill('15/12/2026');
  await page.getByRole('button', { name: /Registrar$/ }).click();
  await expect(page.locator('.swal2-popup')).toContainText('¿Registrar los amparos?');
  await page.locator('.swal2-confirm').click();
  await expect(
    page.locator('.mat-mdc-snack-bar-container').filter({ hasText: 'Amparos registrados correctamente para la póliza' })
  ).toBeVisible();
  // Registrar los amparos ya no guarda el acta sin firmar (#447).
  // Solo los documentos de la póliza de este contrato: la base puede tener otros.
  const deLaPoliza = `entidad_tipo = 'poliza' and entidad_id in (select id from gestion_contractual.poliza where contrato_general_id = ${contratoId})`;
  expect(sql(`select count(*) from gestion_contractual.documento_contrato where activo and ${deLaPoliza}`)).toBe('0');

  // El abogado carga el acta firmada: el MF la sube al gestor y el MID la registra.
  const acta = page.locator('app-acta-poliza');
  await expect(acta.locator('.chip-estado')).toHaveText('Por registrar acta');
  await acta.getByRole('button', { name: 'Cargar acta firmada' }).click();
  await acta.locator('input[type=file]').setInputFiles({
    name: 'acta-firmada.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(ACTA_PDF, 'base64'),
  });
  await acta.locator('.botones-formulario button').last().click();
  await page.locator('.swal2-confirm').click();
  await expect(page.locator('.swal2-popup')).toContainText('Acta registrada');
  await page.locator('.swal2-confirm').click();
  await expect(acta.locator('.chip-estado')).toHaveText('Acta registrada');
  await capturar('11-poliza-acta-registrada');

  const polizaId = sql(`select id from gestion_contractual.poliza where contrato_general_id = ${contratoId}`);
  expect(sql(`select entidad_tipo, entidad_id, documento_enlace from gestion_contractual.documento_contrato where activo and ${deLaPoliza}`)).toBe(
    `poliza|${polizaId}|${ENLACE_ACTA}`
  );
});

test('consultar pólizas: el contrato sale por vigencia y el modal abre el acta de la póliza', async () => {
  test.setTimeout(90_000);
  await page.goto('/gestion-contractual/polizas/consultar');
  const fila = page.getByRole('row').filter({ has: page.getByRole('cell', { name: String(contratoId), exact: true }) });
  await expect(fila).toBeVisible({ timeout: 30_000 });
  await expect(fila).toContainText('Sí');
  await capturar('12-poliza-listado-por-vigencia');

  await fila.getByRole('button', { name: /Ver Detalles/ }).click();
  const modal = page.locator('mat-dialog-container');
  await expect(modal).toContainText(NUMERO_POLIZA);
  // Rectoría (#447): el detalle muestra el estado y el acta vigente que responde el MID.
  await expect(modal.locator('app-acta-poliza .chip-estado')).toHaveText('Acta registrada');
  const consulta = page.waitForRequest((r) => r.url().endsWith(`/document/${ENLACE_ACTA}`));
  const ventana = context.waitForEvent('page');
  await modal.getByRole('button', { name: /Ver acta$/ }).click();
  await consulta;
  await (await ventana).close();
  await capturar('13-poliza-detalle');
  await page.keyboard.press('Escape');
});

test('registro de actas: la vigencia lista los contratos desde el CRUD', async () => {
  await page.goto('/gestion-contractual/actas/registrar');
  await seleccionar('vigencia', VIGENCIA);
  await page.locator('mat-select[formcontrolname="consecutivoContrato"]').click({ force: true });
  await expect(page.getByRole('option', { name: String(contratoId), exact: true })).toBeVisible();
  await capturar('14-acta-contrato-por-vigencia');
  await page.keyboard.press('Escape');
  expect(noSimuladas, 'peticiones sin simular').toEqual([]);
});
