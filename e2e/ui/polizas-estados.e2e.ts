import { test, expect, BrowserContext, Page, Route } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import * as CryptoJS from 'crypto-js';
import { secretKey } from '../../src/app/core/constants/secret-key';
import { environment as environmentLocal } from '../../src/environments/environment.local';
import { CORE_MF_STUB, responderServicioExterno } from '../support/servicios-simulados';
import {
  BORRADOR,
  IDEXUD,
  MINUTA_APROBADA,
  MidPolizasSimulado,
  RECTORIA,
  ROL_SUPERVISOR,
} from '../support/mid-polizas-simulado';

test.describe.configure({ mode: 'serial' });

const MID_URL = process.env.MID_URL?.replace(/\/$/, '');
const CRUD_URL = process.env.CRUD_URL?.replace(/\/$/, '');
const REAL = !!(MID_URL && CRUD_URL);
const EVIDENCIAS = process.env.EVIDENCIAS_447;
const VIGENCIA = String(new Date().getFullYear());

const CONTRATO = 501;
const CONTRATO_BORRADOR = 502;
const CONTRATO_IDEXUD = 503;
const ENLACE = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PDF = Buffer.from('%PDF-1.4\n% acta de prueba\n');

const USUARIOS = {
  abogado: { roles: ['ABOGADO_CONTRATACION_RECTOR'], persona: 7 },
  jefe: { roles: ['JEFE_CONTRATACION_RECTOR'], persona: 8 },
  supervisor: { roles: [ROL_SUPERVISOR], persona: 9, documento: '1000000001' },
  'supervisor-2': { roles: [ROL_SUPERVISOR], persona: 10, documento: '1000000002' },
  'abogado-idexud': { roles: ['ABOGADO_CONTRATACION_IDEXUD'], persona: 11 },
} as const;
type Usuario = keyof typeof USUARIOS;

const MENU = Buffer.from(
  JSON.stringify(
    ['/gestion-contractual/polizas/registrar', '/gestion-contractual/polizas/consultar', '/gestion-contractual/polizas/listado'].map(
      (Url) => ({ Url })
    )
  )
).toString('base64');

const mid = new MidPolizasSimulado()
  .conContrato(CONTRATO, RECTORIA, MINUTA_APROBADA, ['1000000001', '1000000002'])
  .conContrato(CONTRATO_BORRADOR, RECTORIA, BORRADOR)
  .conContrato(CONTRATO_IDEXUD, IDEXUD, BORRADOR)
  .conAmparo(CONTRATO, { amparo_id: 6602, amparo: 'Cumplimiento', descripcion: 'Cumplimiento', tipo_valor_amparo_id: 2, suficiencia: '10' })
  .conAmparo(CONTRATO, { amparo_id: 6603, amparo: 'Calidad del servicio', descripcion: 'Calidad del servicio', tipo_valor_amparo_id: 2, suficiencia: '20' })
  .conAmparo(CONTRATO_IDEXUD, { amparo_id: 6602, amparo: 'Cumplimiento', descripcion: 'Cumplimiento', tipo_valor_amparo_id: 2, suficiencia: '10' });
for (const [token, u] of Object.entries(USUARIOS)) {
  mid.conUsuario(token, { roles: [...u.roles], documento: 'documento' in u ? u.documento : undefined });
}

const gestor = { subidas: 0, fallar: 0, archivos: new Map<string, string>() };
/** Consultas recibidas y error a devolver en la siguiente. */
const minuta = { actas: [] as string[], error: null as null | { Status: number; Message: string } };
const noSimuladas: string[] = [];

let context: BrowserContext;
let page: Page;
let usuarioActual: Usuario = 'abogado';
let captura = 0;

async function reenviar(route: Route, destino: string) {
  return route.fulfill({ response: await route.fetch({ url: destino }) });
}

async function responder(route: Route): Promise<void> {
  const url = new URL(route.request().url());
  const ruta = url.pathname.replace('/apioas/', '');

  if (REAL && /^gestion_contractual_mid\/(polizas|amparos-polizas|amparos-contratos)/.test(ruta)) {
    return reenviar(route, `${MID_URL}/${ruta.replace('gestion_contractual_mid/', '')}${url.search}`);
  }
  if (REAL && ruta.startsWith('gestion_contractual_crud/v1/')) {
    return reenviar(route, `${CRUD_URL}/${ruta.replace('gestion_contractual_crud/', '')}${url.search}`);
  }
  const simulada = REAL ? null : mid.responder(route, ruta, url.searchParams);
  if (simulada) return simulada;

  if (/\/acta-poliza\/contratos\/\d+$/.test(ruta)) {
    minuta.actas.push(`${ruta.split('/').pop()}${url.search}`);
    if (minuta.error) {
      // La minuta entrega los errores del acta en el cuerpo, con HTTP 200.
      const error = minuta.error;
      minuta.error = null;
      return route.fulfill({ json: { Success: false, ...error } });
    }
    return route.fulfill({ json: { Success: true, Status: 200, Data: PDF.toString('base64') } });
  }
  if (/\/document\/upload$/.test(ruta)) {
    if (gestor.fallar > 0) {
      gestor.fallar--;
      return route.fulfill({ status: 500, json: { Status: '500', Message: 'gestor caído' } });
    }
    gestor.subidas++;
    const [doc] = route.request().postDataJSON();
    const enlace = ENLACE(gestor.subidas);
    gestor.archivos.set(enlace, doc.file);
    return route.fulfill({ json: { Status: '200', res: { Id: 170500 + gestor.subidas, Enlace: enlace } } });
  }
  const documento = ruta.match(/\/document\/([0-9a-f-]{36})$/);
  if (documento) return route.fulfill({ json: { file: gestor.archivos.get(documento[1]) ?? PDF.toString('base64') } });

  const externa = responderServicioExterno(route, ruta, url.searchParams);
  if (externa) return externa;
  noSimuladas.push(`${route.request().method()} ${url.pathname}${url.search}`);
  return route.fulfill({ status: 404, json: { Success: false, Status: 404, Message: 'Ruta no simulada', Data: null } });
}

/** persona_id cifrado como lo guarda el core-mf. */
async function entrarComo(usuario: Usuario, { sinPersona = false } = {}) {
  usuarioActual = usuario;
  const u = USUARIOS[usuario];
  const user = Buffer.from(JSON.stringify({ user: { role: u.roles }, userService: { role: [] } })).toString('base64');
  const persona = sinPersona ? null : CryptoJS.AES.encrypt(JSON.stringify(u.persona), secretKey).toString();
  await page.evaluate(
    ([token, user, menu, persona]) => {
      localStorage.setItem('access_token', token as string);
      localStorage.setItem('user', user as string);
      localStorage.setItem('menu', menu as string);
      if (persona) localStorage.setItem('persona_id', persona as string);
      else localStorage.removeItem('persona_id');
    },
    [usuario, user, MENU, persona]
  );
}

async function capturar(nombre: string) {
  if (!EVIDENCIAS) return;
  await page.waitForTimeout(600);
  captura++;
  await page.screenshot({ path: join(EVIDENCIAS, `${String(captura).padStart(2, '0')}-${nombre}.png`), fullPage: true });
}

async function seleccionar(formControlName: string, opcion: string | RegExp) {
  const select = page.locator(`mat-select[formcontrolname="${formControlName}"]`);
  const elegida = page.getByRole('option', { name: opcion, exact: typeof opcion === 'string' }).first();
  await expect(async () => {
    // `force`: sin la fuente de iconos del core-mf las ligaduras tapan el select.
    await select.click({ force: true });
    await expect(elegida).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await elegida.click();
  await expect(page.locator('.cdk-overlay-backdrop-showing')).toHaveCount(0);
}

async function abrirRegistro(contrato: number) {
  await page.goto('/gestion-contractual/polizas/registrar');
  await expect(page.getByText('Asociar Contratos')).toBeVisible();
  await seleccionar('vigencia', VIGENCIA);
  await seleccionar('consecutivo', String(contrato));
}

async function abrirDetalle(contrato: number) {
  await page.goto('/gestion-contractual/polizas/consultar');
  const fila = page.getByRole('row').filter({ hasText: new RegExp(`^\\s*${contrato}\\b`) });
  await expect(fila).toBeVisible({ timeout: 30_000 });
  await fila.getByRole('button', { name: /Ver Detalles/ }).click();
  await expect(page.locator('app-acta-poliza')).toBeVisible();
}

const acta = () => page.locator('app-acta-poliza');
const chipEstado = () => acta().locator('.chip-estado');
const botonesAcciones = () => acta().locator('.acciones button');

async function confirmarSwal(texto: RegExp = /Sí|Confirmar|Aceptar|Actualizar|OK/i) {
  await page.locator('.swal2-confirm').filter({ hasText: texto }).click();
}

async function cerrarSwal() {
  await page.locator('.swal2-confirm').click();
  await expect(page.locator('.swal2-popup')).toHaveCount(0);
}

async function cargarActa(nombreBoton: RegExp, archivo = { name: 'acta-firmada.pdf', mimeType: 'application/pdf', buffer: PDF }) {
  await acta().locator('.acciones').getByRole('button', { name: nombreBoton }).click();
  await acta().locator('input[type=file]').setInputFiles(archivo);
  await acta().locator('.botones-formulario button').last().click();
  await confirmarSwal();
}

test.beforeAll(async ({ browser }) => {
  if (EVIDENCIAS) mkdirSync(EVIDENCIAS, { recursive: true });
  // bypassCSP: el root solo permite `connect-src https:` y los servicios locales son http.
  context = await browser.newContext({ bypassCSP: true, viewport: { width: 1366, height: 900 } });
  await context.route(/pruebascoreclientes.portaloas.udistrital.edu.co/, (route) =>
    route.fulfill({ contentType: 'application/javascript', body: CORE_MF_STUB })
  );
  await context.route(/autenticacion\.portaloas\.udistrital\.edu\.co\/apioas\//, responder);
  page = await context.newPage();
  await page.goto('/');
  await entrarComo('abogado');
});

test.afterAll(async () => {
  expect(noSimuladas, 'rutas sin simular').toEqual([]);
  await context.close();
});

test('registro (Rectoría): solo contratos en Minuta aprobada; guardar envía usuario y rol de la sesión', async () => {
  await page.goto('/gestion-contractual/polizas/registrar');
  await seleccionar('vigencia', VIGENCIA);
  await expect(async () => {
    await page.locator('mat-select[formcontrolname="consecutivo"]').click({ force: true });
    await expect(page.getByRole('option', { name: String(CONTRATO), exact: true })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByRole('option', { name: String(CONTRATO_IDEXUD), exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: String(CONTRATO_BORRADOR), exact: true })).toHaveCount(0);
  await page.getByRole('option', { name: String(CONTRATO), exact: true }).click();

  await page.locator('input[formcontrolname="numero_poliza"]').fill('POL-447-PRUEBA');
  await page.locator('input[formcontrolname="fecha_inicio"]').fill('15/01/2027');
  await page.locator('input[formcontrolname="fecha_fin"]').fill('15/12/2027');
  await page.locator('input[formcontrolname="fecha_expedicion"]').fill('10/01/2027');
  await page.locator('input[formcontrolname="fecha_aprobacion"]').fill('12/01/2027');
  await seleccionar('entidad_aseguradora_id', /Seguros del Estado/);
  await page.locator('textarea[formcontrolname="descripcion"]').fill('Póliza ficticia de prueba');
  await page.getByRole('button', { name: /Guardar póliza/ }).click();
  await cerrarSwal();

  if (!REAL) {
    const post = mid.llamadas.find((l) => l.metodo === 'POST' && l.ruta === 'polizas');
    expect(post?.body).toMatchObject({
      contrato_general_id: CONTRATO,
      usuario_id: 7,
      usuario_rol: 'ABOGADO_CONTRATACION_RECTOR',
      fecha_aprobacion: expect.stringMatching(/^2027-01-12/),
    });
  }
  await expect(chipEstado()).toHaveText('Por registrar acta');
  await expect(botonesAcciones()).toHaveText(['Cargar acta firmada']);
  await capturar('por-registrar-acta');
});

test('registrar amparos ya no genera, sube ni asocia el acta sin firmar', async () => {
  const subidas = gestor.subidas;
  await seleccionar('amparoSeleccionado', /Cumplimiento/);
  await page.getByRole('button', { name: /Agregar Amparo/ }).click();
  const fila = page.locator('table.amparos-table tr.mat-mdc-row');
  await expect(fila).toHaveCount(1);
  await fila.locator('input[placeholder="Ingrese el valor"]').fill('1000000');
  await fila.locator('input[placeholder="DD/MM/YYYY"]').nth(0).fill('15/01/2027');
  await fila.locator('input[placeholder="DD/MM/YYYY"]').nth(1).fill('15/12/2027');
  await page.getByRole('button', { name: /Registrar$/ }).click();
  await expect(page.locator('.swal2-popup')).toContainText('fírmela y cárguela');
  await confirmarSwal();
  await expect(page.getByText('Amparos registrados correctamente para la póliza')).toBeVisible();

  expect(gestor.subidas).toBe(subidas);
  if (!REAL) expect(mid.escrituras('POST documentos-contratos')).toEqual([]);
});

test('falla a mitad de varios amparos: dice cuál falló y cuántos quedaron; reintentar no duplica', async () => {
  test.skip(REAL, 'Fallos simulados solo con el MID simulado');
  await seleccionar('amparoSeleccionado', /Calidad del servicio/);
  await page.getByRole('button', { name: /Agregar Amparo/ }).click();
  const filas = page.locator('table.amparos-table tr.mat-mdc-row');
  await expect(filas).toHaveCount(2);
  const segunda = filas.nth(1);
  await segunda.locator('input[placeholder="Ingrese el valor"]').fill('2000000');
  await segunda.locator('input[placeholder="DD/MM/YYYY"]').nth(0).fill('15/01/2027');
  await segunda.locator('input[placeholder="DD/MM/YYYY"]').nth(1).fill('15/12/2027');
  // El primer PUT pasa y el segundo falla (MID sin respuesta del CRUD).
  mid.fallas.push({ operacion: 'PUT amparos-polizas', status: 502, veces: 1, saltar: 1 });
  const puts = mid.escrituras('PUT amparos-polizas').length;

  await page.getByRole('button', { name: /Registrar$/ }).click();
  await confirmarSwal();
  const aviso = page.locator('.error-snackbar');
  await expect(aviso).toContainText('No se pudo registrar el amparo "Calidad del servicio"');
  await expect(aviso).toContainText('Quedaron guardados 1 de 2 amparos');
  await expect(aviso).not.toContainText('..');
  await capturar('amparos-falla-a-mitad');
  expect(mid.escrituras('PUT amparos-polizas').length).toBe(puts + 2);

  await page.getByRole('button', { name: /Registrar$/ }).click();
  await confirmarSwal();
  await expect(page.getByText('Amparos registrados correctamente para la póliza')).toBeVisible();
  const poliza = mid.polizaDeContrato(CONTRATO).id;
  expect(mid.amparos.filter((a) => a.contrato_general_id === CONTRATO && a.poliza_id === poliza)).toHaveLength(2);
  expect(mid.escrituras('POST amparos-polizas')).toEqual([]);
});

test('409 del MID en amparos: si la póliza pasó a revisión mientras tanto, lo dice y queda de solo lectura', async () => {
  test.skip(REAL, 'Requiere cambiar el estado por fuera de la pantalla');
  const poliza = mid.polizaDeContrato(CONTRATO).id;
  mid.forzarEstado(poliza, 'EN_REVISION_JEFE');
  await page.getByRole('button', { name: /Registrar$/ }).click();
  await confirmarSwal();
  const aviso = page.locator('.error-snackbar');
  await expect(aviso).toContainText('La póliza está en "En revisión del jefe"');
  await expect(aviso).toContainText('Ningún amparo se modificó');
  await expect(chipEstado()).toHaveText('En revisión del jefe');
  await expect(page.getByRole('button', { name: /Registrar$/ })).toBeDisabled();
  await capturar('amparos-409');
  mid.forzarEstado(poliza, 'POR_REGISTRAR_ACTA');
  await abrirRegistro(CONTRATO);
  await expect(chipEstado()).toHaveText('Por registrar acta');
});

test('acta por póliza: se descarga con poliza_id y el número de la póliza; si la minuta falla no descarga nada', async () => {
  test.skip(REAL, 'La minuta se simula en las dos variantes; con el MID real basta la simulada');
  const poliza = mid.polizaDeContrato(CONTRATO);
  await acta().locator('.acciones').getByRole('button', { name: /Cargar acta firmada/ }).click();
  const formulario = acta().locator('.formulario-accion');
  await expect(formulario).toContainText('de la póliza N.º POL-447-PRUEBA');
  await expect(formulario).toContainText('Cargue el PDF firmado de la póliza N.º POL-447-PRUEBA');

  const descarga = page.waitForEvent('download');
  await formulario.getByRole('button', { name: /Descargar acta/ }).click();
  expect((await descarga).suggestedFilename()).toBe(`acta-aprobacion-poliza-${poliza.id}.pdf`);
  expect(minuta.actas.at(-1)).toBe(`${CONTRATO}?poliza_id=${poliza.id}`);
  await capturar('acta-descarga-con-numero');

  minuta.error = { Status: 404, Message: `Póliza ${poliza.id} no encontrada` };
  let descargas = 0;
  const contar = () => descargas++;
  page.on('download', contar);
  await formulario.getByRole('button', { name: /Descargar acta/ }).click();
  await expect(page.locator('.swal2-popup')).toContainText(
    `No se descargó el acta de la póliza N.º POL-447-PRUEBA: Póliza ${poliza.id} no encontrada.`
  );
  await capturar('acta-error-minuta');
  await cerrarSwal();
  page.off('download', contar);
  expect(descargas).toBe(0);

  await acta().locator('input[type=file]').setInputFiles({ name: 'acta-firmada.pdf', mimeType: 'application/pdf', buffer: PDF });
  await acta().locator('.botones-formulario button').last().click();
  await expect(page.locator('.swal2-popup')).toContainText('como acta firmada de la póliza N.º POL-447-PRUEBA');
  await capturar('acta-confirmacion-con-numero');
  await page.locator('.swal2-cancel').click();
  await acta().locator('.botones-formulario').getByRole('button', { name: 'Cancelar' }).click();
});

test('archivo inválido: no es PDF o está vacío; no se sube nada', async () => {
  const subidas = gestor.subidas;
  await acta().locator('.acciones').getByRole('button', { name: 'Cargar acta firmada' }).click();
  await capturar('cargar-acta-formulario');
  await acta().locator('input[type=file]').setInputFiles({ name: 'acta.docx', mimeType: 'application/msword', buffer: Buffer.from('x') });
  await expect(acta().getByRole('alert')).toHaveText('El acta debe ser un archivo PDF.');
  await acta().locator('input[type=file]').setInputFiles({ name: 'vacio.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) });
  await expect(acta().getByRole('alert')).toHaveText('El archivo está vacío.');
  await capturar('archivo-invalido');
  await acta().locator('input[type=file]').setInputFiles({ name: 'falso.pdf', mimeType: 'application/pdf', buffer: Buffer.from('no soy un pdf') });
  await acta().locator('.botones-formulario button').last().click();
  await confirmarSwal();
  await expect(acta().getByRole('alert')).toHaveText('El archivo no es un PDF válido.');
  expect(gestor.subidas).toBe(subidas);
  await acta().getByRole('button', { name: 'Cancelar' }).click();
});

test('si falla el gestor documental no llama al MID; si falla el MID, reintenta sin subir otra vez', async () => {
  test.skip(REAL, 'Fallos simulados solo con el MID simulado');
  const eventos = () => mid.escrituras('POST polizas/estados').length;
  const antes = eventos();

  gestor.fallar = 1;
  await cargarActa(/Cargar acta firmada/);
  await expect(page.locator('.swal2-popup')).toContainText('No se pudo guardar el acta en el gestor documental');
  await capturar('fallo-gestor');
  await cerrarSwal();
  expect(eventos()).toBe(antes);

  mid.fallas.push({ operacion: 'POST polizas/estados', status: 502, veces: 1 });
  const subidas = gestor.subidas;
  await acta().locator('.botones-formulario button').last().click();
  await confirmarSwal();
  await expect(page.locator('.swal2-popup')).toContainText('no se vuelve a subir');
  await capturar('fallo-mid-reintento');
  await cerrarSwal();
  expect(gestor.subidas).toBe(subidas + 1);

  await acta().locator('.botones-formulario button').last().click();
  await confirmarSwal();
  await cerrarSwal();
  expect(gestor.subidas).toBe(subidas + 1);
  expect(eventos()).toBe(antes + 2);
  await expect(chipEstado()).toHaveText('Acta registrada');
});

test('abogado carga el acta firmada: ACTA_REGISTRADA', async () => {
  test.skip(!REAL, 'Con el MID simulado ya quedó ACTA_REGISTRADA en la prueba anterior');
  await cargarActa(/Cargar acta firmada/);
  await cerrarSwal();
  await expect(chipEstado()).toHaveText('Acta registrada');
});

test('edición en ACTA_REGISTRADA: avisa, la póliza vuelve a "Por registrar acta" y los amparos son de solo lectura', async () => {
  await capturar('registrada');
  await expect(page.locator('app-amparo-contrato').getByText(/solo se modifican/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Agregar Amparo/ })).toBeDisabled();

  await page.locator('textarea[formcontrolname="descripcion"]').fill('Póliza ficticia de prueba (corregida)');
  await page.getByRole('button', { name: /Actualizar póliza/ }).click();
  await expect(page.locator('.swal2-popup')).toContainText('deberá generar, firmar y cargar el acta de nuevo');
  await capturar('aviso-edicion-registrada');
  await confirmarSwal(/Actualizar/);
  await expect(page.locator('.swal2-popup')).toContainText('El acta quedó desactualizada');
  await cerrarSwal();
  await expect(chipEstado()).toHaveText('Por registrar acta');
  await expect(acta().getByText('sin acta cargada')).toBeVisible();
  if (!REAL) {
    const put = mid.llamadas.filter((l) => l.metodo === 'PUT' && l.ruta.startsWith('polizas/')).pop();
    expect(put?.body).toMatchObject({ usuario_id: 7, usuario_rol: 'ABOGADO_CONTRATACION_RECTOR' });
  }
  await capturar('acta-desactualizada');
});

test('abogado vuelve a cargar el acta y la envía al jefe: solo lectura', async () => {
  await cargarActa(/Cargar acta firmada/);
  await cerrarSwal();
  await expect(botonesAcciones()).toHaveText(['Enviar al jefe']);
  await botonesAcciones().first().click();
  await confirmarSwal();
  await cerrarSwal();
  await expect(chipEstado()).toHaveText('En revisión del jefe');
  await expect(botonesAcciones()).toHaveCount(0);
  await expect(page.locator('input[formcontrolname="numero_poliza"]')).toBeDisabled();
  await expect(page.getByRole('button', { name: /Actualizar póliza/ })).toBeDisabled();
  await expect(page.getByText('solo se puede consultar')).toBeVisible();
  await capturar('en-revision-jefe-abogado-solo-lectura');
});

test('permisos: el jefe no entra a registrar; en el detalle ve aprobar y rechazar', async () => {
  await entrarComo('jefe');
  await page.goto('/gestion-contractual/polizas/registrar');
  await expect(page.locator('.swal2-popup')).toContainText('Registrar pólizas es del abogado');
  await capturar('jefe-sin-acceso-a-registrar');
  await cerrarSwal();
  await expect(page).toHaveURL(/polizas\/consultar/);

  await abrirDetalle(CONTRATO);
  await expect(chipEstado()).toHaveText('En revisión del jefe');
  await expect(botonesAcciones()).toHaveText(['Aprobar y cargar acta firmada', 'Rechazar']);
  await capturar('en-revision-jefe');
});

test('el jefe rechaza con motivo (obligatorio, máximo 250): RECHAZADA con historial', async () => {
  await botonesAcciones().filter({ hasText: 'Rechazar' }).click();
  const enviar = acta().locator('.botones-formulario button').last();
  await acta().locator('textarea').fill('x'.repeat(300));
  await expect(acta().locator('textarea')).toHaveValue('x'.repeat(250));
  await acta().locator('textarea').fill('Falta la firma del tomador en la póliza');
  await capturar('rechazo-motivo');
  await enviar.click();
  await confirmarSwal();
  await cerrarSwal();
  await expect(chipEstado()).toHaveText('Rechazada');
  await expect(acta().getByText('Motivo del rechazo:')).toBeVisible();
  await expect(acta().locator('.historial tbody tr').first()).toContainText('Falta la firma del tomador');
  await expect(acta().locator('.historial tbody tr').first()).toContainText('Jefe de contratación (Rectoría)');
  await capturar('rechazada');
});

test('reenvío: el abogado edita en RECHAZADA sin cambiar el estado, descarga el acta y envía la corregida', async () => {
  await entrarComo('abogado');
  await abrirRegistro(CONTRATO);
  await expect(chipEstado()).toHaveText('Rechazada');
  await expect(acta().getByText('Motivo del rechazo:')).toBeVisible();
  await expect(acta().locator('[data-nota="rechazada"]')).toBeVisible();
  await expect(botonesAcciones()).toHaveText(['Cargar acta corregida y enviar al jefe']);
  await expect(page.getByRole('button', { name: /Agregar Amparo/ })).toBeEnabled();
  await expect(page.locator('input[formcontrolname="numero_poliza"]')).toBeEnabled();

  await page.locator('textarea[formcontrolname="descripcion"]').fill('Póliza ficticia de prueba (corregida tras el rechazo)');
  await page.getByRole('button', { name: /Actualizar póliza/ }).click();
  await expect(page.locator('.swal2-popup')).not.toContainText('deberá generar, firmar y cargar el acta de nuevo');
  await cerrarSwal();
  await expect(chipEstado()).toHaveText('Rechazada');
  await expect(botonesAcciones()).toHaveText(['Cargar acta corregida y enviar al jefe']);

  await botonesAcciones().first().click();
  await expect(acta().locator('.formulario-accion')).toContainText('Descargue el acta con los datos corregidos.');
  const actas = minuta.actas.length;
  const descarga = page.waitForEvent('download');
  await acta().getByRole('button', { name: /Descargar acta/ }).click();
  await descarga;
  expect(minuta.actas.length).toBe(actas + 1);
  expect(minuta.actas.at(-1)).toContain('poliza_id=');
  await acta().locator('input[type=file]').setInputFiles({ name: 'acta-corregida.pdf', mimeType: 'application/pdf', buffer: PDF });
  await capturar('reenvio-acta-corregida');

  if (!REAL) {
    mid.fallas.push({ operacion: 'POST polizas/estados', status: 502, veces: 1 });
    const subidas = gestor.subidas;
    await acta().locator('.botones-formulario button').last().click();
    await expect(page.locator('.swal2-popup')).toContainText('acta corregida y firmada');
    await confirmarSwal();
    await expect(page.locator('.swal2-popup')).toContainText('no se vuelve a subir');
    await cerrarSwal();
    await expect(chipEstado()).toHaveText('Rechazada');
    expect(gestor.subidas).toBe(subidas + 1);
    await acta().locator('.botones-formulario button').last().click();
    await confirmarSwal();
    await cerrarSwal();
    expect(gestor.subidas).toBe(subidas + 1);
    const envio = mid.llamadas.filter((l) => l.metodo === 'POST' && l.ruta.startsWith('polizas/estados')).pop();
    expect(envio?.body).toMatchObject({ evento: 'enviar-a-jefe', documento: { documento_id: expect.any(Number) } });
  } else {
    await acta().locator('.botones-formulario button').last().click();
    await confirmarSwal();
    await cerrarSwal();
  }
  await expect(chipEstado()).toHaveText('En revisión del jefe');
  await expect(botonesAcciones()).toHaveCount(0);
  const filas = acta().locator('.historial tbody tr');
  await expect(filas.nth(0)).toContainText('En revisión del jefe');
  await expect(filas.nth(1)).toContainText('Rechazada');
  await expect(filas.nth(1)).toContainText('Falta la firma del tomador');
  await capturar('reenviada-al-jefe');
});

test('jefe rechaza otra vez y el abogado vuelve a enviar la corregida', async () => {
  await entrarComo('jefe');
  await abrirDetalle(CONTRATO);
  await botonesAcciones().filter({ hasText: 'Rechazar' }).click();
  await acta().locator('textarea').fill('El valor asegurado no coincide');
  await acta().locator('.botones-formulario button').last().click();
  await confirmarSwal();
  await cerrarSwal();
  await expect(chipEstado()).toHaveText('Rechazada');

  await entrarComo('abogado');
  await abrirDetalle(CONTRATO);
  await expect(acta().getByText('El valor asegurado no coincide').first()).toBeVisible();
  await cargarActa(/Cargar acta corregida y enviar al jefe/, { name: 'acta-corregida-2.pdf', mimeType: 'application/pdf', buffer: PDF });
  await cerrarSwal();
  await expect(chipEstado()).toHaveText('En revisión del jefe');
});

test('jefe aprueba con el PDF de las dos firmas; ante 502 pendiente ofrece "Reintentar aprobación"', async () => {
  await entrarComo('jefe');
  await abrirDetalle(CONTRATO);
  if (!REAL) {
    mid.fallas.push({
      operacion: 'POST polizas/estados',
      status: 502,
      veces: 1,
      dejarEn: 'ACTA_APROBADA_JEFE',
      Data: { pendiente: 'EN_REVISION_SUPERVISOR' },
    });
  }
  await cargarActa(/Aprobar y cargar acta firmada/, { name: 'acta-dos-firmas.pdf', mimeType: 'application/pdf', buffer: PDF });
  if (!REAL) {
    await expect(page.locator('.swal2-popup')).toContainText('Use "Reintentar aprobación"');
    await cerrarSwal();
    await expect(chipEstado()).toHaveText('Aprobada por el jefe');
    await expect(botonesAcciones()).toHaveText(['Reintentar aprobación']);
    await capturar('aprobada-jefe-reintentar');
    await botonesAcciones().first().click();
    await confirmarSwal();
  }
  await cerrarSwal();
  await expect(chipEstado()).toHaveText('En revisión del supervisor');
  await expect(botonesAcciones()).toHaveCount(0);
  await capturar('en-revision-supervisor-jefe');
});

test('409: si la póliza cambió mientras tanto, avisa y vuelve a consultar', async () => {
  test.skip(REAL, 'Requiere cambiar el estado por fuera de la pantalla');
  await entrarComo('supervisor');
  await abrirDetalle(CONTRATO);
  await expect(botonesAcciones()).toHaveText(['Aprobar acta', 'Rechazar']);
  mid.forzarEstado(mid.polizaDeContrato(CONTRATO).id, 'EN_REVISION_JEFE');
  await botonesAcciones().filter({ hasText: 'Aprobar acta' }).click();
  await confirmarSwal();
  await expect(page.locator('.swal2-popup')).toContainText('Se actualizó el estado de la póliza');
  await cerrarSwal();
  await expect(chipEstado()).toHaveText('En revisión del jefe');
  await expect(botonesAcciones()).toHaveCount(0);
  mid.forzarEstado(mid.polizaDeContrato(CONTRATO).id, 'EN_REVISION_SUPERVISOR');
});

test('supervisor deshabilitado: muestra que está pendiente su revisión, sin botones', async () => {
  test.skip(REAL, 'Requiere el MID sin POLIZA_ROL_SUPERVISOR');
  mid.supervisorHabilitado = false;
  try {
    for (const usuario of ['supervisor', 'abogado', 'jefe'] as const) {
      await entrarComo(usuario);
      await abrirDetalle(CONTRATO);
      await expect(chipEstado()).toHaveText('En revisión del supervisor');
      await expect(acta().locator('[data-nota="pendiente-supervisor"]')).toHaveText(/Pendiente la revisión del supervisor/);
      await expect(botonesAcciones()).toHaveCount(0);
    }
    await capturar('supervisor-deshabilitado');
  } finally {
    mid.supervisorHabilitado = true;
  }
});

test('supervisor: solo el principal (primer supervisor) ve las acciones', async () => {
  await entrarComo('supervisor-2');
  await abrirDetalle(CONTRATO);
  await expect(chipEstado()).toHaveText('En revisión del supervisor');
  await expect(botonesAcciones()).toHaveCount(0);
  await capturar('supervisor-no-principal');

  await entrarComo('supervisor');
  await abrirDetalle(CONTRATO);
  await expect(botonesAcciones()).toHaveText(['Aprobar acta', 'Rechazar']);
  await capturar('en-revision-supervisor-principal');
  await botonesAcciones().filter({ hasText: 'Aprobar acta' }).click();
  await confirmarSwal();
  await cerrarSwal();
  await expect(chipEstado()).toHaveText('Aprobada por el supervisor');
  await expect(botonesAcciones()).toHaveCount(0);
  await capturar('aprobada-supervisor');
});

test('aprobada: el abogado solo puede consultar (póliza y amparos de solo lectura)', async () => {
  await entrarComo('abogado');
  await abrirRegistro(CONTRATO);
  await expect(chipEstado()).toHaveText('Aprobada por el supervisor');
  await expect(page.locator('input[formcontrolname="numero_poliza"]')).toBeDisabled();
  await expect(page.getByRole('button', { name: /Actualizar póliza/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /Agregar Amparo/ })).toBeDisabled();
  await expect(botonesAcciones()).toHaveCount(0);
  await capturar('aprobada-solo-lectura');
});

test('IDEXUD conserva el comportamiento de hoy, enviando los campos nuevos', async () => {
  await entrarComo('abogado-idexud');
  await abrirRegistro(CONTRATO_IDEXUD);
  await page.locator('input[formcontrolname="numero_poliza"]').fill('POL-447-IDEXUD');
  await page.locator('input[formcontrolname="fecha_inicio"]').fill('15/01/2027');
  await page.locator('input[formcontrolname="fecha_fin"]').fill('15/12/2027');
  await page.locator('input[formcontrolname="fecha_expedicion"]').fill('10/01/2027');
  await page.locator('input[formcontrolname="fecha_aprobacion"]').fill('12/01/2027');
  await seleccionar('entidad_aseguradora_id', /Seguros del Estado/);
  await page.locator('textarea[formcontrolname="descripcion"]').fill('Póliza ficticia IDEXUD');

  await entrarComo('abogado-idexud', { sinPersona: true });
  await page.getByRole('button', { name: /Guardar póliza/ }).click();
  await expect(page.locator('.swal2-popup')).toContainText('No se encontró el usuario de la sesión');
  await capturar('sin-usuario-en-sesion');
  await cerrarSwal();
  if (!REAL) expect(mid.escrituras().filter((e) => e === 'POST polizas')).toHaveLength(1);

  await entrarComo('abogado-idexud');
  await page.getByRole('button', { name: /Guardar póliza/ }).click();
  await cerrarSwal();
  if (!REAL) {
    const post = mid.llamadas.filter((l) => l.metodo === 'POST' && l.ruta === 'polizas').pop();
    expect(post?.body).toMatchObject({ usuario_id: 11, usuario_rol: 'ABOGADO_CONTRATACION_IDEXUD' });
  }
  await expect(page.locator('app-acta-poliza')).toHaveCount(0);

  const subidas = gestor.subidas;
  await seleccionar('amparoSeleccionado', /Cumplimiento/);
  await page.getByRole('button', { name: /Agregar Amparo/ }).click();
  const fila = page.locator('table.amparos-table tr.mat-mdc-row');
  await expect(fila).toHaveCount(1);
  await fila.locator('input[placeholder="Ingrese el valor"]').fill('1000000');
  await fila.locator('input[placeholder="DD/MM/YYYY"]').nth(0).fill('15/01/2027');
  await fila.locator('input[placeholder="DD/MM/YYYY"]').nth(1).fill('15/12/2027');
  await page.getByRole('button', { name: /Registrar$/ }).click();
  await expect(page.locator('.swal2-popup')).toContainText('se generará el acta');
  await confirmarSwal();
  if (environmentLocal.TIPO_DOCUMENTO_ID_PARAMETROS.ACTA_APROBACION_POLIZA) {
    await expect(page.getByText('Póliza registrada y acta de aprobación guardada')).toBeVisible();
    expect(gestor.subidas).toBe(subidas + 1);
    expect(minuta.actas.at(-1)).toMatch(new RegExp(`^${CONTRATO_IDEXUD}\\?poliza_id=\\d+$`));
  } else {
    await expect(page.getByText('no se guardó el acta de aprobación: El tipo de documento del acta')).toBeVisible();
    expect(gestor.subidas).toBe(subidas);
  }
  await capturar('idexud-como-hoy');
});
