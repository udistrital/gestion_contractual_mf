import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ParametrosService } from 'src/app/services/parametros.service';
import { RolService } from 'src/app/services/rol.service';
import { AlertService } from 'src/app/services/alert.service';
import { PasoInfoGeneralComponent } from './paso-info-general/paso-info-general.component';
import { RegistroContratoComponent } from './registro-contrato.component';
import { AmparosRequeridosService, MENSAJE_FALTAN_AMPAROS } from 'src/app/services/amparos-requeridos.service';
import { ValidacionResponsablesService } from 'src/app/services/validacion-responsables.service';
import { MatDialog } from '@angular/material/dialog';

describe('RegistroContratoComponent', () => {
  let component: RegistroContratoComponent;
  let fixture: ComponentFixture<RegistroContratoComponent>;
  let mockRouter: { navigate: jest.Mock };

  beforeEach(() => {
    RegistroContratoComponent.prototype.ngAfterViewInit = jest.fn();
    mockRouter = { navigate: jest.fn() };

    TestBed.configureTestingModule({
      declarations: [RegistroContratoComponent],
      providers: [
        { provide: Router, useValue: mockRouter },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });

    fixture = TestBed.createComponent(RegistroContratoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('finalizar con póliza', () => {
    const conContrato = (motivo: string | null) => {
      const amparos = TestBed.inject(AmparosRequeridosService);
      jest.spyOn(amparos, 'motivoBloqueo').mockReturnValue(of(motivo));
      (component as any).contratoGeneral = { id: 9 };
      return amparos;
    };

    it('sin amparos cuando aplica póliza no finaliza y muestra el motivo', async () => {
      const amparos = conContrato(MENSAJE_FALTAN_AMPAROS);
      const alerta = jest.spyOn(TestBed.inject(AlertService), 'showErrorAlert').mockImplementation(() => Promise.resolve() as any);
      await component.finalizarRegistroContrato();
      expect(amparos.motivoBloqueo).toHaveBeenCalledWith(9);
      expect(alerta).toHaveBeenCalledWith(MENSAJE_FALTAN_AMPAROS, 'No se puede finalizar');
      expect(mockRouter.navigate).not.toHaveBeenCalled();
    });

    it('con amparos, o sin póliza, finaliza y vuelve a la consulta', async () => {
      conContrato(null);
      await component.finalizarRegistroContrato();
      expect(mockRouter.navigate).toHaveBeenCalledWith(['/gestion-contractual/contratos/consultar']);
    });

    it('un doble clic mientras valida amparos no repite la consulta ni la navegación', async () => {
      const amparos = TestBed.inject(AmparosRequeridosService);
      const pendiente = new Subject<string | null>();
      const spy = jest.spyOn(amparos, 'motivoBloqueo').mockReturnValue(pendiente.asObservable());
      (component as any).contratoGeneral = { id: 9 };

      const primero = component.finalizarRegistroContrato();
      const segundo = component.finalizarRegistroContrato();
      pendiente.next(null);
      pendiente.complete();
      await Promise.all([primero, segundo]);

      expect(spy).toHaveBeenCalledTimes(1);
      expect(mockRouter.navigate).toHaveBeenCalledTimes(1);
    });
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('debe generar 4 pasos dinámicos por defecto correlativos (01 a 04)', () => {
    const pasos = component.pasosDinamicos;
    expect(pasos.length).toBe(4);
    expect(pasos[0].numeroFormateado).toBe('01');
    expect(pasos[1].numeroFormateado).toBe('02');
    expect(pasos[2].numeroFormateado).toBe('03');
    expect(pasos[3].numeroFormateado).toBe('04');
    expect(pasos[3].titulo).toBe('Clausulado y Parágrafos');
  });

  it('debe actualizar los números correlativos dinámicamente al activar especificaciones técnicas (01 a 05)', () => {
    component.showEspecificacionesTecnicas = true;
    const pasos = component.pasosDinamicos;
    expect(pasos.length).toBe(5);
    expect(pasos[3].titulo).toBe('Especificaciones Técnicas');
    expect(pasos[3].numeroFormateado).toBe('04');
    expect(pasos[4].titulo).toBe('Clausulado y Parágrafos');
    expect(pasos[4].numeroFormateado).toBe('05');
  });

  it('debe actualizar los números correlativos dinámicamente cuando aplican especificaciones y pólizas (01 a 06)', () => {
    component.showEspecificacionesTecnicas = true;
    component.showAplicaPoliza = true;
    const pasos = component.pasosDinamicos;
    expect(pasos.length).toBe(6);
    expect(pasos[3].titulo).toBe('Especificaciones Técnicas');
    expect(pasos[3].numeroFormateado).toBe('04');
    expect(pasos[4].titulo).toBe('Garantías y Mecanismos de Cobertura del Riesgo');
    expect(pasos[4].numeroFormateado).toBe('05');
    expect(pasos[5].titulo).toBe('Clausulado y Parágrafos');
    expect(pasos[5].numeroFormateado).toBe('06');
  });

  it('debe permitir navegar libremente a cualquier paso con irAlPaso()', () => {
    component.stepper = { selectedIndex: 0 } as any;
    component.irAlPaso(2);
    expect(component.selectedIndex).toBe(2);
    expect(component.stepper.selectedIndex).toBe(2);

    // Devolverse al paso 0 libremente
    component.irAlPaso(0);
    expect(component.selectedIndex).toBe(0);
    expect(component.stepper.selectedIndex).toBe(0);
  });

  it('debe retroceder al paso anterior con goToPreviousStep() o navegar a consultar contratos desde el Paso 1', () => {
    component.stepper = { selectedIndex: 2 } as any;
    component.selectedIndex = 2;
    const navigateSpy = jest
      .spyOn((component as any).router, 'navigate')
      .mockResolvedValue(true);

    component.goToPreviousStep();
    expect(component.selectedIndex).toBe(1);
    expect(component.stepper.selectedIndex).toBe(1);

    component.goToPreviousStep();
    expect(component.selectedIndex).toBe(0);
    expect(component.stepper.selectedIndex).toBe(0);

    component.goToPreviousStep();
    expect(navigateSpy).toHaveBeenCalledWith([
      '/gestion-contractual/contratos/consultar',
    ]);
  });

  describe('Lógica de los 4 estados del Stepper', () => {
    it('debe marcar como "actual" el paso seleccionado activamente', () => {
      component.selectedIndex = 0;
      const paso0 = component.pasosDinamicos[0];
      expect(component.getEstadoPaso(paso0)).toBe('actual');
      expect(component.getSublabelPaso(paso0)).toBe('PASO 01 ACTIVO');
    });

    it('debe marcar como "gris" un paso no iniciado, sin campos llenos ni visitado', () => {
      component.selectedIndex = 0;
      const paso1 = component.pasosDinamicos[1];
      expect(component.getEstadoPaso(paso1)).toBe('gris');
      expect(component.getSublabelPaso(paso1)).toBe('PASO 02');
    });

    it('debe marcar como "verde" únicamente cuando el paso haya sido guardado satisfactoriamente', () => {
      component.selectedIndex = 1;
      component.marcarPasoGuardado('general');
      const paso0 = component.pasosDinamicos[0];
      expect(component.getEstadoPaso(paso0)).toBe('verde');
      expect(component.getSublabelPaso(paso0)).toBe('PASO 01 GUARDADO');
    });

    it('debe marcar como "amarillo" (alerta) si el paso fue visitado o tiene alerta pero no ha sido guardado', () => {
      component.selectedIndex = 1;
      // Simulamos que el paso 0 fue visitado o dejado sin guardar
      component.onStepSelectionChange({
        previouslySelectedIndex: 0,
        selectedIndex: 1,
      } as any);

      const paso0 = component.pasosDinamicos[0];
      expect(component.getEstadoPaso(paso0)).toBe('amarillo');
      expect(component.getSublabelPaso(paso0)).toBe('PASO 01 PENDIENTE');
    });

    it('debe permitir desmarcar un paso guardado si deja de ser válido', () => {
      component.marcarPasoGuardado('estructura');
      expect(component.pasosGuardados.has('estructura')).toBe(true);

      component.desmarcarPasoGuardado('estructura');
      expect(component.pasosGuardados.has('estructura')).toBe(false);
    });
  });

  it('recarga el contrato después de guardar el paso 1 de un contrato ya cargado', () => {
    const get = jest
      .spyOn(TestBed.inject(ContratoGeneralCrudService), 'get')
      .mockReturnValue(of({ Data: { id: 42, plazo_ejecucion: 6 } }));
    fixture.componentRef.setInput('contratoGeneralId', 42);
    fixture.detectChanges();
    expect(component.contratoGeneral?.plazo_ejecucion).toBe(6);

    get.mockReturnValue(of({ Data: { id: 42, plazo_ejecucion: 9 } }));
    component.onContratoGuardado(42);
    expect(component.contratoGeneral?.plazo_ejecucion).toBe(9);
  });

  it('recarga el contrato después de guardar el paso presupuestal', () => {
    const get = jest
      .spyOn(TestBed.inject(ContratoGeneralCrudService), 'get')
      .mockReturnValue(of({ Data: { id: 42, valor_pesos: 1000 } }));
    fixture.componentRef.setInput('contratoGeneralId', 42);
    fixture.detectChanges();
    expect(component.contratoGeneral?.valor_pesos).toBe(1000);

    get.mockReturnValue(of({ Data: { id: 42, valor_pesos: 2000 } }));
    component.onPresupuestalGuardado();
    expect(component.contratoGeneral?.valor_pesos).toBe(2000);
  });

  it('solo repite la carga de un contrato ya cargado cuando se fuerza', () => {
    const get = jest
      .spyOn(TestBed.inject(ContratoGeneralCrudService), 'get')
      .mockReturnValue(of({ Data: { id: 42 } }));
    fixture.componentRef.setInput('contratoGeneralId', 42);
    fixture.detectChanges();
    expect(get).toHaveBeenCalledTimes(1);

    component.cargarContratoGeneral();
    expect(get).toHaveBeenCalledTimes(1);

    component.cargarContratoGeneral({ forzar: true });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('muestra alerta de error y redirige a consulta cuando el contrato no existe (Data vacía)', () => {
    const alertService = TestBed.inject(AlertService);
    const alertSpy = jest.spyOn(alertService, 'showErrorAlert').mockImplementation(() => Promise.resolve());
    jest
      .spyOn(TestBed.inject(ContratoGeneralCrudService), 'get')
      .mockReturnValue(of({ Data: null }));

    fixture.componentRef.setInput('contratoGeneralId', 999);
    component.cargarContratoGeneral({ forzar: true });
    expect(alertSpy).toHaveBeenCalledWith(
      'No se encontró el contrato general especificado',
      'Contrato no encontrado'
    );
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/gestion-contractual/contratos/consultar']);
    expect(component.contratoNoEncontrado).toBe(true);
    expect(component.tituloVista).toBe('Contrato no encontrado');
  });

  it('muestra alerta "Contrato no encontrado" y redirige a consulta cuando el CRUD responde 404', () => {
    const alertService = TestBed.inject(AlertService);
    const alertSpy = jest.spyOn(alertService, 'showErrorAlert').mockImplementation(() => Promise.resolve());
    jest
      .spyOn(TestBed.inject(ContratoGeneralCrudService), 'get')
      .mockReturnValue(throwError(() => ({ status: 404, message: 'Not found' })));

    fixture.componentRef.setInput('contratoGeneralId', 999999);
    component.cargarContratoGeneral({ forzar: true });
    expect(alertSpy).toHaveBeenCalledWith(
      'No se encontró el contrato general especificado',
      'Contrato no encontrado'
    );
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/gestion-contractual/contratos/consultar']);
    expect(component.contratoNoEncontrado).toBe(true);
    expect(component.tituloVista).toBe('Contrato no encontrado');
  });

  it('muestra alerta de error genérico cuando la consulta al CRUD falla con 500 y no redirige', () => {
    const alertService = TestBed.inject(AlertService);
    const alertSpy = jest.spyOn(alertService, 'showErrorAlert').mockImplementation(() => Promise.resolve());
    jest
      .spyOn(TestBed.inject(ContratoGeneralCrudService), 'get')
      .mockReturnValue(throwError(() => ({ status: 500, message: 'Fallo de conexión' })));

    fixture.componentRef.setInput('contratoGeneralId', 999);
    component.cargarContratoGeneral({ forzar: true });
    expect(alertSpy).toHaveBeenCalledWith('Error al cargar el contrato general');
    expect(mockRouter.navigate).not.toHaveBeenCalled();
  });

  describe('dirección después de crear el contrato (#450)', () => {
    let location: Location;
    let replaceState: jest.SpyInstance;

    beforeEach(() => {
      location = TestBed.inject(Location);
      replaceState = jest.spyOn(location, 'replaceState').mockImplementation(() => undefined);
      jest
        .spyOn(TestBed.inject(ContratoGeneralCrudService), 'get')
        .mockReturnValue(of({ Data: { id: 42, plazo_ejecucion: 6 } }));
    });

    it('en /registrar pasa a /editar/{id} reemplazando la entrada del historial, sin navegar', () => {
      jest.spyOn(location, 'path').mockReturnValue('/gestion-contractual/contratos/registrar');

      component.onContratoGuardado(42);

      expect(replaceState).toHaveBeenCalledTimes(1);
      expect(replaceState).toHaveBeenCalledWith('/gestion-contractual/contratos/editar/42', '', history.state);
      expect(mockRouter.navigate).not.toHaveBeenCalled();
      // El mismo componente queda con el contrato cargado: el siguiente guardado del paso 1 es PUT.
      expect(component.contratoGeneralId()).toBe(42);
      expect(component.contratoGeneral?.id).toBe(42);
    });

    it('también con la ruta corta /contratos/registrar y sin conservar la consulta', () => {
      jest.spyOn(location, 'path').mockReturnValue('/contratos/registrar?origen=consulta');

      component.onContratoGuardado(42);

      expect(replaceState).toHaveBeenCalledWith('/contratos/editar/42', '', history.state);
    });

    it('en /editar/{id} no cambia la dirección', () => {
      jest.spyOn(location, 'path').mockReturnValue('/gestion-contractual/contratos/editar/42');

      component.onContratoGuardado(42);

      expect(replaceState).not.toHaveBeenCalled();
    });
  });

  describe('tituloVista', () => {
    it('debe retornar "Registrar Contrato" cuando no está en editMode', () => {
      fixture.componentRef.setInput('editMode', false);
      expect(component.tituloVista).toBe('Registrar Contrato');
    });

    it('debe retornar "Edición del contrato {numero}" cuando está en editMode y tiene numero_contrato', () => {
      fixture.componentRef.setInput('editMode', true);
      component.contratoGeneral = { numero_contrato: 'CT-2026-089' } as any;
      expect(component.tituloVista).toBe('Edición del contrato CT-2026-089');
    });

    it('debe retornar "Edición del contrato {id}" si tiene contratoGeneralId pero no numero_contrato', () => {
      fixture.componentRef.setInput('editMode', true);
      fixture.componentRef.setInput('contratoGeneralId', 42);
      component.contratoGeneral = undefined;
      expect(component.tituloVista).toBe('Edición del contrato 42');
    });
  });

  describe('validación de responsables en edición (#456)', () => {
    it('muestra banner persistente y abre modal si detecta cambios o vencimientos antes de la firma del ordenador', () => {
      const crud = TestBed.inject(ContratoGeneralCrudService);
      const valService = TestBed.inject(ValidacionResponsablesService);
      const dialog = TestBed.inject(MatDialog);
      jest.spyOn(crud, 'get').mockReturnValue(
        of({ Data: { id: 88, unidad_ejecutora_id: environment.UNIDADES_EJECUTORAS.RECTORIA, numero_contrato: 'RC-88' } })
      );
      jest.spyOn(valService, 'validarContrato').mockReturnValue(
        of({
          contratoId: 88,
          numeroContrato: 'RC-88',
          ordenador: {
            registrado: {
              id: 1,
              rolId: 3,
              nombre: 'Ana',
              cargo: 'Rector',
              documento: '1',
              fechaInicio: '2026-01-01',
              fechaFin: '2026-12-01',
              fechaFinTexto: '01/12/2026',
              estadoVigencia: 'vencido',
            },
            vigente: {
              id: 2,
              rolId: 3,
              nombre: 'Luis',
              cargo: 'Rector',
              documento: '2',
              fechaInicio: '2026-12-02',
              fechaFin: '2027-12-31',
              fechaFinTexto: '31/12/2027',
              estadoVigencia: 'vigente',
            },
            cambioDetectado: true,
            vencido: true,
          },
          supervisores: [
            {
              registrado: {
                dependenciaId: 21,
                dependenciaNombre: 'Oficina',
                nombre: 'Sup',
                cargo: 'Jefe',
                documento: '3',
                fechaInicio: '2026-01-01',
                fechaFin: '2026-12-10',
                fechaFinTexto: '10/12/2026',
                estadoVigencia: 'vencido',
              },
              vigente: null,
              cambioDetectado: false,
              vencido: true,
            },
          ],
          hayCambioOrdenador: true,
          hayCambioSupervisor: false,
          hayCambios: true,
          hayVencidos: true,
          yaFirmadoPorOrdenador: false,
          errorConsulta: false,
        })
      );
      const openSpy = jest.spyOn(dialog, 'open').mockReturnValue({ afterClosed: () => of({ confirmado: true }) } as any);

      fixture.componentRef.setInput('editMode', true);
      fixture.componentRef.setInput('viewMode', false);
      fixture.componentRef.setInput('contratoGeneralId', 88);
      fixture.detectChanges();

      expect(component.validacionResponsables?.hayCambios).toBe(true);
      expect(component.validacionResponsables?.ordenador.vigente?.nombre).toBe('Luis');
      expect(component.haySupervisorVencido).toBe(true);
      expect(openSpy).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({ modo: 'edicion', contratoId: 88 }),
        })
      );
    });

    it('no muestra banner ni modal si el ordenador ya firmó', () => {
      const crud = TestBed.inject(ContratoGeneralCrudService);
      const valService = TestBed.inject(ValidacionResponsablesService);
      const dialog = TestBed.inject(MatDialog);
      jest.spyOn(crud, 'get').mockReturnValue(
        of({ Data: { id: 89, unidad_ejecutora_id: environment.UNIDADES_EJECUTORAS.RECTORIA } })
      );
      jest.spyOn(valService, 'validarContrato').mockReturnValue(
        of({
          contratoId: 89,
          numeroContrato: 'ID #89',
          ordenador: { registrado: null, vigente: null, cambioDetectado: true, vencido: true },
          supervisores: [],
          hayCambioOrdenador: true,
          hayCambioSupervisor: false,
          hayCambios: true,
          hayVencidos: true,
          yaFirmadoPorOrdenador: true,
          errorConsulta: false,
        })
      );
      const openSpy = jest.spyOn(dialog, 'open');

      fixture.componentRef.setInput('editMode', true);
      fixture.componentRef.setInput('viewMode', false);
      fixture.componentRef.setInput('contratoGeneralId', 89);
      fixture.detectChanges();

      expect(component.validacionResponsables).toBeNull();
      expect(openSpy).not.toHaveBeenCalled();
    });
  });

  describe('Visibilidad condicional anidada de Amparos y Garantías', () => {
    it('al seleccionar "3-Orden" mantiene oculto por defecto el stepper de amparos y garantías y muestra especificaciones técnicas', () => {
      component.onTipoCompromisoChange(environment.ORDEN_ID.toString());

      expect(component.showEspecificacionesTecnicas).toBe(true);
      expect(component.showAplicaPoliza).toBe(false);
      expect(component.pasosDinamicos.some((p) => p.id === 'garantias')).toBe(false);
    });

    it('en "3-Orden", muestra el stepper de amparos y garantías si "Aplica Póliza" es "Sí" (1) y lo oculta si es "No" (0)', () => {
      component.onTipoCompromisoChange(environment.ORDEN_ID.toString());
      expect(component.showAplicaPoliza).toBe(false);

      component.onAplicaPolizaChange('1');
      expect(component.showAplicaPoliza).toBe(true);
      expect(component.pasosDinamicos.some((p) => p.id === 'garantias')).toBe(true);

      component.onAplicaPolizaChange('0');
      expect(component.showAplicaPoliza).toBe(false);
      expect(component.pasosDinamicos.some((p) => p.id === 'garantias')).toBe(false);
    });

    it.each([
      ['Contrato', environment.CONTRATO_ID],
      ['Convenio', environment.CONVENIO_ID],
    ])(
      'para %s (%s) mantiene visible de forma regular el stepper de amparos y garantías y oculta especificaciones técnicas',
      (_nombre, tipoCompromisoId) => {
        component.onTipoCompromisoChange(tipoCompromisoId.toString());

        expect(component.showEspecificacionesTecnicas).toBe(false);
        expect(component.showAplicaPoliza).toBe(true);
        expect(component.pasosDinamicos.some((p) => p.id === 'garantias')).toBe(true);
      }
    );

    it('al cambiar de Contrato o Convenio a "3-Orden", vuelve a ocultar por defecto el stepper de garantías hasta seleccionar "Sí"', () => {
      component.onTipoCompromisoChange(environment.CONTRATO_ID.toString());
      expect(component.showAplicaPoliza).toBe(true);

      component.onTipoCompromisoChange(environment.ORDEN_ID.toString());
      expect(component.showAplicaPoliza).toBe(false);

      component.onAplicaPolizaChange('1');
      expect(component.showAplicaPoliza).toBe(true);
    });

    it('al cargar un Contrato existente con aplica_poliza null mantiene visible el stepper de garantías', () => {
      jest
        .spyOn(TestBed.inject(ContratoGeneralCrudService), 'get')
        .mockReturnValue(
          of({
            Data: {
              id: 77,
              tipo_compromiso_id: environment.CONTRATO_ID,
              aplica_poliza: null,
            },
          })
        );

      fixture.componentRef.setInput('contratoGeneralId', 77);
      fixture.detectChanges();

      expect(component.showEspecificacionesTecnicas).toBe(false);
      expect(component.showAplicaPoliza).toBe(true);
      expect(component.pasosDinamicos.some((p) => p.id === 'garantias')).toBe(true);
    });

    it('en PasoInfoGeneralComponent despliega "Aplica Póliza" solo para "3-Orden" y lo oculta para Contrato y Convenio', async () => {
      TestBed.resetTestingModule();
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
            useValue: { showErrorAlert: jest.fn(), showSuccessAlert: jest.fn() },
          },
          { provide: RolService, useValue: { getRol: () => [], cargarRol: jest.fn().mockResolvedValue(undefined) } },
        ],
        schemas: [NO_ERRORS_SCHEMA],
      });
      const pasoFixture = TestBed.createComponent(PasoInfoGeneralComponent);
      const paso = pasoFixture.componentInstance;
      pasoFixture.detectChanges();
      await pasoFixture.whenStable();
      await new Promise((r) => setTimeout(r));

      const polizaSpy = jest.spyOn(paso.aplicaPolizaChange, 'emit');

      paso.formInfoGeneral.get('tipoCompromisoId')?.setValue(environment.ORDEN_ID);
      expect(paso.formInfoGeneral.get('aplicaPoliza')?.enabled).toBe(true);
      expect(paso.campoAplica('aplicaPoliza')).toBe(true);

      paso.formInfoGeneral.get('aplicaPoliza')?.setValue('1');
      expect(polizaSpy).toHaveBeenLastCalledWith('1');

      paso.formInfoGeneral.get('aplicaPoliza')?.setValue('0');
      expect(polizaSpy).toHaveBeenLastCalledWith('0');

      for (const tipoId of [environment.CONTRATO_ID, environment.CONVENIO_ID]) {
        paso.formInfoGeneral.get('tipoCompromisoId')?.setValue(tipoId);
        expect(paso.formInfoGeneral.get('aplicaPoliza')?.disabled).toBe(true);
        expect(paso.campoAplica('aplicaPoliza')).toBe(false);
      }
    });

    it('al guardar obligaciones y al entrar al paso de cláusulas recarga contratoGeneral para reflejar objeto y actividades (#426)', () => {
      const crud = TestBed.inject(ContratoGeneralCrudService);
      const getSpy = jest.spyOn(crud, 'get').mockReturnValue(
        of({
          Data: {
            id: 55,
            objeto: 'Objeto actualizado en paso 3',
            actividades: '01. Actividad guardada',
            aplica_poliza: false,
          },
        })
      );

      fixture.componentRef.setInput('contratoGeneralId', 55);
      fixture.detectChanges();
      getSpy.mockClear();

      component.onObligacionesGuardadas();
      expect(getSpy).toHaveBeenCalledTimes(1);
      expect(getSpy).toHaveBeenCalledWith(55);
      expect(component.contratoGeneral?.objeto).toBe('Objeto actualizado en paso 3');
      expect(component.contratoGeneral?.actividades).toBe('01. Actividad guardada');

      getSpy.mockClear();
      const idxClausulas = component.pasosDinamicos.find((p) => p.id === 'clausulas')!.index;
      component.onStepSelectionChange({ previouslySelectedIndex: 2, selectedIndex: idxClausulas } as any);
      expect(component.esPasoClausulasActivo).toBe(true);
      expect(getSpy).toHaveBeenCalledTimes(1);
    });

    it('marca el Paso 02 (responsables) en verde cuando supervisores y contratista cargan guardados y conserva verde al entrar y salir', () => {
      component.selectedIndex = 0;
      const pasoResponsables = component.pasosDinamicos.find((p) => p.id === 'responsables')!;
      expect(component.getEstadoPaso(pasoResponsables)).toBe('gris');

      component.onPasoSupervisoresCompleted(true);
      expect(component.getEstadoPaso(pasoResponsables)).toBe('gris');

      component.onPasoContratistasCompleted(true);
      expect(component.getEstadoPaso(pasoResponsables)).toBe('verde');
      expect(component.getSublabelPaso(pasoResponsables)).toBe('PASO 02 GUARDADO');

      // Entrar al Paso 02 y salir al Paso 03 no debe marcarlo en amarillo
      component.onStepSelectionChange({ previouslySelectedIndex: 0, selectedIndex: 1 } as any);
      expect(component.getEstadoPaso(pasoResponsables)).toBe('actual');

      component.onStepSelectionChange({ previouslySelectedIndex: 1, selectedIndex: 2 } as any);
      expect(component.getEstadoPaso(pasoResponsables)).toBe('verde');
    });

    it('finalizarRegistroContrato() marca cláusulas como guardado y navega a la tabla de gestión de contratos', () => {
      component.finalizarRegistroContrato();
      expect(component.pasosGuardados.has('clausulas')).toBe(true);
      expect(mockRouter.navigate).toHaveBeenCalledWith(['/gestion-contractual/contratos/consultar']);
    });

    it('onPasoClausulasCompleted(false) desmarca cláusulas de pasosGuardados cuando falla el guardado', () => {
      component.onPasoClausulasCompleted(true);
      expect(component.pasosGuardados.has('clausulas')).toBe(true);

      component.onPasoClausulasCompleted(false);
      expect(component.pasosGuardados.has('clausulas')).toBe(false);
    });
  });
});
