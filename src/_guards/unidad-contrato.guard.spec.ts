import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, convertToParamMap, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { RolService } from 'src/app/services/rol.service';
import { environment } from 'src/environments/environment';
import { MENSAJE_UNIDAD_NO_CONSULTADA, MENSAJE_UNIDAD_SIN_ROL, unidadContratoGuard } from './unidad-contrato.guard';

const RECTORIA = environment.UNIDADES_EJECUTORAS.RECTORIA;
const IDEXUD = environment.UNIDADES_EJECUTORAS.IDEXUD;

/** #450: la edición se abre solo si el usuario tiene rol en la unidad del contrato. */
describe('unidadContratoGuard', () => {
  let alertas: { showErrorAlert: jest.Mock };
  let get: jest.Mock;

  function configurar(roles: string[], respuesta: unknown) {
    alertas = { showErrorAlert: jest.fn() };
    get = jest.fn().mockReturnValue(respuesta);
    TestBed.configureTestingModule({
      providers: [
        { provide: AlertService, useValue: alertas },
        { provide: ContratoGeneralCrudService, useValue: { get } },
        { provide: RolService, useValue: { getRol: () => roles, cargarRol: jest.fn() } },
      ],
    });
  }

  const contratoDe = (unidad: number | null) => of({ Success: true, Data: { id: 7, unidad_ejecutora_id: unidad } });

  async function entrar(contratoId = '7'): Promise<boolean | UrlTree> {
    const ruta = { paramMap: convertToParamMap({ contratoId }) } as ActivatedRouteSnapshot;
    return TestBed.runInInjectionContext(
      () => unidadContratoGuard(ruta, {} as RouterStateSnapshot) as Promise<boolean | UrlTree>
    );
  }

  const aConsulta = (resultado: boolean | UrlTree) =>
    resultado instanceof UrlTree &&
    TestBed.inject(Router).serializeUrl(resultado) === '/gestion-contractual/contratos/consultar';

  describe.each([
    ['abogado de Rectoría', ['ABOGADO_CONTRATACION_RECTOR'], { [RECTORIA]: true, [IDEXUD]: false }],
    ['abogado de IDEXUD', ['ABOGADO_CONTRATACION_IDEXUD'], { [RECTORIA]: false, [IDEXUD]: true }],
    ['abogado de las dos unidades', ['ABOGADO_CONTRATACION_RECTOR', 'ABOGADO_CONTRATACION_IDEXUD'], { [RECTORIA]: true, [IDEXUD]: true }],
    ['jefe de Rectoría', ['JEFE_CONTRATACION_RECTOR'], { [RECTORIA]: true, [IDEXUD]: false }],
    ['jefe de IDEXUD', ['JEFE_CONTRATACION_IDEXUD'], { [RECTORIA]: false, [IDEXUD]: true }],
    ['abogado de Rectoría que también es ordenador', ['ABOGADO_CONTRATACION_RECTOR', 'ORDENADOR_DEL_GASTO'], { [RECTORIA]: true, [IDEXUD]: false }],
    ['ordenador del gasto (sin rol en ninguna unidad)', ['ORDENADOR_DEL_GASTO'], { [RECTORIA]: false, [IDEXUD]: false }],
  ])('%s', (_nombre, roles, esperado) => {
    it.each([
      ['Rectoría', RECTORIA],
      ['IDEXUD', IDEXUD],
    ])('contrato de %s', async (_unidad, unidad) => {
      configurar(roles, contratoDe(unidad));
      const resultado = await entrar();
      expect(get).toHaveBeenCalledWith(7);
      if (esperado[unidad]) {
        expect(resultado).toBe(true);
        expect(alertas.showErrorAlert).not.toHaveBeenCalled();
      } else {
        expect(aConsulta(resultado)).toBe(true);
        expect(alertas.showErrorAlert).toHaveBeenCalledWith(MENSAJE_UNIDAD_SIN_ROL, 'Unidad ejecutora no autorizada');
      }
    });
  });

  it.each([
    ['falla la consulta del contrato', throwError(() => ({ status: 502 }))],
    ['el contrato no existe', throwError(() => ({ status: 404 }))],
    ['el contrato no trae unidad ejecutora', contratoDe(null)],
  ])('si %s no deja editar y lo explica', async (_caso, respuesta) => {
    configurar(['ABOGADO_CONTRATACION_RECTOR'], respuesta);
    const resultado = await entrar();
    expect(aConsulta(resultado)).toBe(true);
    expect(alertas.showErrorAlert).toHaveBeenCalledWith(MENSAJE_UNIDAD_NO_CONSULTADA, 'No se puede editar el contrato');
  });

  it('sin id de contrato en la URL no consulta y no deja editar', async () => {
    configurar(['ABOGADO_CONTRATACION_RECTOR'], contratoDe(RECTORIA));
    const resultado = await entrar('abc');
    expect(get).not.toHaveBeenCalled();
    expect(aConsulta(resultado)).toBe(true);
  });
});
