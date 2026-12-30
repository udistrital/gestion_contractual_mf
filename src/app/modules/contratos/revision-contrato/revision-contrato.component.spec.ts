import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { RevisionContratoComponent } from './revision-contrato.component';
import { GestorDocumentalService } from 'src/app/services/gestor-documental.service';
import { MatDialog } from '@angular/material/dialog';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { GestionContractualCrudService } from 'src/app/services/gestion-contractual-crud.service';
import { environment } from 'src/environments/environment';
import { MinutasMidService } from 'src/app/services/minuta-mid.service';
import { RolService } from 'src/app/services/rol.service';
import { UserService } from 'src/app/services/user.service';
import { Observable, Subject, of, throwError } from 'rxjs';
import { NO_ERRORS_SCHEMA } from '@angular/core';

// EN_REVISION_CONTRAPARTES y MINUTA_APROBADA aún no existen en Parámetros (id 0: envío a firma
// y cierre inactivos). Se simulan sus ids para probar la firma de las partes en Rectoría como quedará.
const ID_CONTRAPARTES = 99997;
const ID_MINUTA_APROBADA = 99996;
jest.mock('src/environments/environment', () => {
  const real = jest.requireActual('src/environments/environment').environment;
  return {
    environment: {
      ...real,
      ESTADOS_INTERNOS: {
        ...real.ESTADOS_INTERNOS,
        EN_REVISION_CONTRAPARTES: 99997,
        MINUTA_APROBADA: 99996,
        // IDEXUD (matriz v5): estados nuevos aún sin id en Parámetros.
        EN_REVISION_SUPERVISOR: 99001,
        APROBADO_SUPERVISOR: 99002,
        EN_REVISION_ABOGADO: 99003,
        APROBADO_ABOGADO: 99004,
        FIRMADO_JEFE: 99005,
        EN_VALIDACION_FIRMA_SUPERVISOR: 99006,
        VALIDADA_SUPERVISOR: 99007,
      },
    },
  };
});

describe('RevisionContratoComponent', () => {
  let component: RevisionContratoComponent;
  let fixture: ComponentFixture<RevisionContratoComponent>;

  const mockCrudService = {
    get: jest
      .fn()
      .mockReturnValue(
        of({ Success: true, Status: '200', Data: { unidad_ejecutora_id: 1 } })
      ),
    getEstados: jest.fn().mockReturnValue(of({ Success: true, Status: '200', Data: [] })),
    postEstadoContrato: jest.fn().mockReturnValue(of({ Success: true, Status: '201', Data: { id: 3 } })),
  };

  const mockGestionCrudService = {
    getDocumentos: jest.fn().mockReturnValue(of({ Success: true, Status: '200', Data: [] })),
  };

  const mockMinutasMidService = {
    getMinutaPdf: jest.fn().mockReturnValue(of('JVBERi0xLjQK')),
  };

  const mockGestorDocumentalService = {
    getDocumento: jest.fn().mockReturnValue(of({ file: 'JVBERi0xLjQK...' })),
  };

  const mockRolService = {
    getRol: jest.fn().mockReturnValue(['JEFE_CONTRATACION_RECTOR']),
  };

  const mockUserService = {
    getPersonaId: jest.fn().mockResolvedValue(1),
  };

  const mockAlertService = {
    showErrorAlert: jest.fn(),
    showSuccessAlert: jest.fn(),
    showConfirmAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [RevisionContratoComponent],
      providers: [
        { provide: MatDialog, useValue: { open: jest.fn() } },
        { provide: AlertService, useValue: mockAlertService },
        { provide: ContratoGeneralCrudService, useValue: mockCrudService },
        { provide: GestionContractualCrudService, useValue: mockGestionCrudService },
        { provide: ContratoGeneralMidService, useValue: {} },
        { provide: GestorDocumentalService, useValue: mockGestorDocumentalService },
        { provide: MinutasMidService, useValue: mockMinutasMidService },
        { provide: RolService, useValue: mockRolService },
        { provide: UserService, useValue: mockUserService },
      ],
    });
    fixture = TestBed.createComponent(RevisionContratoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('registro de estados en el CRUD', () => {
    beforeEach(() => {
      component.contrato_general_id = 42;
      jest.clearAllMocks();
    });

    it('consulta los estados del contrato del más reciente al más antiguo', () => {
      component.cargarDatosIniciales();
      expect(mockCrudService.getEstados).toHaveBeenCalledWith({
        query: 'contrato_general_id.id:42,activo:true',
        sortby: 'fecha_creacion,id',
        order: 'desc',
        limit: 0,
      });
    });

    it('toma la minuta vigente por entidad_tipo, entidad_id y tipo, la más reciente', () => {
      mockGestionCrudService.getDocumentos.mockReturnValueOnce(
        of({ Success: true, Status: '200', Data: [{ id: 9, documento_enlace: 'uid-9' }] })
      );
      component.estadoInternoActual = environment.ESTADOS_INTERNOS.APROBADO_JEFE;
      component.getMinuta();
      expect(mockGestionCrudService.getDocumentos).toHaveBeenCalledWith({
        query:
          'entidad_tipo:contrato_general,entidad_id:42,' +
          `tipo_documento_id:${environment.TIPO_DOCUMENTO_ID_PARAMETROS.MINUTA},activo:true`,
        sortby: 'fecha_creacion,id',
        order: 'desc',
        limit: 1,
      });
      expect(mockGestorDocumentalService.getDocumento).toHaveBeenCalledWith('uid-9');
    });

    it('el modal de la minuta recibe el usuario y el rol con los que se registra', () => {
      (TestBed.inject(MatDialog).open as jest.Mock).mockReturnValue({ afterClosed: () => of(null) });
      jest.spyOn(component, 'getRolPorEstado').mockReturnValue('ORDENADOR_DEL_GASTO');
      component.usuario_id = 7;

      component.abrirModalCargarArchivo();

      const { datos } = (TestBed.inject(MatDialog).open as jest.Mock).mock.calls[0][1].data;
      expect(datos).toEqual(expect.objectContaining({ usuario_id: 7, usuario_rol: 'ORDENADOR_DEL_GASTO' }));
    });

  });
});

describe('RevisionContratoComponent: contratos de otro ordenador', () => {
  it.each([
    [true, true],
    [false, false],
    [undefined, false],
  ])('con ordenador_propio %p muestra los botones: %p', (ordenador_propio, esperado) => {
    const getContratos = jest.fn().mockReturnValue(of({ Data: [{ id: 42, ordenador_propio }] }));
    const component: any = Object.create(RevisionContratoComponent.prototype);
    Object.assign(component, {
      contratoGeneralMidService: { getContratos },
      contrato_general_id: 42,
      unidad_ejecutora_id: environment.UNIDADES_EJECUTORAS.RECTORIA,
      estadoInternoActual: environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR,
      historialEstados: [],
      roles: ['ORDENADOR_DEL_GASTO'],
    });
    component.getTextosMensajes();
    expect(getContratos).toHaveBeenCalledWith({ id: 42 });
    expect(component.mostrarBotones).toBe(esperado);
  });
});

describe('RevisionContratoComponent: estados y número de contrato desde el MID', () => {
  const { RECTORIA } = environment.UNIDADES_EJECUTORAS;
  const { EN_REVISION_JEFE, APROBADO_JEFE } = environment.ESTADOS_INTERNOS;
  const { SUSCRITO, POR_SUSCRIBIR } = environment.ESTADOS_GENERALES;
  const JEFE = 'JEFE_CONTRATACION_RECTOR';
  const textos = { enviado: 'El contrato fue enviado a firma del ordenador del gasto y del contratista' };
  // El jefe de Rectoría aprueba y envía a firma de las partes (C5 + C7, dos estados en un
  // clic); el envío pasa a SUSCRITO y el MID asigna el número. Del más reciente al más
  // antiguo, como el CRUD.
  const enRevisionDelJefe = () => ({ Data: [{ estado_interno_parametro_id: EN_REVISION_JEFE }] });
  const respuesta = (numero_contrato: string | null, id = 1) => of({ Data: { estado: { id }, numero_contrato } });

  let crud: Record<string, jest.Mock>;
  let mid: Record<string, jest.Mock>;
  let alertas: Record<string, jest.Mock>;

  function montar(contrato: Record<string, unknown>, roles: string[] = [JEFE]) {
    crud = {
      get: jest.fn().mockReturnValue(of({ Data: { unidad_ejecutora_id: RECTORIA, ...contrato } })),
      getEstados: jest.fn().mockReturnValue(of(enRevisionDelJefe())),
      put: jest.fn(),
      postEstadoContrato: jest.fn(),
    };
    mid = { getContratos: jest.fn().mockReturnValue(of({ Data: [{ ordenador_propio: true }] })), postEstadoContrato: jest.fn().mockReturnValue(respuesta('7')) };
    alertas = {
      showErrorAlert: jest.fn(),
      showSuccessAlert: jest.fn(),
      showConfirmAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
    };
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [RevisionContratoComponent],
      providers: [
        { provide: MatDialog, useValue: { open: jest.fn() } },
        { provide: AlertService, useValue: alertas },
        { provide: ContratoGeneralCrudService, useValue: crud },
        { provide: GestionContractualCrudService, useValue: { getDocumentos: jest.fn().mockReturnValue(of({ Data: [] })) } },
        { provide: ContratoGeneralMidService, useValue: mid },
        { provide: GestorDocumentalService, useValue: { getDocumento: jest.fn() } },
        { provide: MinutasMidService, useValue: { getMinutaPdf: jest.fn().mockReturnValue(of('JVBERi0xLjQK')) } },
        { provide: RolService, useValue: { getRol: () => roles } },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(9) } },
      ],
    });
    const fixture = TestBed.createComponent(RevisionContratoComponent);
    const component = fixture.componentInstance;
    component.contrato_general_id = 42;
    jest.spyOn(component, 'getIdContratoUrl').mockImplementation(() => undefined);
    fixture.detectChanges();
    component.textos = textos;
    return component;
  }

  it('registra los dos estados en el MID, sin contrato ni número en el cuerpo', async () => {
    const component = montar({ numero_contrato: '' });
    await new Promise((resuelto) => setTimeout(resuelto)); // persona_id llega por promesa
    component.aprobarContrato();

    expect(mid['postEstadoContrato']).toHaveBeenCalledTimes(2);
    const [[id1, primero], [id2, segundo]] = mid['postEstadoContrato'].mock.calls;
    expect([id1, id2]).toEqual([42, 42]);
    expect([primero.estado_interno_parametro_id, primero.estado_parametro_id]).toEqual([APROBADO_JEFE, POR_SUSCRIBIR]);
    expect([segundo.estado_interno_parametro_id, segundo.estado_parametro_id]).toEqual([ID_CONTRAPARTES, SUSCRITO]);
    for (const cambio of [primero, segundo]) {
      expect(cambio).not.toHaveProperty('contrato_general_id');
      expect(cambio).not.toHaveProperty('numero_contrato');
      expect(cambio).toEqual(expect.objectContaining({ usuario_id: 9, usuario_rol: JEFE }));
    }
  });

  it('no calcula ni guarda el número: no llama al CRUD para eso', () => {
    montar({ numero_contrato: '' }).aprobarContrato();

    expect(crud['put']).not.toHaveBeenCalled();
    expect(crud['postEstadoContrato']).not.toHaveBeenCalled();
  });

  it('muestra el número que asigna el MID', () => {
    const component = montar({ numero_contrato: '' });
    mid['postEstadoContrato'].mockReturnValueOnce(respuesta(null)).mockReturnValueOnce(respuesta('7'));

    component.aprobarContrato();

    expect(component.numero_contrato).toBe('7');
    expect(alertas['showSuccessAlert']).toHaveBeenCalledWith(
      `${textos.enviado}. Número de contrato: 7`,
      'CONTRATO ENVIADO'
    );
  });

  it('si el contrato ya tenía número no lo anuncia como nuevo', () => {
    const component = montar({ numero_contrato: '5' });
    mid['postEstadoContrato'].mockReturnValue(respuesta('5'));

    component.aprobarContrato();

    expect(alertas['showSuccessAlert']).toHaveBeenCalledWith(textos.enviado, 'CONTRATO ENVIADO');
  });

  it('si falla el primer estado no registra el segundo', () => {
    const component = montar({ numero_contrato: '' });
    mid['postEstadoContrato'].mockReturnValue(throwError(() => ({ status: 500 })));

    component.aprobarContrato();

    expect(mid['postEstadoContrato']).toHaveBeenCalledTimes(1);
    expect(alertas['showErrorAlert']).toHaveBeenCalledWith('Error al crear estado automático');
  });

  it('muestra el motivo del MID cuando no puede asignar el número', () => {
    const component = montar({ numero_contrato: '' });
    mid['postEstadoContrato']
      .mockReturnValueOnce(respuesta(null))
      .mockReturnValueOnce(
        throwError(() => ({ status: 400, error: { Message: 'El contrato no tiene vigencia_id' } }))
      );

    component.aprobarContrato();

    expect(alertas['showErrorAlert']).toHaveBeenCalledWith('El contrato no tiene vigencia_id');
    expect(alertas['showSuccessAlert']).not.toHaveBeenCalled();
  });

  describe('ejecución de acciones según el BPMN (#412)', () => {
    const E = environment.ESTADOS_INTERNOS;
    it('el Jefe de Contratación aprueba directamente con confirmación sin requerir subida de archivo', async () => {
      const component = montar({ numero_contrato: '' });
      component.textos = { accion: 'Aprobar y Enviar a Ordenador', confirmacion: '¿Confirmar?', requiereArchivo: false };
      alertas['showConfirmAlert'].mockResolvedValue({ isConfirmed: true });
      const dialogSpy = jest.spyOn(TestBed.inject(MatDialog), 'open');
      const aprobarSpy = jest.spyOn(component, 'aprobarContrato').mockImplementation();

      await component.ejecutarAccionAprobacion();

      expect(alertas['showConfirmAlert']).toHaveBeenCalledWith('¿Confirmar?', 'Confirmar Acción');
      expect(dialogSpy).not.toHaveBeenCalled();
      expect(aprobarSpy).toHaveBeenCalled();
    });

    it('el Ordenador en Rectoría o con requiereArchivo abre el modal de cargue de minuta firmada', async () => {
      const component = montar({ numero_contrato: '' });
      component.textos = { accion: 'Firmar Contrato', requiereArchivo: true };
      const dialogSpy = jest.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue({ afterClosed: () => of({ confirmado: true }) } as any);
      const aprobarSpy = jest.spyOn(component, 'aprobarContrato').mockImplementation();

      await component.ejecutarAccionAprobacion();

      expect(alertas['showConfirmAlert']).not.toHaveBeenCalled();
      expect(dialogSpy).toHaveBeenCalled();
      expect(aprobarSpy).toHaveBeenCalled();
    });

    it('evita concurrencia y doble clic cuando guardando es verdadero', async () => {
      const component = montar({ numero_contrato: '' });
      component.guardando = true;
      const dialogSpy = jest.spyOn(TestBed.inject(MatDialog), 'open');

      await component.ejecutarAccionAprobacion();

      expect(alertas['showConfirmAlert']).not.toHaveBeenCalled();
      expect(dialogSpy).not.toHaveBeenCalled();
    });

    it('tras aprobación exitosa recarga datos iniciales para actualizar la vista y ocultar acciones', () => {
      const component = montar({ numero_contrato: '' });
      const recargarSpy = jest.spyOn(component, 'cargarDatosIniciales').mockImplementation();

      component.crearEstadoContrato({ usuario_id: 1, usuario_rol: 'JEFE_CONTRATACION_RECTOR', estado_parametro_id: 1, estado_interno_parametro_id: 2 });

      expect(recargarSpy).toHaveBeenCalled();
      expect(component.guardando).toBe(false);
    });

    it('tras rechazo exitoso recarga datos iniciales para reflejar el estado rechazado', () => {
      const component = montar({ numero_contrato: '' });
      const recargarSpy = jest.spyOn(component, 'cargarDatosIniciales').mockImplementation();
      jest.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue({ afterClosed: () => of({ rechazado: true }) } as any);

      component.abrirModalRechazo();

      expect(alertas['showSuccessAlert']).toHaveBeenCalledWith('El contrato fue rechazado', 'CONTRATO RECHAZADO');
      expect(recargarSpy).toHaveBeenCalled();
      expect(component.mostrarBotones).toBe(false);
    });

    it('si falla el segundo estado conserva cambioPendiente y al reintentar solo envía el segundo POST sin repetir el estado automático ni pedir archivo', async () => {
      const component = montar({ numero_contrato: '' });
      component.textos = { accion: 'Firmar Contrato', enviado: textos.enviado, requiereArchivo: true };
      const dialogSpy = jest.spyOn(TestBed.inject(MatDialog), 'open');

      mid['postEstadoContrato']
        .mockReturnValueOnce(respuesta(null, 10))
        .mockReturnValueOnce(throwError(() => ({ status: 500 })));

      component.aprobarContrato();

      expect(mid['postEstadoContrato']).toHaveBeenCalledTimes(2);
      expect(component.cambioPendiente).not.toBeNull();
      expect(component.mostrarBotones).toBe(true);

      // Segundo clic: no abre modal de archivo ni repite el primer POST (estado automático)
      mid['postEstadoContrato'].mockReturnValueOnce(respuesta('7', 11));
      await component.ejecutarAccionAprobacion();

      expect(dialogSpy).not.toHaveBeenCalled();
      expect(mid['postEstadoContrato']).toHaveBeenCalledTimes(3);
      expect(component.cambioPendiente).toBeNull();
      expect(alertas['showSuccessAlert']).toHaveBeenCalledWith(
        `${textos.enviado}. Número de contrato: 7`,
        'CONTRATO ENVIADO'
      );
    });

    it('muestra alerta de error cuando la respuesta del MID no trae Data.estado.id en el primer o segundo estado', () => {
      const component = montar({ numero_contrato: '' });

      // Respuesta sin Data.estado.id en el primer estado
      mid['postEstadoContrato'].mockReturnValueOnce(of({ Data: {} }));
      component.aprobarContrato();
      expect(alertas['showErrorAlert']).toHaveBeenCalledWith('Error al crear estado automático');
      expect(component.mostrarBotones).toBe(true);

      // Respuesta con Data.estado.id en el primero y sin Data.estado.id en el segundo
      alertas['showErrorAlert'].mockClear();
      mid['postEstadoContrato']
        .mockReturnValueOnce(respuesta(null, 10))
        .mockReturnValueOnce(of({ Data: {} }));
      component.aprobarContrato();
      expect(alertas['showErrorAlert']).toHaveBeenCalledWith('Error al crear estado de contrato');
      expect(component.cambioPendiente).not.toBeNull();
      expect(component.mostrarBotones).toBe(true);
    });

    it('al recargar en FIRMADO_ORDENADOR tras la primera firma, el ordenador no tiene botones: el contratista toma el contrato (C15)', async () => {
      const component = montar({ numero_contrato: '' }, ['ORDENADOR_DEL_GASTO']);
      crud['getEstados'].mockReturnValueOnce(
        of({
          Data: [
            { estado_interno_parametro_id: E.FIRMADO_ORDENADOR },
            { estado_interno_parametro_id: E.EN_FIRMA_ORDENADOR },
            { estado_interno_parametro_id: ID_CONTRAPARTES },
          ],
        })
      );
      await new Promise((resuelto) => setTimeout(resuelto));

      component.cargarDatosIniciales();

      expect(component.mostrarBotones).toBe(false);
      expect(component.mostrarBotonRechazo()).toBe(false);
      expect(component.cambioPendiente).toBeNull();
      mid['postEstadoContrato'].mockClear();
      component.aprobarContrato();
      expect(mid['postEstadoContrato']).not.toHaveBeenCalled();
    });

    it('en IDEXUD, FIRMADO_ORDENADOR es turno del abogado(a): el ordenador no ve botones ni rechazo', () => {
      const component = montar(
        {
          unidad_ejecutora_id: environment.UNIDADES_EJECUTORAS.IDEXUD,
          numero_contrato: '',
        },
        ['ORDENADOR_DEL_GASTO']
      );
      crud['get'].mockReturnValue(
        of({ Data: { unidad_ejecutora_id: environment.UNIDADES_EJECUTORAS.IDEXUD, numero_contrato: '' } })
      );
      crud['getEstados'].mockReturnValue(
        of({
          Data: [
            { estado_interno_parametro_id: E.FIRMADO_ORDENADOR },
            { estado_interno_parametro_id: E.EN_FIRMA_ORDENADOR },
            { estado_interno_parametro_id: E.FIRMADO_CONTRATISTA },
          ],
        })
      );

      component.cargarDatosIniciales();

      expect(component.mostrarBotones).toBe(false);
      expect(component.mostrarBotonRechazo()).toBe(false);
      expect(component.cambioPendiente).toBeNull();
    });

    it('limpia cambioPendiente al rechazar con éxito y en cargarDatosIniciales para no reutilizarlo en aprobaciones posteriores', () => {
      const component = montar({ numero_contrato: '' });

      // 1) Se genera un fallo parcial que deja cambioPendiente activo
      mid['postEstadoContrato']
        .mockReturnValueOnce(respuesta(null, 10))
        .mockReturnValueOnce(throwError(() => ({ status: 500 })));
      component.aprobarContrato();
      expect(component.cambioPendiente).not.toBeNull();

      // 2) El usuario rechaza el contrato y luego el contrato vuelve a un estado normal
      crud['getEstados'].mockReturnValue(
        of({ Data: [{ estado_interno_parametro_id: E.RECHAZADO }] })
      );
      jest.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue({
        afterClosed: () => of({ rechazado: true }),
      } as any);

      component.abrirModalRechazo();
      expect(component.cambioPendiente).toBeNull();

      // 3) En la misma sesión vuelve a cargarse en estado normal EN_REVISION_JEFE y aprueba
      crud['getEstados'].mockReturnValue(of(enRevisionDelJefe()));
      component.cargarDatosIniciales();
      component.textos = textos;
      expect(component.cambioPendiente).toBeNull();

      mid['postEstadoContrato'].mockClear();
      mid['postEstadoContrato']
        .mockReturnValueOnce(respuesta(null, 20))
        .mockReturnValueOnce(respuesta('8', 21));

      component.aprobarContrato();
      // Ejecuta el flujo completo de 2 pasos (automático + destino), no un cambioPendiente viejo
      expect(mid['postEstadoContrato']).toHaveBeenCalledTimes(2);
      expect(mid['postEstadoContrato'].mock.calls[0][1].estado_interno_parametro_id).toBe(E.APROBADO_JEFE);
      expect(mid['postEstadoContrato'].mock.calls[1][1].estado_interno_parametro_id).toBe(ID_CONTRAPARTES);
    });
  });
});

describe('RevisionContratoComponent: pestaña Minuta (#405)', () => {
  const PDF = 'JVBERi0xLjQK';
  const FALLA = 'No se pudo generar la minuta. Intente en unos minutos; si el problema continúa, contacte a soporte.';
  const E = environment.ESTADOS_INTERNOS;
  const error502 = {
    status: 502,
    tipo: 'servicio',
    mensaje: FALLA,
    reintentable: true,
    servicio: 'plantillas_mid',
  };
  const error404 = { status: 404, tipo: 'no-encontrado', mensaje: 'El contrato no existe.', reintentable: false };

  let fixture: ComponentFixture<RevisionContratoComponent>;
  let component: RevisionContratoComponent;
  let documentos: jest.Mock;
  let gestor: jest.Mock;
  let minutaPdf: jest.Mock;

  /** Por defecto, En firma del ordenador: primero la minuta cargada y, si no hay, la generada. */
  function montar(contratoId = 42, estado: number = E.EN_FIRMA_ORDENADOR, estados$?: Observable<unknown>) {
    const respuestaEstados = estados$ ?? of({ Data: estado ? [{ estado_interno_parametro_id: estado }] : [] });
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [RevisionContratoComponent],
      providers: [
        { provide: MatDialog, useValue: { open: jest.fn() } },
        { provide: AlertService, useValue: { showErrorAlert: jest.fn(), showSuccessAlert: jest.fn() } },
        {
          provide: ContratoGeneralCrudService,
          useValue: { get: jest.fn().mockReturnValue(of({ Data: {} })), getEstados: jest.fn().mockReturnValue(respuestaEstados) },
        },
        { provide: GestionContractualCrudService, useValue: { getDocumentos: documentos } },
        { provide: ContratoGeneralMidService, useValue: {} },
        { provide: GestorDocumentalService, useValue: { getDocumento: gestor } },
        { provide: MinutasMidService, useValue: { getMinutaPdf: minutaPdf } },
        { provide: RolService, useValue: { getRol: () => [] } },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(1) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(RevisionContratoComponent);
    component = fixture.componentInstance;
    jest.spyOn(component, 'getIdContratoUrl').mockImplementation(() => {
      component.contrato_general_id = contratoId;
    });
    jest.spyOn(component, 'getDocumentosPrecontractuales').mockImplementation(() => undefined);
    fixture.detectChanges();
  }

  const texto = (): string => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  const botonReintentar = (): HTMLButtonElement | undefined =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Reintentar')
    );

  beforeEach(() => {
    documentos = jest.fn().mockReturnValue(of({ Data: [] }));
    gestor = jest.fn().mockReturnValue(of({ file: PDF }));
    minutaPdf = jest.fn().mockReturnValue(of(PDF));
  });

  it('muestra la minuta guardada con "Minuta cargada el dd/mm/aaaa" y no la genera', () => {
    documentos.mockReturnValue(
      of({ Data: [{ id: 9, documento_enlace: 'uid-9', fecha_creacion: '2026-11-10T22:15:00Z' }] })
    );
    montar();

    expect(gestor).toHaveBeenCalledWith('uid-9');
    expect(minutaPdf).not.toHaveBeenCalled();
    expect(component.estadoMinuta).toEqual({ tipo: 'documento', origen: 'cargada', fecha: '10/11/2026' });
    expect(component.documentos.minuta).toBe(PDF);
    expect(texto()).toContain('Minuta cargada el 10/11/2026');
    expect(fixture.nativeElement.querySelector('app-pdf-visualizador')).not.toBeNull();
  });

  it('sin fecha legible la etiqueta dice solo "Minuta cargada"', () => {
    documentos.mockReturnValue(of({ Data: [{ id: 9, documento_enlace: 'uid-9' }] }));
    montar();
    expect(component.etiquetaOrigenMinuta).toBe('Minuta cargada');
  });

  it('sin minuta guardada muestra la generada con su etiqueta', () => {
    montar();

    expect(minutaPdf).toHaveBeenCalledWith(42);
    expect(component.estadoMinuta).toEqual({ tipo: 'documento', origen: 'generada', fecha: null });
    expect(texto()).toContain('Minuta generada con los datos actuales, sin firmar');
  });

  it.each([
    ['falla la consulta de documentos', () => documentos.mockReturnValue(throwError(() => new Error('crud')))],
    ['falla la descarga del gestor', () => {
      documentos.mockReturnValue(of({ Data: [{ documento_enlace: 'uid-9' }] }));
      gestor.mockReturnValue(throwError(() => new Error('gestor')));
    }],
    ['el gestor no trae archivo', () => {
      documentos.mockReturnValue(of({ Data: [{ documento_enlace: 'uid-9' }] }));
      gestor.mockReturnValue(of({}));
    }],
  ])('si %s usa la minuta generada', (_caso, preparar) => {
    preparar();
    montar();
    expect(minutaPdf).toHaveBeenCalledWith(42);
    expect(component.etiquetaOrigenMinuta).toBe('Minuta generada con los datos actuales, sin firmar');
  });

  it('mientras carga muestra el spinner local', () => {
    minutaPdf.mockReturnValue(new Subject<string>());
    montar();

    expect(component.estadoMinuta).toEqual({ tipo: 'cargando' });
    expect(fixture.nativeElement.querySelector('.estado-minuta mat-spinner')).not.toBeNull();
    expect(texto()).toContain('Cargando minuta…');
    expect(fixture.nativeElement.querySelector('app-pdf-visualizador')).toBeNull();
  });

  it('con un error reintentable muestra el mensaje y "Reintentar"', () => {
    minutaPdf.mockReturnValue(throwError(() => error502));
    montar();

    expect(component.estadoMinuta).toEqual({ tipo: 'error', mensaje: error502.mensaje, reintentable: true });
    expect(texto()).toContain(error502.mensaje);
    expect(botonReintentar()).toBeDefined();
    expect(fixture.nativeElement.querySelector('app-pdf-visualizador')).toBeNull();
  });

  it('con un error no reintentable no ofrece "Reintentar"', () => {
    minutaPdf.mockReturnValue(throwError(() => error404));
    montar();

    expect(texto()).toContain('El contrato no existe.');
    expect(botonReintentar()).toBeUndefined();
  });

  it('con un error que no es de la minuta muestra el texto genérico', () => {
    minutaPdf.mockReturnValue(throwError(() => new Error('Http failure response for …: 0 Unknown Error')));
    montar();

    expect(texto()).toContain(FALLA);
    expect(texto()).not.toContain('Http failure');
    expect(botonReintentar()).toBeDefined();
  });

  it('"Reintentar" borra el documento anterior antes de volver a pedir', () => {
    minutaPdf.mockReturnValueOnce(throwError(() => error502));
    montar();
    component.documentos.minuta = 'documento-anterior';
    let minutaAlPedir: string | undefined;
    let estadoAlPedir: string | undefined;
    minutaPdf.mockImplementationOnce(() => {
      minutaAlPedir = component.documentos.minuta;
      estadoAlPedir = component.estadoMinuta.tipo;
      return of(PDF);
    });

    botonReintentar()!.click();
    fixture.detectChanges();

    expect(minutaAlPedir).toBe('');
    expect(estadoAlPedir).toBe('cargando');
    expect(component.estadoMinuta).toEqual({ tipo: 'documento', origen: 'generada', fecha: null });
    expect(component.documentos.minuta).toBe(PDF);
  });

  it('sin contrato muestra "No hay minuta disponible."', () => {
    montar(0);

    expect(component.estadoMinuta).toEqual({ tipo: 'sin-documento' });
    expect(texto()).toContain('No hay minuta disponible.');
    expect(minutaPdf).not.toHaveBeenCalled();
  });

  it('si el visor no puede abrir el PDF muestra "La minuta llegó vacía o dañada."', () => {
    montar();

    component.onErrorVisorMinuta();
    fixture.detectChanges();

    expect(component.documentos.minuta).toBe('');
    expect(texto()).toContain('La minuta llegó vacía o dañada.');
    expect(botonReintentar()).toBeDefined();
  });
  describe('regla por estado interno (18/11)', () => {
    const conCargada = () =>
      documentos.mockReturnValue(
        of({ Data: [{ id: 9, documento_enlace: 'uid-9', fecha_creacion: '2026-11-10T22:15:00Z' }] })
      );

    it.each([
      ['Borrador', E.BORRADOR],
      ['Rechazado', E.RECHAZADO],
    ])(
      '%s: genera con los datos actuales aunque haya una minuta cargada',
      (_caso, estado) => {
        conCargada();
        montar(42, estado);
        expect(documentos).not.toHaveBeenCalled();
        expect(minutaPdf).toHaveBeenCalledTimes(1);
        expect(component.etiquetaOrigenMinuta).toBe('Minuta generada con los datos actuales, sin firmar');
      }
    );

    it.each([
      ['En revisión del jefe', E.EN_REVISION_JEFE],
      ['Aprobado por el jefe', E.APROBADO_JEFE],
      ['En firma del ordenador', E.EN_FIRMA_ORDENADOR],
      ['Minuta aprobada', E.MINUTA_APROBADA],
    ])('%s: muestra la minuta cargada', (_caso, estado) => {
      conCargada();
      montar(42, estado);
      expect(minutaPdf).not.toHaveBeenCalled();
      expect(component.etiquetaOrigenMinuta).toBe('Minuta cargada el 10/11/2026');
    });

    it.each([
      ['En revisión del jefe', E.EN_REVISION_JEFE],
      ['Aprobado por el jefe', E.APROBADO_JEFE],
      ['En firma del ordenador', E.EN_FIRMA_ORDENADOR],
      ['Minuta aprobada', E.MINUTA_APROBADA],
    ])('%s sin minuta cargada: la genera', (_caso, estado) => {
      montar(42, estado);
      expect(documentos).toHaveBeenCalledTimes(1);
      expect(minutaPdf).toHaveBeenCalledTimes(1);
      expect(component.etiquetaOrigenMinuta).toBe('Minuta generada con los datos actuales, sin firmar');
    });

    it('decide después de conocer el estado: nada se pide antes y se pide una sola vez', () => {
      conCargada();
      const estados = new Subject<unknown>();
      montar(42, E.APROBADO_JEFE, estados);
      expect(component.estadoMinuta).toEqual({ tipo: 'cargando' });
      expect(documentos).not.toHaveBeenCalled();
      expect(minutaPdf).not.toHaveBeenCalled();

      estados.next({ Data: [{ estado_interno_parametro_id: E.APROBADO_JEFE }] });
      estados.complete();
      fixture.detectChanges();

      expect(documentos).toHaveBeenCalledTimes(1);
      expect(minutaPdf).not.toHaveBeenCalled();
      expect(component.etiquetaOrigenMinuta).toBe('Minuta cargada el 10/11/2026');
    });

    it('contrato reenviado después de un rechazo: muestra la minuta registrada al reenviar, no genera', () => {
      // El envío desactivó la vieja; la consulta trae la activa más reciente (la del reenvío).
      documentos.mockReturnValue(
        of({ Data: [{ id: 30, documento_enlace: 'uid-30', fecha_creacion: '2026-11-19T09:00:00Z' }] })
      );
      // Estados del más reciente al más antiguo: reenviado a revisión del jefe tras el rechazo del ordenador.
      const historial = of({
        Data: [
          { estado_interno_parametro_id: E.EN_REVISION_JEFE },
          { estado_interno_parametro_id: E.RECHAZADO },
          { estado_interno_parametro_id: E.EN_FIRMA_ORDENADOR },
          { estado_interno_parametro_id: E.APROBADO_JEFE },
        ],
      });
      montar(42, E.EN_REVISION_JEFE, historial);

      expect(component.estadoInternoActual).toBe(E.EN_REVISION_JEFE);
      expect(documentos).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.stringContaining('activo:true'),
          sortby: 'fecha_creacion,id',
          order: 'desc',
          limit: 1,
        })
      );
      expect(gestor).toHaveBeenCalledWith('uid-30');
      expect(minutaPdf).not.toHaveBeenCalled();
      expect(component.etiquetaOrigenMinuta).toBe('Minuta cargada el 19/11/2026');
    });

    it('si no se puede consultar el estado, genera (lo más conservador)', () => {
      conCargada();
      montar(42, E.APROBADO_JEFE, throwError(() => new Error('crud')));
      expect(documentos).not.toHaveBeenCalled();
      expect(minutaPdf).toHaveBeenCalledTimes(1);
    });
  });
});

describe('RevisionContratoComponent: id del contrato desde la ruta', () => {
  function montarConParametros(parametros: Record<string, string>) {
    TestBed.configureTestingModule({
      declarations: [RevisionContratoComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(parametros) } } },
        { provide: MatDialog, useValue: { open: jest.fn() } },
        { provide: AlertService, useValue: { showErrorAlert: jest.fn(), showSuccessAlert: jest.fn() } },
        {
          provide: ContratoGeneralCrudService,
          useValue: { get: jest.fn().mockReturnValue(of({ Data: {} })), getEstados: jest.fn().mockReturnValue(of({ Data: [] })) },
        },
        { provide: GestionContractualCrudService, useValue: { getDocumentos: jest.fn().mockReturnValue(of({ Data: [] })) } },
        { provide: ContratoGeneralMidService, useValue: {} },
        { provide: GestorDocumentalService, useValue: { getDocumento: jest.fn() } },
        { provide: MinutasMidService, useValue: { getMinutaPdf: jest.fn().mockReturnValue(of('JVBERi0xLjQK')) } },
        { provide: RolService, useValue: { getRol: () => [] } },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(1) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const component = TestBed.createComponent(RevisionContratoComponent).componentInstance;
    component.getIdContratoUrl();
    return component;
  }

  it('lee el id del parámetro contratoId de documentos/:contratoId', () => {
    expect(montarConParametros({ contratoId: '77' }).contrato_general_id).toBe(77);
  });

  it('ya no lee el parámetro idContrato de la ruta retirada', () => {
    expect(montarConParametros({ idContrato: '77' }).contrato_general_id).toBe(0);
  });
});


describe('RevisionContratoComponent: transiciones desde la máquina de estados (#428)', () => {
  const { RECTORIA, IDEXUD } = environment.UNIDADES_EJECUTORAS;
  const EI = environment.ESTADOS_INTERNOS;
  const EG = environment.ESTADOS_GENERALES;

  let mid: Record<string, jest.Mock>;
  let dialogo: { open: jest.Mock };

  /** `anteriores`: estados previos al actual, del más antiguo al más reciente. */
  async function montar(unidad: number, estado: number, roles: string[], anteriores: number[] = []) {
    mid = { getContratos: jest.fn().mockReturnValue(of({ Data: [{ ordenador_propio: true }] })), postEstadoContrato: jest.fn().mockReturnValue(of({ Data: { estado: { id: 1 }, numero_contrato: '7' } })) };
    dialogo = { open: jest.fn().mockReturnValue({ afterClosed: () => of(undefined) }) };
    const estados = [...anteriores, estado].reverse().map((id) => ({ estado_interno_parametro_id: id }));
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [RevisionContratoComponent],
      providers: [
        { provide: MatDialog, useValue: dialogo },
        {
          provide: AlertService,
          useValue: {
            showErrorAlert: jest.fn(),
            showSuccessAlert: jest.fn(),
            showConfirmAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
          },
        },
        {
          provide: ContratoGeneralCrudService,
          useValue: {
            get: jest.fn().mockReturnValue(of({ Data: { unidad_ejecutora_id: unidad, numero_contrato: '7' } })),
            getEstados: jest.fn().mockReturnValue(of({ Data: estados })),
            postEstadoContrato: jest.fn(),
          },
        },
        { provide: GestionContractualCrudService, useValue: { getDocumentos: jest.fn().mockReturnValue(of({ Data: [] })) } },
        { provide: ContratoGeneralMidService, useValue: mid },
        { provide: GestorDocumentalService, useValue: { getDocumento: jest.fn() } },
        { provide: MinutasMidService, useValue: { getMinutaPdf: jest.fn().mockReturnValue(of('JVBERi0xLjQK')) } },
        { provide: RolService, useValue: { getRol: () => roles } },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(9) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(RevisionContratoComponent);
    const component = fixture.componentInstance;
    component.contrato_general_id = 42;
    jest.spyOn(component, 'getIdContratoUrl').mockImplementation(() => undefined);
    fixture.detectChanges();
    await new Promise((resuelto) => setTimeout(resuelto));
    return component;
  }

  const registrados = () =>
    mid['postEstadoContrato'].mock.calls.map(([, c]) => [c.estado_interno_parametro_id, c.estado_parametro_id]);

  it('Rectoría: el jefe aprueba y envía a firma de las partes en un clic (C4+C7)', async () => {
    const component = await montar(RECTORIA, EI.EN_REVISION_JEFE, ['JEFE_CONTRATACION_RECTOR']);
    expect(component.textos?.accion).toBe('Aprobar y Enviar a Firma');
    component.aprobarContrato();
    expect(registrados()).toEqual([
      [EI.APROBADO_JEFE, EG.POR_SUSCRIBIR],
      [ID_CONTRAPARTES, EG.SUSCRITO],
    ]);
  });

  it('Rectoría: en APROBADO_JEFE (envío no completado) el jefe solo envía a firma (C7)', async () => {
    const component = await montar(RECTORIA, EI.APROBADO_JEFE, ['JEFE_CONTRATACION_RECTOR']);
    expect(component.mostrarBotones).toBe(true);
    expect(component.textos?.accion).toBe('Enviar a Firma');
    expect(component.mostrarBotonRechazo()).toBe(false);
    component.aprobarContrato();
    expect(registrados()).toEqual([[ID_CONTRAPARTES, EG.SUSCRITO]]);
  });

  it('Rectoría: el ordenador carga su firma con «Firmar Contrato»; la primera firma se detiene en FIRMADO_ORDENADOR (C11)', async () => {
    const component = await montar(RECTORIA, EI.EN_FIRMA_ORDENADOR, ['ORDENADOR_DEL_GASTO'], [ID_CONTRAPARTES]);
    expect(component.textos?.accion).toBe('Firmar Contrato');
    expect(component.requiereCargueArchivo()).toBe(true);
    component.aprobarContrato();
    expect(registrados()).toEqual([[EI.FIRMADO_ORDENADOR, EG.SUSCRITO]]);
  });

  it('Rectoría: tras la primera firma, quien firmó no tiene botones; la otra parte toma el contrato (C15, C16)', async () => {
    const component = await montar(RECTORIA, EI.FIRMADO_ORDENADOR, ['ORDENADOR_DEL_GASTO'], [
      ID_CONTRAPARTES,
      EI.EN_FIRMA_ORDENADOR,
    ]);
    expect(component.mostrarBotones).toBe(false);
    expect(component.mostrarBotonRechazo()).toBe(false);
    component.aprobarContrato();
    expect(mid['postEstadoContrato']).not.toHaveBeenCalled();
  });

  it('Rectoría: la segunda firma registra solo su firma; MINUTA_APROBADA la registra el MID (C13; C17 en el servidor)', async () => {
    const component = await montar(RECTORIA, EI.EN_FIRMA_CONTRATISTA, ['PROVEEDOR'], [
      ID_CONTRAPARTES,
      EI.EN_FIRMA_ORDENADOR,
      EI.FIRMADO_ORDENADOR,
    ]);
    expect(component.textos?.accion).toBe('Firmar Contrato');
    component.aprobarContrato();
    expect(registrados()).toEqual([[EI.FIRMADO_CONTRATISTA, EG.SUSCRITO]]);
    expect(registrados()).not.toContainEqual([ID_MINUTA_APROBADA, EG.SUSCRITO]);
    expect(component.cambioPendiente).toBeNull();
  });

  it('un rechazo registrado descarta el paso pendiente de una aprobación fallida', async () => {
    const component = await montar(RECTORIA, EI.EN_REVISION_JEFE, ['JEFE_CONTRATACION_RECTOR']);
    // Aprobación registrada y envío a firma (C7) fallido: queda el segundo paso pendiente.
    mid['postEstadoContrato']
      .mockReturnValueOnce(of({ Data: { estado: { id: 1 } } }))
      .mockReturnValueOnce(throwError(() => ({ status: 500 })));
    component.aprobarContrato();
    expect(component.cambioPendiente).not.toBeNull();

    dialogo.open.mockReturnValue({ afterClosed: () => of({ rechazado: true }) });
    component.abrirModalRechazo();
    expect(component.cambioPendiente).toBeNull();
  });

  it('Rectoría: la primera firma del contratista se detiene en FIRMADO_CONTRATISTA (C13)', async () => {
    const component = await montar(RECTORIA, EI.EN_FIRMA_CONTRATISTA, ['PROVEEDOR'], [ID_CONTRAPARTES]);
    component.aprobarContrato();
    expect(registrados()).toEqual([[EI.FIRMADO_CONTRATISTA, EG.SUSCRITO]]);
  });

  it('Rectoría: el abogado(a) no tiene turno tras las firmas (MINUTA_APROBADA la registra el MID)', async () => {
    const component = await montar(RECTORIA, EI.FIRMADO_CONTRATISTA, ['ABOGADO_CONTRATACION_RECTOR']);
    expect(component.mostrarBotones).toBe(false);
    expect(component.mostrarBotonRechazo()).toBe(false);
    component.aprobarContrato();
    expect(mid['postEstadoContrato']).not.toHaveBeenCalled();
  });

  it('el rechazo se ofrece donde la matriz lo permite y abre el modal con la transición', async () => {
    const component = await montar(RECTORIA, EI.EN_FIRMA_ORDENADOR, ['ORDENADOR_DEL_GASTO']);
    expect(component.mostrarBotonRechazo()).toBe(true);
    component.abrirModalRechazo();
    const [, config] = dialogo.open.mock.calls[0];
    expect(config.data.transicion).toEqual(
      expect.objectContaining({ destino: EI.RECHAZADO, estadoGeneral: EG.POR_SUSCRIBIR })
    );
  });

  it('un rol de otra unidad no tiene turno: sin botones ni registro', async () => {
    const component = await montar(RECTORIA, EI.EN_REVISION_JEFE, ['JEFE_CONTRATACION_IDEXUD']);
    expect(component.getRolPorEstado()).toBe('');
    expect(component.mostrarBotones).toBe(false);
    expect(component.mostrarBotonRechazo()).toBe(false);
    component.aprobarContrato();
    component.abrirModalRechazo();
    expect(mid['postEstadoContrato']).not.toHaveBeenCalled();
    expect(dialogo.open).not.toHaveBeenCalled();
  });

  it('IDEXUD: la firma del contratista pasa a SUSCRITO (E7; E9 lo registra el MID); su rechazo va a RECHAZADO (E8)', async () => {
    const contratista = await montar(IDEXUD, EI.EN_FIRMA_CONTRATISTA, ['PROVEEDOR']);
    expect(contratista.mostrarBotonRechazo()).toBe(true);
    contratista.aprobarContrato();
    expect(registrados()).toEqual([[EI.FIRMADO_CONTRATISTA, EG.SUSCRITO]]);
    contratista.abrirModalRechazo();
    const [, config] = dialogo.open.mock.calls[0];
    expect(config.data.transicion).toEqual(
      expect.objectContaining({ destino: EI.RECHAZADO, estadoGeneral: EG.POR_SUSCRIBIR })
    );
  });

  it('IDEXUD: en POR SUSCRIBIR el supervisor aprueba y envía a firma del contratista (E4+E6)', async () => {
    const supervisor = await montar(IDEXUD, EI.EN_REVISION_SUPERVISOR, ['SUPERVISOR'], [EI.BORRADOR]);
    expect(supervisor.textos.accion).toBe('Aprobar y enviar para firmar');
    supervisor.aprobarContrato();
    expect(registrados()).toEqual([
      [EI.APROBADO_SUPERVISOR, EG.POR_SUSCRIBIR],
      [EI.EN_FIRMA_CONTRATISTA, EG.POR_SUSCRIBIR],
    ]);
  });

  it('IDEXUD: el supervisor valida la firma y envía al abogado(a) o la devuelve a firma del contratista (E10+E12, E11)', async () => {
    const supervisor = await montar(IDEXUD, EI.EN_VALIDACION_FIRMA_SUPERVISOR, ['SUPERVISOR']);
    expect(supervisor.textos.accion).toBe('Aprobar y enviar al abogado(a)');
    supervisor.abrirModalRechazo();
    const [, config] = dialogo.open.mock.calls[0];
    expect(config.data.transicion).toEqual(
      expect.objectContaining({ destino: EI.EN_FIRMA_CONTRATISTA, estadoGeneral: EG.POR_SUSCRIBIR })
    );
    supervisor.aprobarContrato();
    expect(registrados()).toEqual([
      [EI.VALIDADA_SUPERVISOR, EG.SUSCRITO],
      [EI.EN_REVISION_ABOGADO, EG.SUSCRITO],
    ]);
  });

  it('IDEXUD: el jefe aprueba y firma (E16); la minuta aprobada (E18) la registra el MID', async () => {
    const jefe = await montar(IDEXUD, EI.EN_REVISION_JEFE, ['JEFE_CONTRATACION_IDEXUD']);
    expect(jefe.textos.accion).toBe('Aprobar y Firmar');
    expect(jefe.requiereCargueArchivo()).toBe(true);
    jefe.aprobarContrato();
    expect(registrados()).toEqual([[EI.FIRMADO_JEFE, EG.SUSCRITO]]);
  });

  it('IDEXUD: el rechazo del jefe va a RECHAZADO en POR SUSCRIBIR (E17)', async () => {
    const jefe = await montar(IDEXUD, EI.EN_REVISION_JEFE, ['JEFE_CONTRATACION_IDEXUD']);
    expect(jefe.mostrarBotonRechazo()).toBe(true);
    jefe.abrirModalRechazo();
    const [, config] = dialogo.open.mock.calls[0];
    expect(config.data.transicion).toEqual(
      expect.objectContaining({ destino: EI.RECHAZADO, estadoGeneral: EG.POR_SUSCRIBIR })
    );
  });
});
