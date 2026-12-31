import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PasoInfoGeneralComponent } from './paso-info-general.component';
import { ParametrosService } from 'src/app/services/parametros.service';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { VigenciaService } from 'src/app/services/vigencia.service';
import { RolService } from 'src/app/services/rol.service';
import { UserService } from 'src/app/services/user.service';
import { PolizasService } from 'src/app/services/polizas.service';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { NgZone } from '@angular/core';
import { HttpErrorManager } from 'src/app/managers/errorManager';
import { environment } from 'src/environments/environment';

describe('PasoInfoGeneralComponent', () => {
  let component: PasoInfoGeneralComponent;
  let fixture: ComponentFixture<PasoInfoGeneralComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [PasoInfoGeneralComponent],
      providers: [
        {
          provide: ParametrosService,
          useValue: {
            get: jest.fn().mockReturnValue(of({ Status: '200', Data: { Id: 1, Data: [] } })),
            getParametrosPorTipo: jest.fn().mockResolvedValue({}),
            getParametroPorPadreIdyTipoId: jest.fn().mockReturnValue([]),
          },
        },
        {
          provide: AlertService,
          useValue: {
            showErrorAlert: jest.fn(),
            showSuccessAlert: jest.fn(),
          },
        },
        { provide: RolService, useValue: { getRol: () => [], rolesDeSesion: async () => [], cargarRol: jest.fn().mockResolvedValue(undefined) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PasoInfoGeneralComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('PasoInfoGeneralComponent: guardado', () => {
  let fixture: ComponentFixture<PasoInfoGeneralComponent>;
  let component: PasoInfoGeneralComponent;
  let crud: Record<string, jest.Mock>;
  let mid: Record<string, jest.Mock>;
  let vigencias: Record<string, jest.Mock>;
  let polizas: Record<string, jest.Mock>;

  const respuesta = (Status: number) => of({ Success: true, Status, Data: { id: 42 } });

  const existente = { id: 42, unidad_ejecutora_id: 1 };

  async function montar(datos?: any, roles: string[] = ['ABOGADO_CONTRATACION_RECTOR']) {
    mid = {
      postConsecutivo: jest.fn().mockReturnValue(of({ Success: true, Status: 200, Data: '27' })),
      postEstadoContrato: jest
        .fn()
        .mockReturnValue(of({ Success: true, Status: 201, Data: { estado: { id: 5 }, numero_contrato: null } })),
    };
    vigencias = { vigenciaActualId: jest.fn().mockReturnValue(of(9001)) };
    polizas = {
      getAmparos: jest.fn().mockReturnValue(of({ Success: true, Data: [] })),
      deleteAmparo: jest.fn().mockReturnValue(of({ Success: true })),
    };
    crud = {
      post: jest.fn().mockReturnValue(respuesta(201)),
      put: jest.fn().mockReturnValue(respuesta(200)),
      postEstadoContrato: jest.fn().mockReturnValue(respuesta(201)),
    };
    TestBed.configureTestingModule({
      declarations: [PasoInfoGeneralComponent],
      providers: [
        { provide: AlertService, useValue: { showErrorAlert: jest.fn(), showSuccessAlert: jest.fn() } },
        { provide: RolService, useValue: { getRol: () => roles, rolesDeSesion: async () => roles } },
        {
          provide: ParametrosService,
          useValue: {
            getParametrosPorTipo: jest.fn().mockResolvedValue({}),
            getParametroPorPadreIdyTipoId: jest.fn().mockReturnValue([]),
          },
        },
        { provide: ContratoGeneralCrudService, useValue: crud },
        { provide: ContratoGeneralMidService, useValue: mid },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(1) } },
        { provide: VigenciaService, useValue: vigencias },
        { provide: PolizasService, useValue: polizas },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PasoInfoGeneralComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('contratoGeneral', datos);
    fixture.detectChanges();
    await fixture.whenStable();
    // ngOnInit espera las unidades permitidas (async/await nativo, fuera de whenStable).
    await new Promise((resuelto) => setTimeout(resuelto));
    fixture.detectChanges();
    jest.spyOn(component.formInfoGeneral, 'invalid', 'get').mockReturnValue(false);
  }

  async function guardar() {
    component.guardarYContinuar();
    await new Promise((resuelto) => setTimeout(resuelto));
  }

  it('en un contrato nuevo pide consecutivo, hace POST y registra el estado inicial', async () => {
    await montar();
    await guardar();
    expect(mid['postConsecutivo']).toHaveBeenCalledTimes(1);
    expect(crud['post']).toHaveBeenCalledWith(expect.objectContaining({ consecutivo_elaboracion: '27' }));
    expect(crud['put']).not.toHaveBeenCalled();
    // El estado inicial sale de la máquina de estados (C1) y se registra en el MID.
    expect(mid['postEstadoContrato']).toHaveBeenCalledWith(42, {
      usuario_id: 1,
      usuario_rol: 'ABOGADO_CONTRATACION_RECTOR',
      estado_parametro_id: environment.ESTADOS_GENERALES.POR_SUSCRIBIR,
      estado_interno_parametro_id: environment.ESTADOS_INTERNOS.BORRADOR,
    });
    expect(crud['postEstadoContrato']).not.toHaveBeenCalled();
  });

  it('con una sola unidad permitida (el select la deja deshabilitada) registra en esa unidad', async () => {
    await montar();
    component.formInfoGeneral.get('unidadEjecutoraId')?.disable();
    await guardar();
    expect(mid['postConsecutivo']).toHaveBeenCalledTimes(1);
    expect(crud['post']).toHaveBeenCalledWith(
      expect.objectContaining({ unidad_ejecutora_id: environment.UNIDADES_EJECUTORAS.RECTORIA })
    );
    expect(mid['postEstadoContrato']).toHaveBeenCalledTimes(1);
  });

  it('sin el rol de abogado(a) de la unidad no pide consecutivo ni crea el contrato', async () => {
    await montar(undefined, ['JEFE_CONTRATACION_RECTOR']);
    await guardar();
    expect(mid['postConsecutivo']).not.toHaveBeenCalled();
    expect(crud['post']).not.toHaveBeenCalled();
    expect(mid['postEstadoContrato']).not.toHaveBeenCalled();
    expect(component.guardando()).toBe(false);
    expect(TestBed.inject(AlertService).showErrorAlert).toHaveBeenCalled();
  });

  it('si el MID no registra el estado inicial, avisa en lugar de mostrar éxito', async () => {
    await montar();
    mid['postEstadoContrato'].mockReturnValue(
      throwError(() => ({ status: 403, details: { Message: 'Rol no autorizado' } }))
    );
    await guardar();
    expect(TestBed.inject(AlertService).showSuccessAlert).not.toHaveBeenCalled();
    expect(TestBed.inject(AlertService).showErrorAlert).toHaveBeenCalledWith(
      expect.stringContaining('Rol no autorizado'),
      'Estado inicial no registrado'
    );
  });

  it('en un contrato existente hace PUT al mismo id, sin consecutivo, sin POST y sin otro estado', async () => {
    await montar(existente);
    const guardado = jest.fn();
    component.contratoGuardado.subscribe(guardado);
    await guardar();
    expect(crud['put']).toHaveBeenCalledTimes(1);
    expect(crud['put'].mock.calls[0][0]).toBe(42);
    expect(crud['put'].mock.calls[0][1]).not.toHaveProperty('consecutivo_elaboracion');
    expect(crud['post']).not.toHaveBeenCalled();
    expect(mid['postConsecutivo']).not.toHaveBeenCalled();
    expect(mid['postEstadoContrato']).not.toHaveBeenCalled();
    expect(guardado).toHaveBeenCalledWith(42);
  });

  it('un perfil de contratista que deja de aplicar se envía como null', async () => {
    await montar({ ...existente, perfil_contratista_id: 7 });
    component.formInfoGeneral.get('perfilContratistaId')?.disable();
    await guardar();
    expect(crud['put'].mock.calls[0][1]).toEqual(expect.objectContaining({ perfil_contratista_id: null }));
  });

  it.each([
    ['0', false],
    ['1', true],
  ])('aplica póliza %s se envía como el booleano %s', async (valor, esperado) => {
    await montar();
    component.formInfoGeneral.patchValue({ aplicaPoliza: valor });
    await guardar();
    expect(crud['post'].mock.calls[0][0].aplica_poliza).toBe(esperado);
  });

  it('no guarda de nuevo hasta que llega el contrato recargado', async () => {
    await montar();
    await guardar();
    expect(component.guardando()).toBe(true);

    await guardar();
    expect(mid['postConsecutivo']).toHaveBeenCalledTimes(1);
    expect(crud['post']).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('contratoGeneral', existente);
    fixture.detectChanges();
    expect(component.guardando()).toBe(false);

    await guardar();
    expect(crud['post']).toHaveBeenCalledTimes(1);
    expect(crud['put']).toHaveBeenCalledTimes(1);
  });

  it('permite reintentar si falla el guardado', async () => {
    await montar();
    crud['post'].mockReturnValue(throwError(() => new Error('falló')));
    await guardar();
    expect(component.guardando()).toBe(false);
  });

  it('guarda vigencia_id y la envía al consecutivo como entero', async () => {
    await montar();
    const unidad = component.formInfoGeneral.value.unidadEjecutoraId || component.unidadesEjecutoras[0]?.Id;
    await guardar();
    expect(mid['postConsecutivo']).toHaveBeenCalledWith({ unidad_ejecutora_id: Number(unidad), vigencia_id: 9001 });
    expect(crud['post']).toHaveBeenCalledWith(expect.objectContaining({ vigencia_id: 9001 }));
  });

  describe('lo escrito sin guardar al recargar el contrato (#450, D15)', () => {
    const plazo = () => component.formInfoGeneral.get('plazoEjecucion');
    const escribirPlazo = (valor: number) => {
      plazo()?.setValue(valor);
      plazo()?.markAsDirty();
    };
    const recargar = (contrato: any) => {
      fixture.componentRef.setInput('contratoGeneral', contrato);
      fixture.detectChanges();
    };

    it('guardar otro paso no pisa el plazo escrito y sin guardar', async () => {
      await montar({ ...existente, plazo_ejecucion: 5 });
      expect(plazo()?.value).toBe(5);
      escribirPlazo(8);
      recargar({ ...existente, plazo_ejecucion: 5, objeto: 'Guardado en el paso 3' });
      expect(plazo()?.value).toBe(8);
    });

    it('después de guardar el paso, la recarga muestra lo guardado', async () => {
      await montar({ ...existente, plazo_ejecucion: 5 });
      escribirPlazo(8);
      await guardar();
      expect(component.formInfoGeneral.dirty).toBe(false);
      recargar({ ...existente, plazo_ejecucion: 9 });
      expect(plazo()?.value).toBe(9);
    });

    it('otro contrato se carga aunque haya cambios sin guardar', async () => {
      await montar({ ...existente, plazo_ejecucion: 5 });
      escribirPlazo(8);
      recargar({ id: 43, unidad_ejecutora_id: 1, plazo_ejecucion: 3 });
      expect(plazo()?.value).toBe(3);
    });
  });

  describe('selectores deshabilitados por tener una sola opción', () => {
    // app-searchable-select deshabilita el control cuando la lista trae una sola opción
    // (la unidad ejecutora de un abogado con una sola unidad permitida).
    const UNIDAD = 6818;

    function unaSolaOpcion(control: string, valor: number) {
      const ctrl = component.formInfoGeneral.get(control)!;
      ctrl.setValue(valor);
      ctrl.disable({ emitEvent: false });
    }

    it('el consecutivo y el POST envían la unidad ejecutora', async () => {
      await montar();
      unaSolaOpcion('unidadEjecutoraId', UNIDAD);
      await guardar();
      expect(mid['postConsecutivo']).toHaveBeenCalledWith({ unidad_ejecutora_id: UNIDAD, vigencia_id: 9001 });
      expect(crud['post']).toHaveBeenCalledWith(
        expect.objectContaining({ unidad_ejecutora_id: UNIDAD, consecutivo_elaboracion: '27' })
      );
    });

    it('el POST envía los demás selectores de una sola opción', async () => {
      await montar();
      unaSolaOpcion('unidadEjecutoraId', UNIDAD);
      unaSolaOpcion('tipologiaEspecificaId', 31);
      unaSolaOpcion('regimenContratacionId', 5);
      await guardar();
      expect(crud['post']).toHaveBeenCalledWith(
        expect.objectContaining({ tipologia_especifica_id: 31, regimen_contratacion_id: 5 })
      );
    });

    it('al editar, el PUT envía la unidad y los selectores deshabilitados', async () => {
      await montar(existente);
      unaSolaOpcion('unidadEjecutoraId', UNIDAD);
      unaSolaOpcion('modalidadSeleccionId', 5);
      await guardar();
      expect(crud['put']).toHaveBeenCalledWith(
        42,
        expect.objectContaining({ unidad_ejecutora_id: UNIDAD, modalidad_seleccion_id: 5 })
      );
    });

    it('un campo que no aplica (deshabilitado a propósito) se sigue enviando como null', async () => {
      await montar();
      unaSolaOpcion('unidadEjecutoraId', UNIDAD);
      const perfil = component.formInfoGeneral.get('perfilContratistaId')!;
      perfil.setValue(7);
      perfil.disable({ emitEvent: false });
      await guardar();
      expect(crud['post']).toHaveBeenCalledWith(expect.objectContaining({ perfil_contratista_id: null }));
    });
  });

  it.each([
    ['no trae la vigencia', () => of(null)],
    ['falla', () => throwError(() => new Error('falló'))],
  ])('si Parámetros %s no guarda el contrato y avisa', async (_caso, respuestaVigencia) => {
    await montar();
    vigencias['vigenciaActualId'].mockReturnValue(respuestaVigencia());
    await guardar();
    expect(TestBed.inject(AlertService).showErrorAlert).toHaveBeenCalledWith(
      'No se encontró la vigencia del año actual en Parámetros. El contrato no se guardó.',
      'Error al consultar la vigencia'
    );
    expect(mid['postConsecutivo']).not.toHaveBeenCalled();
    expect(crud['post']).not.toHaveBeenCalled();
    expect(component.guardando()).toBe(false);
  });

  it('editar no consulta la vigencia', async () => {
    await montar(existente);
    await guardar();
    expect(vigencias['vigenciaActualId']).not.toHaveBeenCalled();
    expect(crud['put'].mock.calls[0][1]).not.toHaveProperty('vigencia_id');
  });

  it('permite reintentar si falla el consecutivo', async () => {
    await montar();
    mid['postConsecutivo'].mockReturnValue(throwError(() => new Error('falló')));
    await guardar();
    expect(component.guardando()).toBe(false);
    expect(crud['post']).not.toHaveBeenCalled();
  });

  it('aplica póliza sin valor se envía como null', async () => {
    await montar();
    component.formInfoGeneral.get('aplicaPoliza')?.reset();
    await guardar();
    expect(crud['post'].mock.calls[0][0].aplica_poliza).toBeNull();
  });

  describe('reintento del consecutivo', () => {
    // El RequestManager entrega el error como {status, message, details}.
    const choque = () => throwError(() => ({ status: 409, message: 'Conflicto', details: null }));

    it('ante un 409 pide otro consecutivo, reintenta el POST una vez y guarda', async () => {
      await montar();
      mid['postConsecutivo']
        .mockReturnValueOnce(of({ Success: true, Status: 200, Data: '27' }))
        .mockReturnValueOnce(of({ Success: true, Status: 200, Data: '28' }));
      crud['post'].mockReturnValueOnce(choque()).mockReturnValueOnce(respuesta(201));
      await guardar();
      expect(mid['postConsecutivo']).toHaveBeenCalledTimes(2);
      expect(crud['post']).toHaveBeenCalledTimes(2);
      expect(crud['post'].mock.calls[1][0]).toEqual(expect.objectContaining({ consecutivo_elaboracion: '28', vigencia_id: 9001 }));
      expect(mid['postEstadoContrato']).toHaveBeenCalledTimes(1);
      // Solo el resultado final: éxito, sin alerta de error por el primer 409.
      expect(TestBed.inject(AlertService).showSuccessAlert).toHaveBeenCalledTimes(1);
      expect(TestBed.inject(AlertService).showErrorAlert).not.toHaveBeenCalled();
    });

    it('si el 409 se repite no reintenta más y muestra un error claro', async () => {
      await montar();
      crud['post'].mockReturnValue(choque());
      await guardar();
      expect(mid['postConsecutivo']).toHaveBeenCalledTimes(2);
      expect(crud['post']).toHaveBeenCalledTimes(2);
      expect(mid['postEstadoContrato']).not.toHaveBeenCalled();
      expect(TestBed.inject(AlertService).showErrorAlert).toHaveBeenCalledTimes(1);
      expect(TestBed.inject(AlertService).showErrorAlert).toHaveBeenCalledWith(
        expect.stringContaining('mismo consecutivo'),
        'Error al asignar el consecutivo'
      );
      expect(TestBed.inject(AlertService).showSuccessAlert).not.toHaveBeenCalled();
      expect(component.guardando()).toBe(false);
    });

    it('ante un 400 (respuesta genérica del CRUD) no reintenta', async () => {
      await montar();
      crud['post'].mockReturnValue(throwError(() => ({ status: 400, message: 'Solicitud incorrecta', details: null })));
      await guardar();
      expect(mid['postConsecutivo']).toHaveBeenCalledTimes(1);
      expect(crud['post']).toHaveBeenCalledTimes(1);
      expect(TestBed.inject(AlertService).showErrorAlert).toHaveBeenCalledWith(
        'Ocurrió un error al guardar los datos',
        'Error al guardar los datos'
      );
    });

    it('al editar un 409 no pide consecutivo', async () => {
      await montar(existente);
      crud['put'].mockReturnValue(choque());
      await guardar();
      expect(mid['postConsecutivo']).not.toHaveBeenCalled();
      expect(crud['put']).toHaveBeenCalledTimes(1);
    });
  });

  it('preselecciona la vigencia del año actual si existe en los parámetros', async () => {
    const anioActual = String(new Date().getFullYear());
    await montar();
    jest.spyOn(TestBed.inject(ParametrosService), 'getParametrosPorTipo').mockResolvedValue({
      121: [
        { Id: 8888, Nombre: anioActual },
        { Id: 7777, Nombre: String(Number(anioActual) - 1) },
      ] as any,
    });
    await (component as any).loadInitialData();
    expect(component.formInfoGeneral.value.vigenciaId).toBe(8888);
  });

  it('permite al usuario elegir una vigencia distinta y la envía al consecutivo y al POST', async () => {
    await montar();
    component.formInfoGeneral.patchValue({ vigenciaId: 9999 });
    await guardar();
    expect(mid['postConsecutivo']).toHaveBeenCalledWith(expect.objectContaining({ vigencia_id: 9999 }));
    expect(crud['post']).toHaveBeenCalledWith(expect.objectContaining({ vigencia_id: 9999 }));
  });

  it('deshabilita el selector de vigencia cuando el contrato ya existe', async () => {
    await montar(existente);
    expect(component.formInfoGeneral.get('vigenciaId')?.disabled).toBe(true);
  });

  it('al editar con aplica_poliza en No (0) desactiva los amparos activos del contrato', async () => {
    await montar(existente);
    polizas['getAmparos'].mockReturnValue(
      of({ Success: true, Data: [{ id: 101 }, { id: 102 }] })
    );
    component.formInfoGeneral.get('aplicaPoliza')?.enable();
    component.formInfoGeneral.get('aplicaPoliza')?.setValue('0');

    await guardar();

    expect(polizas['getAmparos']).toHaveBeenCalledWith(
      expect.objectContaining({ query: 'contrato_general_id.id:42,activo:true' })
    );
    expect(polizas['deleteAmparo']).toHaveBeenCalledTimes(2);
    expect(polizas['deleteAmparo']).toHaveBeenCalledWith(101);
    expect(polizas['deleteAmparo']).toHaveBeenCalledWith(102);
  });

  describe('póliza de Sí a No cuando falla la desactivación de amparos (#450)', () => {
    async function pasarANo() {
      await montar(existente);
      component.formInfoGeneral.get('aplicaPoliza')?.enable();
      component.formInfoGeneral.get('aplicaPoliza')?.setValue('0');
    }
    const alertas = () => TestBed.inject(AlertService) as unknown as Record<string, jest.Mock>;

    it('si un DELETE falla avisa el error, no muestra "Datos guardados" y no avanza', async () => {
      await pasarANo();
      polizas['getAmparos'].mockReturnValue(of({ Success: true, Data: [{ id: 101 }, { id: 102 }] }));
      polizas['deleteAmparo'].mockImplementation((id: number) =>
        id === 102 ? throwError(() => ({ status: 500 })) : of({ Success: true })
      );
      const avanza = jest.fn();
      component.nextStep.subscribe(avanza);

      await guardar();

      expect(polizas['deleteAmparo']).toHaveBeenCalledTimes(2);
      expect(alertas()['showSuccessAlert']).not.toHaveBeenCalled();
      expect(alertas()['showErrorAlert']).toHaveBeenCalledWith(
        expect.stringContaining('no se pudieron desactivar los amparos'),
        'Amparos sin desactivar'
      );
      expect(avanza).not.toHaveBeenCalled();
      expect(component.guardando()).toBe(false);
    });

    it('si falla la consulta de amparos también avisa el error', async () => {
      await pasarANo();
      polizas['getAmparos'].mockReturnValue(throwError(() => ({ status: 502 })));

      await guardar();

      expect(polizas['deleteAmparo']).not.toHaveBeenCalled();
      expect(alertas()['showSuccessAlert']).not.toHaveBeenCalled();
      expect(alertas()['showErrorAlert']).toHaveBeenCalledWith(expect.any(String), 'Amparos sin desactivar');
    });

    it('al reintentar solo desactiva los que siguen activos y entonces sí confirma', async () => {
      await pasarANo();
      polizas['getAmparos'].mockReturnValueOnce(of({ Success: true, Data: [{ id: 101 }, { id: 102 }] }));
      polizas['deleteAmparo'].mockImplementation((id: number) =>
        id === 102 ? throwError(() => ({ status: 500 })) : of({ Success: true })
      );
      await guardar();

      // El 101 ya quedó inactivo: la consulta del reintento solo trae el 102.
      polizas['getAmparos'].mockReturnValueOnce(of({ Success: true, Data: [{ id: 102 }] }));
      polizas['deleteAmparo'].mockReset().mockReturnValue(of({ Success: true }));
      const avanza = jest.fn();
      component.nextStep.subscribe(avanza);
      await guardar();

      expect(polizas['deleteAmparo']).toHaveBeenCalledTimes(1);
      expect(polizas['deleteAmparo']).toHaveBeenCalledWith(102);
      expect(crud['put']).toHaveBeenCalledTimes(2);
      expect(crud['post']).not.toHaveBeenCalled();
      expect(alertas()['showSuccessAlert']).toHaveBeenCalledWith(expect.any(String), 'Datos guardados');
      expect(avanza).toHaveBeenCalledTimes(1);
    });
  });

  it('al editar con aplica_poliza en Sí (1) no desactiva amparos existentes', async () => {
    await montar(existente);
    polizas['getAmparos'].mockReturnValue(
      of({ Success: true, Data: [{ id: 101 }] })
    );
    component.formInfoGeneral.get('aplicaPoliza')?.enable();
    component.formInfoGeneral.get('aplicaPoliza')?.setValue('1');

    await guardar();

    expect(polizas['getAmparos']).not.toHaveBeenCalled();
    expect(polizas['deleteAmparo']).not.toHaveBeenCalled();
  });
});

/** Cuerpo del 403 de AutorizacionUnidadService en el MID. */
const respuestaMid403 = (Message: string) => ({ Success: false, Status: 403, Message, Data: null });

/**
 * Error tal como lo propaga RequestManager: HttpErrorManager.handleError arma
 * `{ status, message, details }` con el cuerpo de la respuesta en `details`.
 * 'todos' evita la alerta global (Swal) en la prueba.
 */
function errorDelServidor(status: number, cuerpo: unknown) {
  const zona = { run: (fn: () => unknown) => fn() } as unknown as NgZone;
  return new HttpErrorManager(zona).handleError(new HttpErrorResponse({ status, error: cuerpo }), 'todos');
}

describe('PasoInfoGeneralComponent: unidades ejecutoras permitidas', () => {
  const RECTORIA = 6818;
  const IDEXUD = 6819;
  let fixture: ComponentFixture<PasoInfoGeneralComponent>;
  let component: PasoInfoGeneralComponent;
  let crud: Record<string, jest.Mock>;
  let alertas: Record<string, jest.Mock>;

  async function montar(
    roles: string[],
    opciones: { contrato?: any; ueNavegacion?: number; visualizacion?: boolean } = {}
  ) {
    window.history.replaceState(
      opciones.ueNavegacion ? { unidadEjecutoraId: opciones.ueNavegacion } : null,
      ''
    );
    crud = {
      post: jest.fn().mockReturnValue(of({ Success: true, Status: 201, Data: { id: 42 } })),
      put: jest.fn(),
      postEstadoContrato: jest.fn().mockReturnValue(of({})),
    };
    alertas = { showErrorAlert: jest.fn(), showSuccessAlert: jest.fn(), showAlert: jest.fn() };
    TestBed.configureTestingModule({
      declarations: [PasoInfoGeneralComponent],
      providers: [
        { provide: AlertService, useValue: alertas },
        { provide: RolService, useValue: { getRol: () => roles, rolesDeSesion: async () => roles } },
        {
          provide: ParametrosService,
          useValue: {
            getParametrosPorTipo: jest.fn().mockResolvedValue({
              146: [
                { Id: RECTORIA, Nombre: 'Rectoría' },
                { Id: IDEXUD, Nombre: 'IDEXUD' },
                { Id: 7001, Nombre: 'Otra unidad' },
              ],
            }),
            getParametroPorPadreIdyTipoId: jest.fn().mockReturnValue([]),
          },
        },
        { provide: ContratoGeneralCrudService, useValue: crud },
        {
          provide: ContratoGeneralMidService,
          useValue: { postConsecutivo: jest.fn().mockReturnValue(of({ Success: true, Status: 200, Data: '1' })) },
        },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(1) } },
        { provide: VigenciaService, useValue: { vigenciaActualId: jest.fn().mockReturnValue(of(9001)) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PasoInfoGeneralComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('contratoGeneral', opciones.contrato);
    fixture.componentRef.setInput('viewMode', !!opciones.visualizacion);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resuelto) => setTimeout(resuelto));
    fixture.detectChanges();
  }

  const ids = () => component.unidadesEjecutoras.map((u) => u.Id);

  afterEach(() => window.history.replaceState(null, ''));

  it.each([
    ['ABOGADO_CONTRATACION_RECTOR', RECTORIA],
    ['ABOGADO_CONTRATACION_IDEXUD', IDEXUD],
  ])('con el rol %s solo ofrece su unidad y la deja seleccionada', async (rol, unidad) => {
    await montar([rol]);
    expect(ids()).toEqual([unidad]);
    expect(component.formInfoGeneral.value.unidadEjecutoraId).toBe(unidad);
    expect(component.sinUnidadPermitida).toBe(false);
  });

  it.each(['JEFE_CONTRATACION_RECTOR', 'JEFE_CONTRATACION_IDEXUD'])(
    'con el rol %s ofrece todas las unidades y preselecciona la que llega del modal',
    async (rol) => {
      await montar([rol], { ueNavegacion: IDEXUD });
      expect(ids()).toEqual([RECTORIA, IDEXUD, 7001]);
      expect(component.formInfoGeneral.value.unidadEjecutoraId).toBe(IDEXUD);
      expect(component.sinUnidadPermitida).toBe(false);
    }
  );

  it('no agrega la unidad que llega del modal si el usuario no la tiene permitida', async () => {
    await montar(['ABOGADO_CONTRATACION_RECTOR'], { ueNavegacion: IDEXUD });
    expect(ids()).toEqual([RECTORIA]);
    expect(component.formInfoGeneral.value.unidadEjecutoraId).toBe(RECTORIA);
  });

  it('con las dos unidades ofrece ambas y preselecciona la que llega del modal', async () => {
    await montar(['ABOGADO_CONTRATACION_RECTOR', 'ABOGADO_CONTRATACION_IDEXUD'], { ueNavegacion: IDEXUD });
    expect(ids()).toEqual([RECTORIA, IDEXUD]);
    expect(component.formInfoGeneral.value.unidadEjecutoraId).toBe(IDEXUD);
  });

  it('con las dos unidades y sin unidad del modal no preselecciona ninguna', async () => {
    await montar(['ABOGADO_CONTRATACION_RECTOR', 'ABOGADO_CONTRATACION_IDEXUD']);
    expect(ids()).toEqual([RECTORIA, IDEXUD]);
    expect(component.formInfoGeneral.value.unidadEjecutoraId).toBeNull();
  });

  it('sin unidad permitida no muestra el catálogo, avisa y no guarda', async () => {
    await montar(['ADMIN_ARGO']);
    expect(ids()).toEqual([]);
    expect(component.sinUnidadPermitida).toBe(true);
    expect(fixture.nativeElement.querySelector('.aviso-sin-unidad')?.textContent).toContain(
      'no tiene una unidad ejecutora autorizada'
    );

    component.guardarYContinuar();
    await new Promise((resuelto) => setTimeout(resuelto));
    expect(alertas['showErrorAlert']).toHaveBeenCalledWith(
      expect.stringContaining('no tiene una unidad ejecutora autorizada'),
      'Sin unidad ejecutora autorizada'
    );
    expect(crud['post']).not.toHaveBeenCalled();
  });

  it('un contrato existente conserva y muestra su unidad aunque no esté entre las permitidas', async () => {
    await montar(['ABOGADO_CONTRATACION_RECTOR'], { contrato: { id: 42, unidad_ejecutora_id: IDEXUD } });
    expect(ids()).toEqual([RECTORIA, IDEXUD]);
    expect(component.formInfoGeneral.value.unidadEjecutoraId).toBe(IDEXUD);
    expect(component.sinUnidadPermitida).toBe(false);
  });

  it('en visualización sin roles muestra la unidad guardada sin el aviso', async () => {
    await montar([], { contrato: { id: 42, unidad_ejecutora_id: RECTORIA }, visualizacion: true });
    expect(ids()).toEqual([RECTORIA]);
    expect(component.sinUnidadPermitida).toBe(false);
  });

  it('conserva y envía unidad_ejecutora_id incluso si SearchableSelect deshabilitó el control al haber una sola unidad (#430)', async () => {
    await montar(['ABOGADO_CONTRATACION_RECTOR']);
    component.formInfoGeneral.get('unidadEjecutoraId')?.disable({ emitEvent: false });
    jest.spyOn(component.formInfoGeneral, 'invalid', 'get').mockReturnValue(false);

    component.guardarYContinuar();
    await new Promise((resuelto) => setTimeout(resuelto));

    expect(crud['post']).toHaveBeenCalledWith(
      expect.objectContaining({ unidad_ejecutora_id: RECTORIA })
    );
  });

  it('impide guardar si se manipula unidadEjecutoraId hacia una unidad no autorizada y muestra error ante un 403 del servidor (#430)', async () => {
    await montar(['ABOGADO_CONTRATACION_RECTOR']);
    jest.spyOn(component.formInfoGeneral, 'invalid', 'get').mockReturnValue(false);
    component.formInfoGeneral.patchValue({ unidadEjecutoraId: IDEXUD });

    component.guardarYContinuar();
    await new Promise((resuelto) => setTimeout(resuelto));

    expect(crud['post']).not.toHaveBeenCalled();
    expect(alertas['showErrorAlert']).toHaveBeenCalledWith(
      expect.stringContaining('No tiene permisos'),
      'Unidad ejecutora no autorizada'
    );

    alertas['showErrorAlert'].mockClear();
    component.formInfoGeneral.patchValue({ unidadEjecutoraId: RECTORIA });
    crud['post'].mockReturnValue(
      errorDelServidor(403, respuestaMid403('No tiene permisos para operar contratos en la unidad ejecutora indicada'))
    );

    component.guardarYContinuar();
    await new Promise((resuelto) => setTimeout(resuelto));

    expect(alertas['showErrorAlert']).toHaveBeenCalledWith(
      'No tiene permisos para operar contratos en la unidad ejecutora indicada',
      'Unidad ejecutora no autorizada'
    );
  });

  describe('mensaje del 403 del MID al guardar (#439)', () => {
    it('al crear muestra el Message del MID y no el objeto de la respuesta', async () => {
      await montar(['ABOGADO_CONTRATACION_RECTOR']);
      jest.spyOn(component.formInfoGeneral, 'invalid', 'get').mockReturnValue(false);
      const mensaje = 'Su usuario no tiene una unidad ejecutora autorizada para registrar contratos';
      crud['post'].mockReturnValue(errorDelServidor(403, respuestaMid403(mensaje)));

      component.guardarYContinuar();
      await new Promise((resuelto) => setTimeout(resuelto));

      expect(alertas['showErrorAlert']).toHaveBeenCalledTimes(1);
      expect(alertas['showErrorAlert']).toHaveBeenCalledWith(mensaje, 'Unidad ejecutora no autorizada');
      expect(alertas['showErrorAlert'].mock.calls[0][0]).not.toContain('[object Object]');
      expect(component.guardando()).toBe(false);
    });

    it('al editar muestra el Message del MID del PUT', async () => {
      await montar(['ABOGADO_CONTRATACION_RECTOR'], { contrato: { id: 42, unidad_ejecutora_id: RECTORIA } });
      jest.spyOn(component.formInfoGeneral, 'invalid', 'get').mockReturnValue(false);
      const mensaje = 'No tiene permisos para modificar un contrato perteneciente a otra unidad ejecutora';
      crud['put'].mockReturnValue(errorDelServidor(403, respuestaMid403(mensaje)));

      component.guardarYContinuar();
      await new Promise((resuelto) => setTimeout(resuelto));

      expect(crud['put']).toHaveBeenCalledWith(42, expect.anything());
      expect(alertas['showErrorAlert']).toHaveBeenCalledWith(mensaje, 'Unidad ejecutora no autorizada');
    });

    it('si la respuesta no trae Message muestra el texto por defecto', async () => {
      await montar(['ABOGADO_CONTRATACION_RECTOR']);
      jest.spyOn(component.formInfoGeneral, 'invalid', 'get').mockReturnValue(false);
      crud['post'].mockReturnValue(errorDelServidor(403, { code: '900908', message: 'Resource forbidden' }));

      component.guardarYContinuar();
      await new Promise((resuelto) => setTimeout(resuelto));

      expect(alertas['showErrorAlert']).toHaveBeenCalledWith(
        'No tiene permisos para operar contratos en la unidad ejecutora indicada.',
        'Unidad ejecutora no autorizada'
      );
    });
  });
});

describe('PasoInfoGeneralComponent: selectores ajustados (#436)', () => {
  const RECTORIA = environment.UNIDADES_EJECUTORAS.RECTORIA;
  const IDEXUD = environment.UNIDADES_EJECUTORAS.IDEXUD;

  async function montarConCatalogos(opciones: {
    roles?: string[];
    viewMode?: boolean;
    contrato?: any;
    procedimientos?: Array<{ Id: number; Nombre: string }>;
    tiposContrato?: Array<{ Id: number; Nombre: string; ParametroPadreId?: { Id: number } }>;
  } = {}) {
    const crud = {
      post: jest.fn().mockReturnValue(of({ Success: true, Status: 201, Data: { id: 77 } })),
      put: jest.fn().mockReturnValue(of({ Success: true, Status: 200, Data: { id: 77 } })),
    };
    const mid = {
      postConsecutivo: jest.fn().mockReturnValue(of({ Success: true, Status: 200, Data: '15' })),
      postEstadoContrato: jest
        .fn()
        .mockReturnValue(of({ Success: true, Status: 201, Data: { estado: { id: 5 } } })),
    };
    const parametros = {
      getParametrosPorTipo: jest.fn().mockResolvedValue({
        [environment.UNIDAD_EJECUTORA_ID]: [
          { Id: RECTORIA, Nombre: 'Rectoría' },
          { Id: IDEXUD, Nombre: 'IDEXUD' },
        ],
        [environment.REGIMEN_CONTRATACION_ID]: [
          { Id: 1, Nombre: '1 - Ley 80 de 1993' },
          { Id: 55, Nombre: '5 - Estatuto de Contratación Universidad Distrital (Acuerdo 03)' },
        ],
        [environment.PROCEDIMIENTO_ID]: opciones.procedimientos ?? [
          { Id: 10, Nombre: '1 - Licitación' },
          { Id: 66, Nombre: '6 - Otros' },
        ],
        [environment.VIGENCIA_ID]: [{ Id: 9001, Nombre: String(new Date().getFullYear()) }],
      }),
      getParametroPorPadreIdyTipoId: jest.fn().mockReturnValue(
        opciones.tiposContrato ?? [
          { Id: 6546, Nombre: 'Contrato de Prestación de Servicios Profesionales' },
          { Id: 6542, Nombre: 'Contrato de Comisión de Estudios' },
        ]
      ),
    };

    TestBed.configureTestingModule({
      declarations: [PasoInfoGeneralComponent],
      providers: [
        { provide: AlertService, useValue: { showErrorAlert: jest.fn(), showSuccessAlert: jest.fn(), showAlert: jest.fn() } },
        { provide: RolService, useValue: { getRol: () => opciones.roles ?? ['ABOGADO_CONTRATACION_RECTOR'], rolesDeSesion: async () => opciones.roles ?? ['ABOGADO_CONTRATACION_RECTOR'] } },
        { provide: ParametrosService, useValue: parametros },
        { provide: ContratoGeneralCrudService, useValue: crud },
        { provide: ContratoGeneralMidService, useValue: mid },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(1) } },
        { provide: VigenciaService, useValue: { vigenciaActualId: jest.fn().mockReturnValue(of(9001)) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });

    const fixture = TestBed.createComponent(PasoInfoGeneralComponent);
    const component = fixture.componentInstance;
    if (opciones.contrato) {
      fixture.componentRef.setInput('contratoGeneral', opciones.contrato);
    }
    if (opciones.viewMode) {
      fixture.componentRef.setInput('viewMode', true);
    }
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resuelto) => setTimeout(resuelto));
    fixture.detectChanges();
    return { fixture, component, crud };
  }

  it('no exige procedimientoId en el formulario y envía automáticamente el ID de "6 - Otros"', async () => {
    const { fixture, component, crud } = await montarConCatalogos();
    expect(fixture.nativeElement.textContent).not.toContain('Procedimiento (Código de trámite)');
    component.formInfoGeneral.patchValue({
      tipoCompromisoId: environment.CONTRATO_ID,
      tipoContratoId: 6546,
      perfilContratistaId: 1,
      fechaSuscripcionEstudios: '2026-01-15',
      modalidadSeleccionId: 3,
      tipologiaEspecificaId: 4,
      plazoEjecucion: 6,
      unidadEjecucionId: 1,
    });
    expect(component.formInfoGeneral.valid).toBe(true);

    component.guardarYContinuar();
    await new Promise((resuelto) => setTimeout(resuelto));
    expect(crud.post).toHaveBeenCalledWith(expect.objectContaining({ procedimiento_id: 66 }));
  });

  it('si el catálogo de procedimientos no trae "6 - Otros", envía null sin bloquear el guardado', async () => {
    const { component, crud } = await montarConCatalogos({ procedimientos: [] });
    component.formInfoGeneral.patchValue({
      tipoCompromisoId: environment.CONTRATO_ID,
      tipoContratoId: 6546,
      perfilContratistaId: 1,
      fechaSuscripcionEstudios: '2026-01-15',
      modalidadSeleccionId: 3,
      tipologiaEspecificaId: 4,
      plazoEjecucion: 6,
      unidadEjecucionId: 1,
    });
    expect(component.formInfoGeneral.valid).toBe(true);

    component.guardarYContinuar();
    await new Promise((resuelto) => setTimeout(resuelto));
    expect(crud.post).toHaveBeenCalledWith(expect.objectContaining({ procedimiento_id: null }));
  });

  it('deja únicamente Estatuto de Contratación (Acuerdo 03) y lo preselecciona para Rectoría e IDEXUD', async () => {
    const rectoria = await montarConCatalogos({ roles: ['ABOGADO_CONTRATACION_RECTOR'] });
    expect(rectoria.component.regimenesContratacion.map((r) => r.Id)).toEqual([55]);
    expect(rectoria.component.formInfoGeneral.getRawValue().regimenContratacionId).toBe(55);

    TestBed.resetTestingModule();
    const idexud = await montarConCatalogos({ roles: ['ABOGADO_CONTRATACION_IDEXUD'] });
    expect(idexud.component.regimenesContratacion.map((r) => r.Id)).toEqual([55]);
    expect(idexud.component.formInfoGeneral.getRawValue().regimenContratacionId).toBe(55);
  });

  it('excluye Contrato de Comisión de Estudios en registro/edición y lo conserva en viewMode', async () => {
    const edicion = await montarConCatalogos();
    edicion.component.CargartipoContratoIds(environment.CONTRATO_ID);
    expect(edicion.component.tiposContratos.map((t) => t.Id)).toEqual([6546]);

    TestBed.resetTestingModule();
    const vista = await montarConCatalogos({
      viewMode: true,
      contrato: { id: 77, unidad_ejecutora_id: RECTORIA, tipo_contrato_id: 6542 },
    });
    vista.component.CargartipoContratoIds(environment.CONTRATO_ID);
    expect(vista.component.tiposContratos.map((t) => t.Id)).toEqual([6546, 6542]);
  });

  it('emite unidadEjecutoraChange al seleccionar la unidad ejecutora', async () => {
    const { component } = await montarConCatalogos({
      roles: ['ABOGADO_CONTRATACION_RECTOR', 'ABOGADO_CONTRATACION_IDEXUD'],
    });
    const emitidas: Array<number | null> = [];
    component.unidadEjecutoraChange.subscribe((ue) => emitidas.push(ue));

    component.formInfoGeneral.patchValue({ unidadEjecutoraId: IDEXUD });
    expect(emitidas).toEqual([IDEXUD]);
  });

  it('al editar un contrato con Comisión de Estudios limpia tipoContratoId tras patchValue y corrige régimen histórico', async () => {
    const edicion = await montarConCatalogos({
      contrato: {
        id: 88,
        unidad_ejecutora_id: RECTORIA,
        tipo_compromiso_id: environment.CONTRATO_ID,
        tipo_contrato_id: 6542,
        regimen_contratacion_id: 1,
        modalidad_seleccion_id: 3,
        tipologia_especifica_id: 4,
        plazo_ejecucion: 6,
        unidad_ejecucion_id: 1,
      },
    });

    expect(edicion.component.tiposContratos.map((t) => t.Id)).toEqual([6546]);
    expect(edicion.component.formInfoGeneral.getRawValue().tipoContratoId).toBeNull();
    expect(edicion.component.formInfoGeneral.getRawValue().regimenContratacionId).toBe(55);
    expect(edicion.component.formInfoGeneral.valid).toBe(false);

    TestBed.resetTestingModule();
    const vista = await montarConCatalogos({
      viewMode: true,
      contrato: {
        id: 89,
        unidad_ejecutora_id: RECTORIA,
        tipo_compromiso_id: environment.CONTRATO_ID,
        tipo_contrato_id: 6542,
        regimen_contratacion_id: 1,
      },
    });

    expect(vista.component.tiposContratos.map((t) => t.Id)).toEqual([6546, 6542]);
    expect(vista.component.formInfoGeneral.getRawValue().tipoContratoId).toBe(6542);
    expect(vista.component.formInfoGeneral.getRawValue().regimenContratacionId).toBe(1);
  });
});
