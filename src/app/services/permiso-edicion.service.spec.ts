import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ContratoGeneralCrudService } from './contrato-general-crud.service';
import { esEstadoEditableContrato, PermisoEdicionService, puedeEditarContrato } from './permiso-edicion.service';
import { RolService } from './rol.service';
import { UserService } from './user.service';
import { encrypt } from '../utils/util-encrypt';

const RECTORIA = environment.UNIDADES_EJECUTORAS.RECTORIA;
const IDEXUD = environment.UNIDADES_EJECUTORAS.IDEXUD;
const CREADOR = 6635;
const OTRO = 6397;

describe('puedeEditarContrato', () => {
  it.each([
    ['el abogado(a) que lo creó', ['ABOGADO_CONTRATACION_RECTOR'], CREADOR, CREADOR, true],
    ['otro abogado(a) de la misma unidad', ['ABOGADO_CONTRATACION_RECTOR'], OTRO, CREADOR, false],
    ['un abogado(a) de la otra unidad, aunque sea el creador', ['ABOGADO_CONTRATACION_IDEXUD'], CREADOR, CREADOR, false],
    ['el jefe de contratación de la unidad', ['JEFE_CONTRATACION_RECTOR'], OTRO, CREADOR, true],
    ['el jefe de contratación de la otra unidad', ['JEFE_CONTRATACION_IDEXUD'], OTRO, CREADOR, false],
    ['sin creador, el abogado(a)', ['ABOGADO_CONTRATACION_RECTOR'], CREADOR, null, false],
    ['sin creador, el jefe de la unidad', ['JEFE_CONTRATACION_RECTOR'], OTRO, null, true],
    ['sin persona en la sesión', ['ABOGADO_CONTRATACION_RECTOR'], null, CREADOR, false],
    ['el ordenador del gasto', ['ORDENADOR_DEL_GASTO'], CREADOR, CREADOR, false],
  ])('%s → %s', (_caso, roles, personaId, creadorId, esperado) => {
    expect(puedeEditarContrato({ roles, personaId, unidadId: RECTORIA, creadorId })).toBe(esperado);
  });

  it('en IDEXUD aplica lo mismo con sus roles', () => {
    expect(puedeEditarContrato({ roles: ['JEFE_CONTRATACION_IDEXUD'], personaId: OTRO, unidadId: IDEXUD, creadorId: null })).toBe(true);
    expect(
      puedeEditarContrato({ roles: ['ABOGADO_CONTRATACION_IDEXUD'], personaId: CREADOR, unidadId: IDEXUD, creadorId: CREADOR })
    ).toBe(true);
  });
});

describe('PermisoEdicionService', () => {
  let crud: { get: jest.Mock; getEstados: jest.Mock };
  let servicio: PermisoEdicionService;

  function configurar(roles: string[], contrato: any, estados: any[]) {
    crud = {
      get: jest.fn().mockReturnValue(of({ Data: contrato })),
      getEstados: jest.fn().mockReturnValue(of({ Data: estados })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ContratoGeneralCrudService, useValue: crud },
        { provide: RolService, useValue: { getRol: () => roles, rolesDeSesion: async () => roles, cargarRol: jest.fn().mockResolvedValue(undefined) } },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(CREADOR) } },
      ],
    });
    servicio = TestBed.inject(PermisoEdicionService);
  }

  it('toma el creador de usuario_id del contrato sin consultar los estados', async () => {
    configurar(['ABOGADO_CONTRATACION_RECTOR'], { id: 9, unidad_ejecutora_id: RECTORIA, usuario_id: CREADOR }, []);
    expect(await servicio.contratoConCreador(9)).toEqual({ unidadId: RECTORIA, creadorId: CREADOR });
    expect(crud.getEstados).not.toHaveBeenCalled();
  });

  it('con usuario_id vacío toma el usuario del primer estado', async () => {
    configurar(['ABOGADO_CONTRATACION_RECTOR'], { id: 9, unidad_ejecutora_id: RECTORIA, usuario_id: null }, [
      { id: 8, usuario_id: CREADOR },
    ]);
    expect(await servicio.contratoConCreador(9)).toEqual({ unidadId: RECTORIA, creadorId: CREADOR });
    expect(crud.getEstados).toHaveBeenCalledWith({
      query: 'contrato_general_id.id:9',
      sortby: 'id',
      order: 'asc',
      limit: 1,
    });
  });

  it('sin usuario_id ni estados no hay creador', async () => {
    configurar(['ABOGADO_CONTRATACION_RECTOR'], { id: 6, unidad_ejecutora_id: RECTORIA, usuario_id: null }, []);
    expect(await servicio.contratoConCreador(6)).toEqual({ unidadId: RECTORIA, creadorId: null });
  });

  it('al jefe de la unidad no le hace falta el creador', async () => {
    configurar(['JEFE_CONTRATACION_RECTOR'], { id: 6, unidad_ejecutora_id: RECTORIA, usuario_id: null }, []);
    expect(await servicio.contratoConCreador(6)).toEqual({ unidadId: RECTORIA, creadorId: null });
    expect(crud.getEstados).not.toHaveBeenCalled();
  });

  it('si el contrato no trae unidad ejecutora, lanza error', async () => {
    configurar(['ABOGADO_CONTRATACION_RECTOR'], { id: 6 }, []);
    await expect(servicio.contratoConCreador(6)).rejects.toThrow();
  });

  it('estadoActual consulta el estado actual activo y esEstadoEditableContrato solo permite Borrador y Rechazado', async () => {
    configurar(['ABOGADO_CONTRATACION_RECTOR'], { id: 9 }, [
      { id: 12, estado_interno_parametro_id: environment.ESTADOS_INTERNOS.EN_REVISION_JEFE },
    ]);
    expect(await servicio.estadoActual(9)).toBe(environment.ESTADOS_INTERNOS.EN_REVISION_JEFE);
    expect(crud.getEstados).toHaveBeenCalledWith({
      query: 'contrato_general_id.id:9,actual:true,activo:true',
      sortby: 'fecha_creacion,id',
      order: 'desc',
      limit: 1,
    });
    expect(esEstadoEditableContrato(null)).toBe(true);
    expect(esEstadoEditableContrato(environment.ESTADOS_INTERNOS.BORRADOR)).toBe(true);
    expect(esEstadoEditableContrato(environment.ESTADOS_INTERNOS.RECHAZADO)).toBe(true);
    expect(esEstadoEditableContrato(environment.ESTADOS_INTERNOS.EN_REVISION_JEFE)).toBe(false);
    expect(esEstadoEditableContrato(environment.ESTADOS_INTERNOS.APROBADO_JEFE)).toBe(false);
  });
});

describe('PermisoEdicionService: roles de la sesión', () => {
  function iniciarSesion(roles: string[], personaId: number) {
    localStorage.setItem('user', btoa(JSON.stringify({ user: { role: roles }, userService: { role: [] } })));
    localStorage.setItem('persona_id', encrypt(JSON.stringify(personaId)));
  }

  function servicio(): PermisoEdicionService {
    TestBed.configureTestingModule({
      providers: [{ provide: ContratoGeneralCrudService, useValue: { get: jest.fn(), getEstados: jest.fn() } }],
    });
    return TestBed.inject(PermisoEdicionService);
  }

  afterEach(() => {
    localStorage.removeItem('user');
    localStorage.removeItem('persona_id');
  });

  it.each([
    [['ABOGADO_CONTRATACION_RECTOR'], ['JEFE_CONTRATACION_RECTOR']],
    [['JEFE_CONTRATACION_RECTOR'], ['ABOGADO_CONTRATACION_RECTOR']],
  ])('si la sesión cambia de %j a %j con la pestaña abierta, roles y persona salen de la nueva', async (antes, despues) => {
    iniciarSesion(antes, CREADOR);
    const permisos = servicio();
    await TestBed.inject(RolService).cargarRol();
    iniciarSesion(despues, OTRO);
    expect(await permisos.roles()).toEqual(despues);
    expect(await permisos.personaId()).toBe(OTRO);
  });

  it('con la sesión sin cambios devuelve sus roles', async () => {
    iniciarSesion(['ABOGADO_CONTRATACION_RECTOR'], CREADOR);
    const permisos = servicio();
    await TestBed.inject(RolService).cargarRol();
    expect(await permisos.roles()).toEqual(['ABOGADO_CONTRATACION_RECTOR']);
  });

  it('si no se pueden leer los roles de la sesión no devuelve los que quedaron en memoria', async () => {
    iniciarSesion(['JEFE_CONTRATACION_RECTOR'], CREADOR);
    const permisos = servicio();
    await TestBed.inject(RolService).cargarRol();
    localStorage.setItem('user', 'no-es-base64');
    expect(await permisos.roles()).toEqual([]);
  });
});
