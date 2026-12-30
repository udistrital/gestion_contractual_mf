import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, convertToParamMap, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { RolService } from 'src/app/services/rol.service';
import { UserService } from 'src/app/services/user.service';
import { environment } from 'src/environments/environment';
import {
  edicionContratoGuard,
  MENSAJE_CONTRATO_NO_CONSULTADO,
  MENSAJE_ESTADO_NO_EDITABLE,
  MENSAJE_SIN_PERMISO_EDICION,
} from './edicion-contrato.guard';

const RECTORIA = environment.UNIDADES_EJECUTORAS.RECTORIA;
const IDEXUD = environment.UNIDADES_EJECUTORAS.IDEXUD;
const CREADOR = 6635;
const OTRO = 6397;

describe('edicionContratoGuard (entrada por URL)', () => {
  let alertas: { showErrorAlert: jest.Mock };

  function configurar(roles: string[], personaId: number, contrato: unknown, estados: any[] = []) {
    alertas = { showErrorAlert: jest.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: AlertService, useValue: alertas },
        {
          provide: ContratoGeneralCrudService,
          useValue: {
            get: jest.fn().mockReturnValue(contrato),
            getEstados: jest.fn().mockReturnValue(of({ Data: estados })),
          },
        },
        { provide: RolService, useValue: { getRol: () => roles, cargarRol: jest.fn() } },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(personaId) } },
      ],
    });
  }

  const contrato = (unidad: number, usuario_id: number | null) =>
    of({ Success: true, Data: { id: 7, unidad_ejecutora_id: unidad, usuario_id } });

  const ejecutar = (contratoId = '7') =>
    TestBed.runInInjectionContext(() =>
      edicionContratoGuard(
        { paramMap: convertToParamMap({ contratoId }) } as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot
      )
    ) as Promise<boolean | UrlTree>;

  const esConsulta = (resultado: boolean | UrlTree) =>
    resultado instanceof UrlTree &&
    TestBed.inject(Router).serializeUrl(resultado) === '/gestion-contractual/contratos/consultar';

  it('deja entrar al abogado(a) que creó el contrato', async () => {
    configurar(['ABOGADO_CONTRATACION_RECTOR'], CREADOR, contrato(RECTORIA, CREADOR));
    expect(await ejecutar()).toBe(true);
  });

  it.each(['JEFE_DEPENDENCIA', 'ASISTENTE_DEPENDENCIA'])(
    'no deja editar a %s y no consulta el contrato',
    async (rol) => {
      configurar([rol], CREADOR, contrato(RECTORIA, CREADOR));
      expect(esConsulta(await ejecutar())).toBe(true);
      expect(alertas.showErrorAlert).toHaveBeenCalledWith(MENSAJE_SIN_PERMISO_EDICION, 'No puede editar este contrato');
      const crud = TestBed.inject(ContratoGeneralCrudService);
      expect(crud.get).not.toHaveBeenCalled();
      expect(crud.getEstados).not.toHaveBeenCalled();
    }
  );

  it('con usuario_id vacío reconoce al creador por el primer estado', async () => {
    configurar(['ABOGADO_CONTRATACION_RECTOR'], CREADOR, contrato(RECTORIA, null), [{ id: 8, usuario_id: CREADOR }]);
    expect(await ejecutar()).toBe(true);
  });

  it('devuelve a la consulta a otro abogado(a) de la misma unidad', async () => {
    configurar(['ABOGADO_CONTRATACION_RECTOR'], OTRO, contrato(RECTORIA, CREADOR));
    expect(esConsulta(await ejecutar())).toBe(true);
    expect(alertas.showErrorAlert).toHaveBeenCalledWith(MENSAJE_SIN_PERMISO_EDICION, 'No puede editar este contrato');
  });

  it('devuelve a la consulta a un abogado(a) de la otra unidad', async () => {
    configurar(['ABOGADO_CONTRATACION_IDEXUD'], CREADOR, contrato(RECTORIA, CREADOR));
    expect(esConsulta(await ejecutar())).toBe(true);
  });

  it('deja entrar al jefe de contratación de la unidad', async () => {
    configurar(['JEFE_CONTRATACION_RECTOR'], OTRO, contrato(RECTORIA, CREADOR));
    expect(await ejecutar()).toBe(true);
  });

  it('devuelve a la consulta al jefe de la otra unidad', async () => {
    configurar(['JEFE_CONTRATACION_RECTOR'], OTRO, contrato(IDEXUD, CREADOR));
    expect(esConsulta(await ejecutar())).toBe(true);
  });

  it('sin creador solo entra el jefe', async () => {
    configurar(['ABOGADO_CONTRATACION_RECTOR'], CREADOR, contrato(RECTORIA, null), []);
    expect(esConsulta(await ejecutar())).toBe(true);
    TestBed.resetTestingModule();
    configurar(['JEFE_CONTRATACION_RECTOR'], OTRO, contrato(RECTORIA, null), []);
    expect(await ejecutar()).toBe(true);
  });

  it('si no se puede consultar el contrato, no deja editar', async () => {
    configurar(['JEFE_CONTRATACION_RECTOR'], OTRO, throwError(() => new Error('502')));
    expect(esConsulta(await ejecutar())).toBe(true);
    expect(alertas.showErrorAlert).toHaveBeenCalledWith(MENSAJE_CONTRATO_NO_CONSULTADO, 'No se puede editar el contrato');
  });

  it('bloquea la entrada por URL si el contrato está en revisión, incluso para el creador o el jefe', async () => {
    const enRevision = [{ id: 10, estado_interno_parametro_id: environment.ESTADOS_INTERNOS.EN_REVISION_JEFE }];
    configurar(['ABOGADO_CONTRATACION_RECTOR'], CREADOR, contrato(RECTORIA, CREADOR), enRevision);
    expect(esConsulta(await ejecutar())).toBe(true);
    expect(alertas.showErrorAlert).toHaveBeenCalledWith(MENSAJE_ESTADO_NO_EDITABLE, 'No puede editar este contrato');

    TestBed.resetTestingModule();
    configurar(['JEFE_CONTRATACION_RECTOR'], OTRO, contrato(RECTORIA, CREADOR), enRevision);
    expect(esConsulta(await ejecutar())).toBe(true);
    expect(alertas.showErrorAlert).toHaveBeenCalledWith(MENSAJE_ESTADO_NO_EDITABLE, 'No puede editar este contrato');
  });

  it('deja entrar por URL al creador si el contrato está Rechazado', async () => {
    const rechazado = [{ id: 11, estado_interno_parametro_id: environment.ESTADOS_INTERNOS.RECHAZADO }];
    configurar(['ABOGADO_CONTRATACION_RECTOR'], CREADOR, contrato(RECTORIA, CREADOR), rechazado);
    expect(await ejecutar()).toBe(true);
  });
});
