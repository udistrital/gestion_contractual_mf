import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, Input, NO_ERRORS_SCHEMA, TemplateRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { Router, ActivatedRoute } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ParametrosService } from 'src/app/services/parametros.service';
import { accionesPorRolYEstado } from 'src/app/utils/accionesPorRolYEstado';
import { environment } from 'src/environments/environment';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { RolService } from 'src/app/services/rol.service';
import { UserService } from 'src/app/services/user.service';
import { MinutaDocumentoService } from 'src/app/services/minuta-documento.service';
import { ErrorMinuta } from 'src/app/types/types';
import { ConsultaContratoComponent } from './consulta-contrato.component';
import { PermisoEdicionService } from 'src/app/services/permiso-edicion.service';
import { AmparosRequeridosService, MENSAJE_FALTAN_AMPAROS } from 'src/app/services/amparos-requeridos.service';
import { ValidacionResponsablesService } from 'src/app/services/validacion-responsables.service';
import { ModalSeleccionarUeComponent } from './modal-seleccionar-ue/modal-seleccionar-ue.component';
import { ModalValidarContratistaComponent } from './modal-validar-contratista/modal-validar-contratista.component';

// Ids provisionales de ENVIADO_SIN_APROBACION y EN_REVISION_CONTRAPARTES solo en este spec: con 0
// (aún sin parámetro) las acciones del jefe y de las partes están inactivas y no se podrían probar.
jest.mock('src/environments/environment', () => {
  const { environment: real } = jest.requireActual('src/environments/environment');
  return {
    environment: {
      ...real,
      ESTADOS_INTERNOS: {
        ...real.ESTADOS_INTERNOS,
        ENVIADO_SIN_APROBACION: 99998,
        EN_REVISION_CONTRAPARTES: 99997,
      },
    },
  };
});

const RECTORIA = environment.UNIDADES_EJECUTORAS.RECTORIA;
const IDEXUD = environment.UNIDADES_EJECUTORAS.IDEXUD;

@Component({
  selector: 'plantilla-tarjeta-contenedora',
  template: '<ng-container *ngTemplateOutlet="contenido"></ng-container>',
  standalone: false,
})
class StubPlantillaTarjetaComponent {
  @Input() title = '';
  @Input() contenido!: TemplateRef<unknown>;
}

describe('ConsultaContratoComponent', () => {
  let component: ConsultaContratoComponent;
  let fixture: ComponentFixture<ConsultaContratoComponent>;
  let mockAlertService: { showErrorAlert: jest.Mock; showSuccessAlert: jest.Mock; showConfirmAlert: jest.Mock };
  let mockMatDialog: { open: jest.Mock };
  let mockParametrosService: { get: jest.Mock; getParametrosPorTipo: jest.Mock; getParametroPorPadreIdyTipoId: jest.Mock; };
  let mockContratoMidService: { getContratos: jest.Mock; getEstados: jest.Mock; postEstadoContrato: jest.Mock };
  let mockRolService: { getRol: jest.Mock };
  let mockRouter: { navigate: jest.Mock };
  let mockUserService: { getPersonaId: jest.Mock };
  let mockPermisoEdicion: { creador: jest.Mock };
  /** El contrato `id` lo creó la persona `creador`, y la sesión es de `persona`. */
  const conCreador = (id: number, creador: number | null, persona = 1) => {
    (component as any).personaSesion = persona;
    (component as any).creadores.set(id, creador);
  };
  let mockAmparosRequeridos: { motivoBloqueo: jest.Mock };
  let mockMinutaDocumento: { registrarMinutaVigente: jest.Mock };

  beforeEach(() => {
    mockAlertService = {
      showErrorAlert: jest.fn().mockResolvedValue(true),
      showSuccessAlert: jest.fn().mockResolvedValue(true),
      showConfirmAlert: jest.fn().mockResolvedValue({ isConfirmed: false }),
    };

    mockMatDialog = {
      open: jest.fn(),
    };

    mockParametrosService = {
      get: jest.fn().mockReturnValue(of({ Status: '200', Data: [{ Id: 1, Nombre: '01 - Rectoría' }] })),
      getParametrosPorTipo: jest.fn().mockResolvedValue({
        [environment.UNIDAD_EJECUTORA_ID]: [
          { Id: 1, Nombre: '01 - Rectoría' },
          { Id: 2, Nombre: '02 - IDEXUD' },
        ],
        [environment.VIGENCIA_ID]: [
          { Id: 1, Nombre: '2026' },
          { Id: 2, Nombre: '2025' },
        ],
        [environment.TIPO_CONTRATO_ID]: [{ Id: 1, Nombre: 'Prestación de Servicios' }],
        [environment.TIPO_PERSONA_ID]: [{ Id: 1, Nombre: 'Natural' }],
        [environment.TIPO_ESTADO_ID]: [
          { Id: 6774, Nombre: 'Suscrito' },
          { Id: 6773, Nombre: 'Por suscribir' },
        ],
      }),
      getParametroPorPadreIdyTipoId: jest.fn().mockReturnValue([]),
    };

    mockContratoMidService = {
      getContratos: jest.fn().mockReturnValue(
        of({
          Success: true,
          Status: 200,
          Data: [
            {
              id: 101,
              numero_contrato: 'CTR-2026-0042',
              vigencia: '2026',
              tipoContratoId: 'Prestación de Servicios',
              estados: { estado_parametro_id: 6774, estado_parametro: 'Suscrito' },
              contratista: { nombre: 'CONTRATISTA DOS DE PRUEBA', numero_documento: '1000000002' },
            },
            {
              id: 102,
              numero_contrato: 'CTR-2026-0089',
              vigencia: '2026',
              tipoContratoId: 'Prestación de Servicios',
              estados: { estado_parametro_id: 6773, estado_parametro: 'Por suscribir' },
              contratista: { nombre: 'CONTRATISTA TRES DE PRUEBA', numero_documento: '1000000006' },
            },
          ],
          Metadata: { total: 2 },
        })
      ),
      getEstados: jest.fn().mockReturnValue(of({ Success: true, Status: 200, Data: [] })),
      postEstadoContrato: jest
        .fn()
        .mockReturnValue(of({ Success: true, Status: 201, Data: { estado: { id: 1 }, numero_contrato: null } })),
    };

    mockRolService = {
      getRol: jest.fn().mockReturnValue(['JEFE_CONTRATACION_RECTOR']),
    };

    mockRouter = {
      navigate: jest.fn(),
    };

    mockUserService = {
      getPersonaId: jest.fn().mockResolvedValue(1),
    };

    mockMinutaDocumento = {
      registrarMinutaVigente: jest.fn().mockReturnValue(of(501)),
    };

    mockPermisoEdicion = {
      creador: jest.fn().mockResolvedValue(null),
    };
    mockAmparosRequeridos = { motivoBloqueo: jest.fn().mockReturnValue(of(null)) };

    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [ConsultaContratoComponent, StubPlantillaTarjetaComponent],
      providers: [
        FormBuilder,
        { provide: AlertService, useValue: mockAlertService },
        { provide: MatDialog, useValue: mockMatDialog },
        { provide: ParametrosService, useValue: mockParametrosService },
        { provide: ContratoGeneralMidService, useValue: mockContratoMidService },
        { provide: MinutaDocumentoService, useValue: mockMinutaDocumento },
        { provide: UserService, useValue: mockUserService },
        { provide: RolService, useValue: mockRolService },
        { provide: PermisoEdicionService, useValue: mockPermisoEdicion },
        { provide: AmparosRequeridosService, useValue: mockAmparosRequeridos },
        { provide: Router, useValue: mockRouter },
        { provide: ActivatedRoute, useValue: { snapshot: {}, paramMap: of({ get: () => null }), parent: {} } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(ConsultaContratoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe crearse correctamente e inicializar rol JEFE', () => {
    expect(component).toBeTruthy();
    expect(component.rolActivo).toBe('JEFE');
    expect(component.totalRegistros).toBe(2);
  });

  it('debe inicializar rol ABOGADO si el usuario solo tiene roles de abogado', () => {
    mockRolService.getRol.mockReturnValue(['ABOGADO_CONTRATACION_RECTOR']);
    const fixtureAbogado = TestBed.createComponent(ConsultaContratoComponent);
    const compAbogado = fixtureAbogado.componentInstance;
    compAbogado.roles = ['ABOGADO_CONTRATACION_RECTOR'];
    compAbogado.determinarRolInicial();
    expect(compAbogado.rolActivo).toBe('ABOGADO');
  });

  it('debe inicializar rol ORDENADOR si el usuario tiene rol de ordenador', () => {
    component.roles = ['ORDENADOR_DEL_GASTO'];
    component.determinarRolInicial();
    expect(component.rolActivo).toBe('ORDENADOR');
  });

  it('debe inicializar rol PROVEEDOR si el usuario tiene rol de proveedor o contratista', () => {
    component.roles = ['PROVEEDOR'];
    component.determinarRolInicial();
    expect(component.rolActivo).toBe('PROVEEDOR');

    component.roles = ['CONTRATISTA'];
    component.determinarRolInicial();
    expect(component.rolActivo).toBe('PROVEEDOR');
  });

  it('debe pasar al resumen de estados solo la unidad ejecutora del rol del tablero', () => {
    expect(component.unidadesPanel).toEqual([6818]);
  });

  it.each([
    [['JEFE_CONTRATACION_IDEXUD'], [6819]],
    [['ABOGADO_CONTRATACION_RECTOR'], [6818]],
    [['ADMIN_ARGO'], []],
    [['CONTRATISTA'], []],
  ])('roles %p: el resumen de estados consulta las unidades %p', async (roles, unidades) => {
    mockRolService.getRol.mockReturnValue(roles);
    const comp = TestBed.createComponent(ConsultaContratoComponent).componentInstance;
    await comp.ngOnInit();
    expect(comp.unidadesPanel).toEqual(unidades);
  });

  it('debe permitir cambiar entre los 4 roles en modo pruebas locales y recargar consulta', () => {
    mockContratoMidService.getContratos.mockClear();
    component.documentoUsuario = '10203040';
    for (const rol of ['ABOGADO', 'ORDENADOR', 'PROVEEDOR', 'JEFE'] as const) {
      component.cambiarRolPruebas(rol);
      expect(component.rolActivo).toBe(rol);
    }
    expect(mockContratoMidService.getContratos).toHaveBeenCalledTimes(4);
  });

  it('debe reaccionar al cambio de vigencia y consultar nuevamente', () => {
    const spyConsultar = jest.spyOn(component, 'consultar');
    component.onVigenciaChange('2025');
    expect(component.vigenciaSeleccionada).toBe('2025');
    expect(component.form.get('vigencia')?.value).toBe('2025');
    expect(spyConsultar).toHaveBeenCalled();
  });

  it('debe filtrar al seleccionar una pestaña de estado con su ID numérico', () => {
    const spyConsultar = jest.spyOn(component, 'consultar');
    component.seleccionarPestanaEstado('6773');
    expect(component.estadoTabActivo).toBe('6773');
    expect(component.form.get('estado')?.value).toBe('6773');
    expect(spyConsultar).toHaveBeenCalled();
  });

  it('debe alternar la visibilidad de los filtros superiores con toggleFiltros', () => {
    expect(component.filtrosExpandidos).toBe(false);
    component.toggleFiltros();
    expect(component.filtrosExpandidos).toBe(true);
    component.toggleFiltros();
    expect(component.filtrosExpandidos).toBe(false);
  });

  it('debe detectar correctamente si hay filtros activos y generar el resumen informativo', () => {
    const anioActual = new Date().getFullYear().toString();
    expect(component.hayFiltrosActivos()).toBe(true);
    expect(component.getResumenFiltrosActivos()).toContain(`Vigencia: ${anioActual}`);

    component.form.patchValue({ contratista: 'CONTRATISTA DOS' });
    expect(component.hayFiltrosActivos()).toBe(true);
    expect(component.getResumenFiltrosActivos()).toContain('Contratista: CONTRATISTA DOS');

    component.form.patchValue({ vigencia: '', contratista: '' });
    component.vigenciaSeleccionada = '';
    expect(component.hayFiltrosActivos()).toBe(false);
    expect(component.getResumenFiltrosActivos()).toContain('Haga clic para desplegar');
  });

  it('debe mapear nombre o ID de estado a número entero en prepararParametros para evitar error 400', () => {
    component.form.patchValue({ estado: 'Por suscribir' });
    const params1 = component['prepararParametros']();
    expect(typeof params1.estados.estado_parametro_id).toBe('number');
    expect(params1.estados.estado_parametro_id).toBe(6773);

    component.form.patchValue({ estado: '6774' });
    const params2 = component['prepararParametros']();
    expect(params2.estados.estado_parametro_id).toBe(6774);
  });

  it('debe filtrar la tabla por el estado elegido en las tarjetas de resumen', () => {
    const consultarSpy = jest.spyOn(component, 'consultar');
    component.seleccionarPestanaEstado('6774');
    expect(component.estadoTabActivo).toBe('6774');
    expect(component.form.get('estado')?.value).toBe('6774');
    expect(consultarSpy).toHaveBeenCalled();
  });

  it('debe abrir modal de selección de Unidad Ejecutora y encadenar validación de contratista al confirmar', () => {
    const mockDialogUe = {
      afterClosed: jest.fn().mockReturnValue(of({ id: 1, codigo: '01', nombre: '01 - Rectoría' })),
    };
    const mockDialogContratista = {
      afterClosed: jest.fn().mockReturnValue(
        of({
          accion: 'crearContrato',
          contratista: { proveedor: { nombre: 'CONTRATISTA DE PRUEBA' } },
        })
      ),
    };

    mockMatDialog.open
      .mockReturnValueOnce(mockDialogUe)
      .mockReturnValueOnce(mockDialogContratista);

    component.abrirModalCrearContrato();

    expect(mockMatDialog.open).toHaveBeenCalledWith(ModalSeleccionarUeComponent, expect.any(Object));
    expect(mockMatDialog.open).toHaveBeenCalledWith(ModalValidarContratistaComponent, expect.objectContaining({
      data: { unidadEjecutora: { id: 1, codigo: '01', nombre: '01 - Rectoría' } }
    }));
    expect(mockRouter.navigate).toHaveBeenCalledWith(['registrar'], {
      relativeTo: component['route'].parent,
      state: {
        unidadEjecutora: '01',
        unidadEjecutoraId: 1,
        unidadEjecutoraNombre: '01 - Rectoría',
        contratistaPrevalidado: { proveedor: { nombre: 'CONTRATISTA DE PRUEBA' } },
        bloquearContratista: true,
      },
    });
  });

  it('debe abrir modal de validación de contratista y encadenar modal de UE al seleccionar crear contrato', () => {
    const mockDialogProveedor = {
      afterClosed: jest.fn().mockReturnValue(
        of({
          accion: 'crearContrato',
          contratista: { proveedor: { nombre: 'CONTRATISTA DE PRUEBA' } },
        })
      ),
    };
    const mockDialogUe = {
      afterClosed: jest.fn().mockReturnValue(of({ id: 2, codigo: '02', nombre: '02 - IDEXUD' })),
    };

    mockMatDialog.open
      .mockReturnValueOnce(mockDialogProveedor)
      .mockReturnValueOnce(mockDialogUe);

    component.abrirModalValidarContratista();

    expect(mockMatDialog.open).toHaveBeenCalledWith(ModalValidarContratistaComponent, expect.any(Object));
    expect(mockMatDialog.open).toHaveBeenCalledWith(ModalSeleccionarUeComponent, expect.any(Object));
    expect(mockRouter.navigate).toHaveBeenCalledWith(['registrar'], {
      relativeTo: component['route'].parent,
      state: {
        unidadEjecutora: '02',
        unidadEjecutoraId: 2,
        unidadEjecutoraNombre: '02 - IDEXUD',
        contratistaPrevalidado: { proveedor: { nombre: 'CONTRATISTA DE PRUEBA' } },
        bloquearContratista: true,
      },
    });
  });

  it('debe retornar la clase de color correcta según el estado en getEstadoBadgeClass', () => {
    expect(component.getEstadoBadgeClass({ estados: { nombre_estado: 'Borrador' } } as any)).toBe('status-borrador');
    expect(component.getEstadoBadgeClass({ estados: { nombre_estado: 'Por suscribir' } } as any)).toBe('status-suscribir');
    expect(component.getEstadoBadgeClass({ estados: { nombre_estado: 'Suscrito' } } as any)).toBe('status-suscrito');
    expect(component.getEstadoBadgeClass({ estados: { nombre_estado: 'Legalizado' } } as any)).toBe('status-legalizado');
    expect(component.getEstadoBadgeClass({ estados: { nombre_estado: 'En ejecución' } } as any)).toBe('status-ejecucion');
    expect(component.getEstadoBadgeClass({ estados: { nombre_estado: 'Declinado' } } as any)).toBe('status-declinado');
  });

  it('debe retornar el nombre de la unidad ejecutora correctamente o Sin asignar si falta', () => {
    component.unidadEjecutora = [
      { Id: 1, Nombre: '01 - Rectoría' },
      { Id: 2, Nombre: '02 - IDEXUD' },
    ];
    expect(component.getNombreUnidadEjecutora(1)).toBe('01 - Rectoría');
    expect(component.getNombreUnidadEjecutora(2)).toBe('02 - IDEXUD');
    expect(component.getNombreUnidadEjecutora(6819)).toBe('02 - IDEXUD');
    expect(component.getNombreUnidadEjecutora('01 - Rectoría')).toBe('01 - Rectoría');
    expect(component.getNombreUnidadEjecutora(null)).toBe('Sin asignar');
  });

  it('debe limpiar los filtros y recargar la vista manteniendo la vigencia presente por defecto', () => {
    const anioActual = new Date().getFullYear().toString();
    component.form.patchValue({ contratista: '123', numeroContrato: '50' });
    component.estadoTabActivo = 'Suscrito';

    component.limpiarFiltros();

    expect(component.form.get('contratista')?.value).toBeNull();
    expect(component.estadoTabActivo).toBe('');
    expect(component.vigenciaSeleccionada).toBe(anioActual);
    expect(component.form.get('vigencia')?.value).toBe(anioActual);
  });

  it('debe manejar error al consultar contratos', () => {
    mockContratoMidService.getContratos.mockReturnValue(throwError(() => new Error('Error backend')));
    component.consultar();
    expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith('Error al consultar contratos');
    expect(component.isLoading).toBe(false);
  });

  it('debe limpiar tabla, total de registros y actualizar métricas ante error del MID', () => {
    component.dataSource.data = [{ id: 99 } as any];
    component.totalRegistros = 1;
    const metricasSpy = jest.spyOn(component as any, 'actualizarMetricasYAlertas');

    mockContratoMidService.getContratos.mockReturnValue(throwError(() => new Error('Error backend')));
    component.consultar();

    expect(component.dataSource.data).toEqual([]);
    expect(component.totalRegistros).toBe(0);
    expect(metricasSpy).toHaveBeenCalled();
    const tabTodos = component.pestanasEstados.find((p) => p.nombre === 'Todos');
    expect(tabTodos?.count).toBe(0);
    expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith('Error al consultar contratos');
    expect(component.isLoading).toBe(false);
  });

  it('debe resolver nombres y fallbacks acordes en lugar de N/A para tipo de contrato, persona y contratista', () => {
    component.tipoContratoId = [{ Id: 1, Nombre: 'Prestación de Servicios' }];
    component.tipoPersona = [{ Id: 1, Nombre: 'Natural' }];

    expect(component.getNombreTipoContrato(1)).toBe('Prestación de Servicios');
    expect(component.getNombreTipoContrato('Prestación de Servicios')).toBe('Prestación de Servicios');
    expect(component.getNombreTipoContrato(null)).toBe('Sin definir');

    expect(component.getTipoPersona({ contratista: { tipo_persona_id: 1 } })).toBe('Natural');
    expect(component.getTipoPersona({ contratista: { tipo_persona: 'Natural' } })).toBe('Natural');
    expect(component.getTipoPersona({ contratista: { tipo_persona: 'NATURAL' } })).toBe('Persona Natural');
    expect(component.getTipoPersona({ contratista: { tipo_persona: 'JURIDICA' } })).toBe('Persona Jurídica');
    expect(component.getTipoPersona({ contratista: { tipo_persona_id: 6711 } })).toBe('Sin registrar');
    expect(component.getTipoPersona(null)).toBe('Sin registrar');

    expect(component.getNombreContratista({ contratista: { nombre: 'CONTRATISTA CUATRO DE PRUEBA' } })).toBe('CONTRATISTA CUATRO DE PRUEBA');
    expect(component.getNombreContratista(null)).toBe('Sin asignar');
    expect(component.getDocumentoContratista({ contratista: { numero_documento: '123' } })).toBe('123');
    expect(component.getDocumentoContratista(null)).toBeNull();
  });

  it('debe incluir valor_contrato y estado en displayedColumns y formatear correctamente el valor del contrato', () => {
    expect(component.displayedColumns).toContain('valor_contrato');
    expect(component.displayedColumns).toContain('estado');
    expect(component.displayedColumns).toContain('numero_contrato');

    expect(component.getValorContrato({ valor_pesos: 50000000 })).toContain('50.000.000');
    expect(component.getValorContrato({ valor_contrato_me: 12500000 })).toContain('12.500.000');
    expect(
      component.getValorContrato({ valor_contrato_me: 12500, tipo_moneda_codigo: 'USD' })
    ).toBe('USD 12.500');
    expect(
      component.getValorContrato({ valor_contrato_me: 12500, tipo_moneda_id: 'Dólar Estadounidense' })
    ).toBe('USD 12.500');
    expect(
      component.getValorContrato({ valor_contrato_me: 8400, tipo_moneda_id: 'Euro' })
    ).toBe('EUR 8.400');
    expect(component.getValorContrato({ valor: '3500000' })).toContain('3.500.000');
    expect(component.getValorContrato({ valor_pesos: null, valor: undefined })).toBe('Por definir');
    expect(component.getValorContrato(null)).toBe('Por definir');
  });

  it('resuelve número/consecutivo, fecha_creacion en snake_case, selector Material de vigencia y acciones stickyEnd (#426)', () => {
    expect(component.getNumeroContratoDisplay({ numero_contrato: 'REC-009', consecutivo_elaboracion: '12', id: 5 })).toBe('REC-009');
    expect(component.getNumeroContratoDisplay({ numero_contrato: null, consecutivo_elaboracion: '12', id: 5 })).toBe('Elab. 12');
    expect(component.getNumeroContratoDisplay({ id: 5 })).toBe('#5');
    expect(component.getNumeroContratoDisplay({})).toBe('Por asignar');

    expect(component.getFechaRegistro({ fecha_creacion: '2026-03-10T10:00:00Z' })).toBe('2026-03-10T10:00:00Z');
    expect(component.getFechaRegistro({ fechaCreacion: '2026-03-11T10:00:00Z' })).toBe('2026-03-11T10:00:00Z');
    expect(component.getFechaRegistro({})).toBeNull();

    fixture.detectChanges();
    const nativo = fixture.nativeElement as HTMLElement;
    expect(nativo.querySelector('mat-form-field.vigencia-header-field mat-select')).not.toBeNull();
    expect(nativo.querySelector('select.vigencia-select-native')).toBeNull();
    expect(component.displayedColumns[component.displayedColumns.length - 1]).toBe('acciones');
  });

  describe('Flujo de Aprobación y Rechazo Masivo (Issue #382)', () => {
    it('debe incluir la columna "select" en columnasVisibles cuando el rol activo es JEFE', () => {
      component.rolActivo = 'JEFE';
      expect(component.columnasVisibles).toContain('select');
      expect(component.columnasVisibles[0]).toBe('select');
    });

    it('no debe incluir la columna "select" en columnasVisibles cuando el rol activo es ABOGADO', () => {
      component.rolActivo = 'ABOGADO';
      expect(component.columnasVisibles).not.toContain('select');
    });

    it('no debe incluir la columna "select" en columnasVisibles cuando el rol activo es ORDENADOR o PROVEEDOR', () => {
      component.rolActivo = 'ORDENADOR';
      expect(component.columnasVisibles).not.toContain('select');
      component.rolActivo = 'PROVEEDOR';
      expect(component.columnasVisibles).not.toContain('select');
    });

    it('debe identificar contratos pendientes de aprobación (EN_REVISION_JEFE = 6800) únicamente por estado_interno_parametro_id', () => {
      const c1: any = { id: 1, estados: { estado_interno_parametro_id: 6800 } };
      const c2: any = { id: 2, estados: { estado_interno_parametro_id: 6799 } };
      const cSinId: any = { id: 3, estados: { nombre_estado: 'No aprobar sin revisión' } };

      expect(component.esContratoPorAprobar(c1)).toBe(true);
      expect(component.esContratoPorAprobar(c2)).toBe(false);
      expect(component.getEstadoInternoId(cSinId)).toBeUndefined();
      expect(component.esContratoPorAprobar(cSinId)).toBe(false);
    });

    it('debe seleccionar y deseleccionar contratos por aprobar masivamente con toggleTodosLosContratos()', () => {
      component.dataSource.data = [
        { id: 1, estados: { estado_interno_parametro_id: 6800 }, valor_pesos: 10000000 } as any,
        { id: 2, estados: { estado_interno_parametro_id: 6800 }, valor_pesos: 20000000 } as any,
        { id: 3, estados: { estado_interno_parametro_id: 6799 }, valor_pesos: 5000000 } as any,
      ];

      expect(component.contratosPorAprobarVisibles.length).toBe(2);
      expect(component.estanTodosSeleccionados()).toBe(false);

      component.toggleTodosLosContratos();
      expect(component.seleccionContratos.selected.length).toBe(2);
      expect(component.estanTodosSeleccionados()).toBe(true);
      expect(component.valorTotalSeleccionado).toBe(30000000);
      expect(component.valorTotalSeleccionadoFormateado).toContain('30.000.000');

      component.toggleTodosLosContratos();
      expect(component.seleccionContratos.selected.length).toBe(0);
      expect(component.estanTodosSeleccionados()).toBe(false);
    });

    /** Error que recibió el modal en el último envío (lo muestra dentro del modal). */
    let errorEnModal: any;
    /** Como el modal real: ejecuta data.enviar y se cierra con enviado solo si termina bien. */
    const modalQueEnvia = (observacion: string) => {
      errorEnModal = undefined;
      mockMatDialog.open
        .mockReturnValueOnce({ afterClosed: () => of({ confirmado: true }) })
        .mockImplementationOnce((_c: unknown, config: any) => {
          let resultado: unknown;
          config.data.enviar(observacion).subscribe({
            next: () => (resultado = { confirmado: true, observacion, enviado: true }),
            error: (e: unknown) => (errorEnModal = e),
          });
          return { afterClosed: () => of(resultado) };
        });
    };

    it('debe abrir ModalEnviarAprobacionComponent y actualizar estado a EN_REVISION_JEFE', () => {
      component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
      const contrato: any = {
        id: 77,
        unidad_ejecutora_id: RECTORIA,
        estados: { estado_interno_parametro_id: 6799, nombre_estado: 'Borrador' },
      };
      modalQueEnvia('Revisión urgente');

      component.abrirModalEnviarAprobacion(contrato);

      expect(mockMatDialog.open).toHaveBeenCalled();
      expect(contrato.estados.estado_interno_parametro_id).toBe(6800);
      expect(contrato.estados.nombre_estado).toBe('Por aprobar');
      expect(contrato.observaciones).toBe('Revisión urgente');
      expect(mockAlertService.showSuccessAlert).toHaveBeenCalledWith(
        'El contrato fue enviado para aprobación de la Jefatura con éxito.'
      );
    });

    describe('envío al jefe con minuta vigente (#405)', () => {
      const borrador = (): any => ({
        id: 77,
        unidad_ejecutora_id: RECTORIA,
        estados: { estado_interno_parametro_id: 6799, nombre_estado: 'Borrador' },
      });

      beforeEach(() => (component.roles = ['ABOGADO_CONTRATACION_RECTOR']));

      it('sin amparos cuando aplica póliza no genera minuta ni cambia el estado, y el modal muestra el motivo', async () => {
        mockAmparosRequeridos.motivoBloqueo.mockReturnValue(of(MENSAJE_FALTAN_AMPAROS));
        const error = await new Promise<any>((listo) =>
          component.enviarAprobacionJefe(borrador(), 'nota').subscribe({ error: listo, complete: () => listo(null) })
        );
        expect(mockAmparosRequeridos.motivoBloqueo).toHaveBeenCalledWith(77);
        expect(error).toEqual({ mensaje: MENSAJE_FALTAN_AMPAROS });
        expect(mockMinutaDocumento.registrarMinutaVigente).not.toHaveBeenCalled();
        expect(mockContratoMidService.postEstadoContrato).not.toHaveBeenCalled();
      });

      it('registra la minuta vigente antes del estado, con el usuario y el rol del abogado', async () => {
        component.usuarioId = 33;
        const orden: string[] = [];
        mockMinutaDocumento.registrarMinutaVigente.mockImplementation(() => {
          orden.push('minuta');
          return of(501);
        });
        mockContratoMidService.postEstadoContrato.mockImplementation(() => {
          orden.push('estado');
          return of({ Data: { estado: { id: 1 } } });
        });

        await new Promise<void>((listo) =>
          component.enviarAprobacionJefe(borrador(), 'nota').subscribe({ complete: listo })
        );

        expect(orden).toEqual(['minuta', 'estado']);
        expect(mockMinutaDocumento.registrarMinutaVigente).toHaveBeenCalledWith(77, 33, 'ABOGADO_CONTRATACION_RECTOR');
        // El estado sale de la máquina de estados (C2) y se registra en el MID, que lo valida.
        expect(mockContratoMidService.postEstadoContrato).toHaveBeenCalledWith(
          77,
          {
            usuario_id: 33,
            usuario_rol: 'ABOGADO_CONTRATACION_RECTOR',
            estado_parametro_id: environment.ESTADOS_GENERALES.POR_SUSCRIBIR,
            estado_interno_parametro_id: environment.ESTADOS_INTERNOS.EN_REVISION_JEFE,
            motivo: 'nota',
          },
          'todos'
        );
      });

      it('sin el rol de abogado(a) de la unidad del contrato no genera la minuta ni envía', () => {
        component.roles = ['ABOGADO_CONTRATACION_IDEXUD'];
        let error: any;
        component.enviarAprobacionJefe(borrador(), '').subscribe({ error: (e) => (error = e) });
        expect(error?.mensaje).toBe(
          'No puede enviar este contrato a revisión: su rol o el estado del contrato no lo permiten.'
        );
        expect(mockMinutaDocumento.registrarMinutaVigente).not.toHaveBeenCalled();
        expect(mockContratoMidService.postEstadoContrato).not.toHaveBeenCalled();
      });

      it('si el MID rechaza la transición, el modal muestra su motivo', () => {
        mockContratoMidService.postEstadoContrato.mockReturnValue(
          throwError(() => ({ status: 409, details: { Message: 'El estado del contrato cambió' } }))
        );
        let error: any;
        component.enviarAprobacionJefe(borrador(), '').subscribe({ error: (e) => (error = e) });
        expect(error).toEqual({ mensaje: 'El estado del contrato cambió' });
      });

      it('si la minuta falla por faltantes, no cambia el estado y muestra el mensaje del paso', () => {
        const faltan: ErrorMinuta = {
          status: 422,
          tipo: 'faltan-datos',
          mensaje: 'Faltan datos en el paso General y Presupuestal: ordenador del gasto.',
          reintentable: true,
          faltantes: ['ordenador'],
        };
        mockMinutaDocumento.registrarMinutaVigente.mockReturnValue(throwError(() => faltan));
        const contrato = borrador();
        modalQueEnvia('');

        component.abrirModalEnviarAprobacion(contrato);

        expect(mockContratoMidService.postEstadoContrato).not.toHaveBeenCalled();
        expect(contrato.estados.estado_interno_parametro_id).toBe(6799);
        expect(mockAlertService.showSuccessAlert).not.toHaveBeenCalled();
        expect(mockAlertService.showErrorAlert).not.toHaveBeenCalled();
        expect(errorEnModal).toEqual({
          mensaje: 'No se pudo enviar el contrato. Faltan datos en el paso General y Presupuestal: ordenador del gasto.',
        });
      });

      it('si la minuta falla por un servicio (502), no cambia el estado y muestra el mensaje único de falla', () => {
        mockMinutaDocumento.registrarMinutaVigente.mockReturnValue(
          throwError(() => ({
            status: 502,
            tipo: 'servicio',
            mensaje: 'No se pudo generar la minuta. Intente en unos minutos; si el problema continúa, contacte a soporte.',
            reintentable: true,
          }))
        );
        const contrato = borrador();
        modalQueEnvia('');

        component.abrirModalEnviarAprobacion(contrato);

        expect(mockContratoMidService.postEstadoContrato).not.toHaveBeenCalled();
        expect(contrato.estados.estado_interno_parametro_id).toBe(6799);
        expect(mockAlertService.showErrorAlert).not.toHaveBeenCalled();
        expect(errorEnModal).toEqual({
          mensaje:
            'No se pudo enviar el contrato. No se pudo generar la minuta. Intente en unos minutos; si el problema continúa, contacte a soporte.',
        });
      });

      it('un error que no es de la minuta muestra el mensaje genérico, nunca un texto técnico', () => {
        mockMinutaDocumento.registrarMinutaVigente.mockReturnValue(throwError(() => new Error('boom')));
        const contrato = borrador();
        modalQueEnvia('');

        component.abrirModalEnviarAprobacion(contrato);

        expect(mockContratoMidService.postEstadoContrato).not.toHaveBeenCalled();
        expect(mockAlertService.showErrorAlert).not.toHaveBeenCalled();
        expect(errorEnModal).toEqual({
          mensaje:
            'No se pudo enviar el contrato. No se pudo generar la minuta. Intente en unos minutos; si el problema continúa, contacte a soporte.',
        });
      });

      it('si el modal se cancela, no genera la minuta ni cambia el estado', () => {
        const contrato = borrador();
        mockMatDialog.open
          .mockReturnValueOnce({ afterClosed: () => of({ confirmado: true }) })
          .mockReturnValueOnce({ afterClosed: () => of({ confirmado: false }) });

        component.abrirModalEnviarAprobacion(contrato);

        expect(mockMinutaDocumento.registrarMinutaVigente).not.toHaveBeenCalled();
        expect(mockContratoMidService.postEstadoContrato).not.toHaveBeenCalled();
        expect(contrato.estados.estado_interno_parametro_id).toBe(6799);
      });

      it('si cancela el modal de vigencia al enviar a revisión y acepta editar, navega a edición (#456)', async () => {
        const contrato = borrador();
        mockMatDialog.open.mockReturnValueOnce({ afterClosed: () => of({ confirmado: false }) });
        mockAlertService.showConfirmAlert.mockResolvedValueOnce({ isConfirmed: true });
        const router = TestBed.inject(Router) as any;
        router.url = '/gestion-contractual/contratos/consulta';
        const navSpy = jest.spyOn(router, 'navigate').mockResolvedValue(true);

        component.abrirModalEnviarAprobacion(contrato);
        await new Promise((r) => setTimeout(r));

        expect(mockAlertService.showConfirmAlert).toHaveBeenCalledWith(
          expect.stringContaining('¿Desea editar el contrato'),
          'Editar contrato'
        );
        expect(navSpy).toHaveBeenCalledWith(
          ['/gestion-contractual/contratos/editar', 77]
        );
      });

      it('si cancela el modal de vigencia y elige no editar, solo cierra (#456)', async () => {
        const contrato = borrador();
        mockMatDialog.open.mockReturnValueOnce({ afterClosed: () => of({ confirmado: false }) });
        mockAlertService.showConfirmAlert.mockResolvedValueOnce({ isConfirmed: false });
        const navSpy = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

        component.abrirModalEnviarAprobacion(contrato);
        await new Promise((r) => setTimeout(r));

        expect(navSpy).not.toHaveBeenCalled();
        expect(mockMinutaDocumento.registrarMinutaVigente).not.toHaveBeenCalled();
      });
    });

    it('debe abrir ModalAprobacionMasivaComponent y aplicar VoBo oficial a los contratos seleccionados', () => {
      const c1: any = { id: 1, unidad_ejecutora_id: RECTORIA, estados: { estado_interno_parametro_id: 6800 }, valor_pesos: 15000000 };
      const c2: any = { id: 2, unidad_ejecutora_id: RECTORIA, estados: { estado_interno_parametro_id: 6800 }, valor_pesos: 25000000 };
      component.seleccionContratos.select(c1, c2);

      mockMatDialog.open.mockReturnValue({
        afterClosed: () => of({ confirmado: true, observacion: 'VoBo registrado por Jefatura' }),
      });

      component.abrirModalAprobacionMasiva();

      expect(mockMatDialog.open).toHaveBeenCalled();
      // Por contrato, en el MID y en orden: APROBADO_JEFE (con el motivo) y EN_REVISION_CONTRAPARTES (C4+C7).
      const llamadas = mockContratoMidService.postEstadoContrato.mock.calls;
      expect(llamadas.map(([id, cambio]) => [id, cambio.estado_interno_parametro_id])).toEqual([
        [1, environment.ESTADOS_INTERNOS.APROBADO_JEFE],
        [1, environment.ESTADOS_INTERNOS.EN_REVISION_CONTRAPARTES],
        [2, environment.ESTADOS_INTERNOS.APROBADO_JEFE],
        [2, environment.ESTADOS_INTERNOS.EN_REVISION_CONTRAPARTES],
      ]);
      expect(llamadas[0][1]).toEqual(
        expect.objectContaining({ usuario_rol: 'JEFE_CONTRATACION_RECTOR', motivo: 'VoBo registrado por Jefatura' })
      );
      expect(llamadas[1][1].motivo).toBeUndefined();
      expect(c1.estados.estado_interno_parametro_id).toBe(environment.ESTADOS_INTERNOS.EN_REVISION_CONTRAPARTES);
      expect(c1.observaciones).toBe('VoBo registrado por Jefatura');
      expect(c2.estados.estado_interno_parametro_id).toBe(environment.ESTADOS_INTERNOS.EN_REVISION_CONTRAPARTES);
      expect(component.seleccionContratos.selected.length).toBe(0);
      expect(mockAlertService.showSuccessAlert).toHaveBeenCalledWith(
        'Se ha registrado el VoBo oficial para 2 contrato(s) satisfactoriamente.'
      );
    });

    it('la aprobación masiva excluye los contratos que no permite la máquina de estados e informa cada resultado', () => {
      const permitido: any = { id: 1, numero_contrato: 'A-1', unidad_ejecutora_id: RECTORIA, estados: { estado_interno_parametro_id: 6800 } };
      const otraUnidad: any = { id: 2, numero_contrato: 'B-2', unidad_ejecutora_id: IDEXUD, estados: { estado_interno_parametro_id: 6800 } };
      const otroEstado: any = { id: 3, numero_contrato: 'C-3', unidad_ejecutora_id: RECTORIA, estados: { estado_interno_parametro_id: 6799 } };
      const fallaMid: any = { id: 4, numero_contrato: 'D-4', unidad_ejecutora_id: RECTORIA, estados: { estado_interno_parametro_id: 6800 } };
      component.seleccionContratos.select(permitido, otraUnidad, otroEstado, fallaMid);
      mockContratoMidService.postEstadoContrato.mockImplementation((id: number) =>
        id === 4
          ? throwError(() => ({ status: 409, details: { Message: 'El estado del contrato cambió' } }))
          : of({ Data: { estado: { id: 1 } } })
      );
      mockMatDialog.open.mockReturnValue({ afterClosed: () => of({ confirmado: true }) });

      component.abrirModalAprobacionMasiva();

      const ids = mockContratoMidService.postEstadoContrato.mock.calls.map(([id]) => id);
      expect(ids).toEqual([1, 1, 4]);
      expect(permitido.estados.estado_interno_parametro_id).toBe(environment.ESTADOS_INTERNOS.EN_REVISION_CONTRAPARTES);
      expect(fallaMid.estados.estado_interno_parametro_id).toBe(6800);
      expect(mockAlertService.showSuccessAlert).not.toHaveBeenCalled();
      const [mensaje, titulo] = mockAlertService.showErrorAlert.mock.calls[0];
      expect(titulo).toBe('Resultado de la acción masiva');
      expect(mensaje).toContain('Se procesaron 1 de 4');
      expect(mensaje).toContain('D-4: El estado del contrato cambió');
      expect(mensaje).toContain('B-2: la acción no está permitida');
      expect(mensaje).toContain('C-3: la acción no está permitida');
    });

    it('la aprobación masiva no firma los contratos de IDEXUD: la firma del jefe (E16) exige la minuta firmada', () => {
      component.roles = ['JEFE_CONTRATACION_IDEXUD'];
      const idexud: any = { id: 7, numero_contrato: 'I-7', unidad_ejecutora_id: IDEXUD, estados: { estado_interno_parametro_id: environment.ESTADOS_INTERNOS.EN_REVISION_JEFE } };
      component.seleccionContratos.select(idexud);
      mockMatDialog.open.mockReturnValue({ afterClosed: () => of({ confirmado: true }) });

      component.abrirModalAprobacionMasiva();

      expect(mockContratoMidService.postEstadoContrato).not.toHaveBeenCalled();
      expect(idexud.estados.estado_interno_parametro_id).toBe(environment.ESTADOS_INTERNOS.EN_REVISION_JEFE);
      expect(mockAlertService.showSuccessAlert).not.toHaveBeenCalled();
      const [mensaje, titulo] = mockAlertService.showErrorAlert.mock.calls[0];
      expect(titulo).toBe('Resultado de la acción masiva');
      expect(mensaje).toContain('Se procesaron 0 de 1');
      expect(mensaje).toContain('I-7: requiere cargar la minuta firmada; apruébelo desde «Revisar Contrato»');
    });

    it('si falla el envío a firma tras aprobar, avisa que el primer paso quedó registrado', () => {
      const c1: any = { id: 1, numero_contrato: 'A-1', unidad_ejecutora_id: RECTORIA, estados: { estado_interno_parametro_id: 6800 } };
      component.seleccionContratos.select(c1);
      mockContratoMidService.postEstadoContrato.mockImplementation((_id: number, cambio: any) =>
        cambio.estado_interno_parametro_id === environment.ESTADOS_INTERNOS.EN_REVISION_CONTRAPARTES
          ? throwError(() => ({ status: 409, details: { Message: 'El estado del contrato cambió' } }))
          : of({ Data: { estado: { id: 1 } } })
      );
      mockMatDialog.open.mockReturnValue({ afterClosed: () => of({ confirmado: true }) });

      component.abrirModalAprobacionMasiva();

      const [mensaje] = mockAlertService.showErrorAlert.mock.calls[0];
      expect(mensaje).toContain('Se procesaron 0 de 1');
      expect(mensaje).toContain(
        'A-1: El estado del contrato cambió (el primer paso quedó registrado; complételo desde «Revisar Contrato»)'
      );
    });

    it('en APROBADO_JEFE el jefe de la unidad ve «Revisar Contrato» para completar el envío a firma', () => {
      const aprobado: any = { id: 5, unidad_ejecutora_id: RECTORIA, estados: { estado_interno_parametro_id: environment.ESTADOS_INTERNOS.APROBADO_JEFE } };
      component.rolActivo = 'JEFE';

      component.roles = ['JEFE_CONTRATACION_RECTOR'];
      expect(component.getAccionesPorRolYEstado(aprobado)).toContain('Revisar Contrato');
      component.roles = ['JEFE_CONTRATACION_IDEXUD'];
      expect(component.getAccionesPorRolYEstado(aprobado)).not.toContain('Revisar Contrato');
    });

    it('en FIRMADO_ORDENADOR el ordenador ya firmó: no ve «Revisar Contrato» en ninguna unidad', () => {
      const firmado = (unidad: number): any => ({
        id: 6,
        unidad_ejecutora_id: unidad,
        estados: { estado_interno_parametro_id: environment.ESTADOS_INTERNOS.FIRMADO_ORDENADOR },
      });
      component.rolActivo = 'ORDENADOR';
      component.roles = ['ORDENADOR_DEL_GASTO'];

      expect(component.getAccionesPorRolYEstado(firmado(RECTORIA))).not.toContain('Revisar Contrato');
      expect(component.getAccionesPorRolYEstado(firmado(IDEXUD))).not.toContain('Revisar Contrato');
      expect(component.getAccionesPorRolYEstado(firmado(RECTORIA))).toContain('Ver Contrato');
    });

    it('debe abrir ModalRechazoMasivoComponent y aplicar estado RECHAZADO con motivo obligatorio', () => {
      const c1: any = { id: 1, unidad_ejecutora_id: RECTORIA, estados: { estado_interno_parametro_id: 6800 } };
      component.seleccionContratos.select(c1);

      mockMatDialog.open.mockReturnValue({
        afterClosed: () => of({ confirmado: true, motivo: 'Corregir pólizas de cumplimiento' }),
      });

      component.abrirModalRechazoMasivo();

      expect(mockMatDialog.open).toHaveBeenCalled();
      expect(mockContratoMidService.postEstadoContrato).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          estado_parametro_id: environment.ESTADOS_GENERALES.POR_SUSCRIBIR,
          estado_interno_parametro_id: environment.ESTADOS_INTERNOS.RECHAZADO,
          motivo: 'Corregir pólizas de cumplimiento',
        }),
        'todos'
      );
      expect(c1.estados.estado_interno_parametro_id).toBe(6803);
      expect(c1.estados.nombre_estado).toBe('Rechazado');
      expect(c1.observaciones).toBe('Corregir pólizas de cumplimiento');
      expect(component.seleccionContratos.selected.length).toBe(0);
      expect(mockAlertService.showSuccessAlert).toHaveBeenCalledWith(
        'Se devolvieron 1 contrato(s) con las observaciones de rechazo.'
      );
    });

    it('debe abrir ModalRechazoMasivoComponent y aplicar motivos individuales por contrato cuando se seleccione modalidad individual', () => {
      const c1: any = { id: 10, unidad_ejecutora_id: RECTORIA, estados: { estado_interno_parametro_id: 6800 } };
      const c2: any = { id: 20, unidad_ejecutora_id: RECTORIA, estados: { estado_interno_parametro_id: 6800 } };
      component.seleccionContratos.select(c1, c2);

      mockMatDialog.open.mockReturnValue({
        afterClosed: () =>
          of({
            confirmado: true,
            tipoObservacion: 'individual',
            motivosPorContrato: {
              10: 'Subsanar CDP para contrato 10',
              20: 'Falta acta de inicio en contrato 20',
            },
          }),
      });

      component.abrirModalRechazoMasivo();

      expect(c1.estados.estado_interno_parametro_id).toBe(6803);
      expect(c1.observaciones).toBe('Subsanar CDP para contrato 10');
      expect(c2.estados.estado_interno_parametro_id).toBe(6803);
      expect(c2.observaciones).toBe('Falta acta de inicio en contrato 20');
      expect(component.seleccionContratos.selected.length).toBe(0);
    });

    it('debe identificar contratos con VoBo de Jefatura y rechazados', () => {
      const cVobo: any = { estados: { estado_interno_parametro_id: 6809 } };
      const cRechazado: any = { estados: { estado_interno_parametro_id: 6803 } };
      const cBorrador: any = { estados: { estado_interno_parametro_id: 6799 } };

      expect(component.tieneVoBoJefatura(cVobo)).toBe(true);
      expect(component.tieneVoBoJefatura(cBorrador)).toBe(false);
      expect(component.esContratoRechazado(cRechazado)).toBe(true);
      expect(component.esContratoRechazado(cBorrador)).toBe(false);
    });

    it('debe asignar badges y nombres de estado acordes para estados internos', () => {
      const cVobo: any = { estados: { estado_interno_parametro_id: 6809 } };
      const cAprobar: any = { estados: { estado_interno_parametro_id: 6800 } };
      const cRech: any = { estados: { estado_interno_parametro_id: 6803 } };
      const cBorrador: any = { estados: { estado_interno_parametro_id: 6799 } };

      expect(component.getEstadoBadgeClass(cVobo)).toBe('status-vobo');
      expect(component.getEstadoNombre(cVobo)).toBe('VoBo Jefatura');

      expect(component.getEstadoBadgeClass(cAprobar)).toBe('status-por-aprobar');
      expect(component.getEstadoNombre(cAprobar)).toBe('Por aprobar');

      expect(component.getEstadoBadgeClass(cRech)).toBe('status-rechazado');
      expect(component.getEstadoNombre(cRech)).toBe('Rechazado');

      expect(component.getEstadoBadgeClass(cBorrador)).toBe('status-borrador');
      expect(component.getEstadoNombre(cBorrador)).toBe('Borrador');
    });

    it('la tabla muestra el estado general con el id y el nombre que entrega el MID (ids=true), también en los estados avanzados', () => {
      const EG = environment.ESTADOS_GENERALES;
      const EI = environment.ESTADOS_INTERNOS;
      const fila = (id: number, estado_parametro: string, interno: number): any => ({
        id: 1,
        unidad_ejecutora_id: IDEXUD,
        estados: { estado_parametro_id: id, estado_parametro, estado_interno_parametro_id: interno },
      });

      [
        [fila(EG.POR_SUSCRIBIR, 'Por suscribir', EI.EN_FIRMA_CONTRATISTA), 'Por suscribir', 'status-suscribir'],
        [fila(EG.SUSCRITO, 'Suscrito', EI.FIRMADO_CONTRATISTA), 'Suscrito', 'status-suscrito'],
        [fila(EG.SUSCRITO, 'Suscrito', EI.MINUTA_APROBADA), 'Suscrito', 'status-suscrito'],
        [fila(EG.LEGALIZADO, 'Legalizado', EI.MINUTA_APROBADA), 'Legalizado', 'status-legalizado'],
        [fila(EG.EN_EJECUCION, 'En ejecución', EI.MINUTA_APROBADA), 'En ejecución', 'status-ejecucion'],
        [fila(EG.DECLINADO, 'Declinado', EI.DECLINADO), 'Declinado', 'status-declinado'],
      ].forEach(([contrato, nombre, clase]: any) => {
        expect(component.getEstadoNombre(contrato)).toBe(nombre);
        expect(component.getEstadoBadgeClass(contrato)).toBe(clase);
      });
    });

    it('un estado general fuera de los conocidos usa el nombre que entrega el MID en lugar de «Sin estado»', () => {
      const contrato: any = {
        unidad_ejecutora_id: IDEXUD,
        estados: { estado_parametro_id: 9999, estado_parametro: 'Terminado', estado_interno_parametro_id: environment.ESTADOS_INTERNOS.MINUTA_APROBADA },
      };
      expect(component.getEstadoNombre(contrato)).toBe('Terminado');
    });

    it('al registrar un estado, el nombre del estado anterior no se queda en la tabla', () => {
      const EG = environment.ESTADOS_GENERALES;
      const contrato: any = {
        unidad_ejecutora_id: RECTORIA,
        estados: {
          estado_parametro_id: EG.POR_SUSCRIBIR,
          estado_parametro: 'Por suscribir',
          estado_interno_parametro_id: environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA,
        },
      };

      (component as any).marcarEstado(contrato, {
        origen: [], evento: 'firmar', actividad: '', roles: [],
        destino: environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA, estadoGeneral: EG.SUSCRITO,
      });

      expect(contrato.estados.estado_parametro_id).toBe(EG.SUSCRITO);
      expect(component.getEstadoNombre(contrato)).toBe('Suscrito');
    });

    it('en IDEXUD el estado del jefe se llama «Por firmar»; en Rectoría sigue «Por aprobar»', () => {
      const enRevision = (unidad: number): any => ({
        unidad_ejecutora_id: unidad,
        estados: { estado_interno_parametro_id: environment.ESTADOS_INTERNOS.EN_REVISION_JEFE },
      });

      expect(component.getEstadoNombre(enRevision(IDEXUD))).toBe('Por firmar');
      expect(component.getEstadoNombre(enRevision(RECTORIA))).toBe('Por aprobar');
      expect(component.esContratoDeFirmaDelJefe(enRevision(IDEXUD))).toBe(true);
      expect(component.esContratoDeFirmaDelJefe(enRevision(RECTORIA))).toBe(false);
    });

    it('«Aprobar con VoBo» solo aplica si la selección incluye contratos que se aprueban en bloque', () => {
      const EI = environment.ESTADOS_INTERNOS;
      const idexud: any = { id: 7, unidad_ejecutora_id: IDEXUD, estados: { estado_interno_parametro_id: EI.EN_REVISION_JEFE } };
      const rectoria: any = { id: 8, unidad_ejecutora_id: RECTORIA, estados: { estado_interno_parametro_id: EI.EN_REVISION_JEFE } };

      component.seleccionContratos.select(idexud);
      expect(component.haySeleccionAprobable).toBe(false);
      expect(component.haySeleccionDeFirma).toBe(true);

      component.seleccionContratos.select(rectoria);
      expect(component.haySeleccionAprobable).toBe(true);
      expect(component.haySeleccionDeFirma).toBe(true);

      component.seleccionContratos.clear();
      component.seleccionContratos.select(rectoria);
      expect(component.haySeleccionAprobable).toBe(true);
      expect(component.haySeleccionDeFirma).toBe(false);
    });

    it('debe ejecutar abrirModalEnviarAprobacion al realizarAccion con Enviar Aprobación Jefe OC', () => {
      const spyModal = jest.spyOn(component, 'abrirModalEnviarAprobacion').mockImplementation();
      const contrato: any = { id: 8 };

      component.realizarAccion(contrato, 'Enviar Aprobación Jefe OC');
      expect(spyModal).toHaveBeenCalledWith(contrato);
    });

    it('no debe mostrar showSuccessAlert ni mutar el estado si postEstadoContrato falla en envío, aprobación o rechazo masivo', () => {
      mockContratoMidService.postEstadoContrato.mockReturnValue(throwError(() => new Error('Fallo backend')));
      component.roles = ['ABOGADO_CONTRATACION_RECTOR', 'JEFE_CONTRATACION_RECTOR'];

      const contratoEnvio: any = {
        id: 77,
        unidad_ejecutora_id: RECTORIA,
        estados: { estado_interno_parametro_id: 6799, nombre_estado: 'Borrador' },
      };
      modalQueEnvia('Revisión urgente');

      component.abrirModalEnviarAprobacion(contratoEnvio);
      expect(contratoEnvio.estados.estado_interno_parametro_id).toBe(6799);
      expect(mockAlertService.showSuccessAlert).not.toHaveBeenCalled();
      expect(errorEnModal).toEqual({ mensaje: 'No fue posible enviar el contrato para aprobación.' });

      const cLote: any = { id: 1, unidad_ejecutora_id: RECTORIA, estados: { estado_interno_parametro_id: 6800 } };
      component.seleccionContratos.select(cLote);
      mockMatDialog.open.mockReturnValueOnce({
        afterClosed: () => of({ confirmado: true, observacion: 'VoBo' }),
      });

      component.abrirModalAprobacionMasiva();
      expect(cLote.estados.estado_interno_parametro_id).toBe(6800);
      expect(mockAlertService.showSuccessAlert).not.toHaveBeenCalled();
      expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(
        expect.stringContaining('Se procesaron 0 de 1 contrato(s)'),
        'Resultado de la acción masiva'
      );
    });

    describe('Declinar (C3/E3)', () => {
      const borrador = (unidad = RECTORIA): any => ({
        id: 90,
        unidad_ejecutora_id: unidad,
        estados: { estado_interno_parametro_id: environment.ESTADOS_INTERNOS.BORRADOR, nombre_estado: 'Borrador' },
      });

      it('el abogado(a) de la unidad abre el modal de motivos con la transición DECLINAR', () => {
        component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
        mockMatDialog.open.mockReturnValue({ afterClosed: () => of({ rechazado: true }) });
        const contrato = borrador();

        component.realizarAccion(contrato, 'Declinar');

        const [, config] = mockMatDialog.open.mock.calls[0];
        expect(config.data).toEqual(
          expect.objectContaining({
            contrato_general_id: 90,
            rol: 'ABOGADO_CONTRATACION_RECTOR',
            transicion: expect.objectContaining({
              destino: environment.ESTADOS_INTERNOS.DECLINADO,
              estadoGeneral: environment.ESTADOS_GENERALES.DECLINADO,
            }),
            textos: expect.objectContaining({ boton: 'Declinar' }),
          })
        );
        expect(contrato.estados.estado_interno_parametro_id).toBe(environment.ESTADOS_INTERNOS.DECLINADO);
        expect(mockAlertService.showSuccessAlert).toHaveBeenCalledWith('El contrato fue declinado.');
      });

      it('sin permiso (abogado de otra unidad o estado no permitido) no abre el modal', () => {
        component.roles = ['ABOGADO_CONTRATACION_IDEXUD'];
        component.realizarAccion(borrador(), 'Declinar');
        component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
        const enRevision = borrador();
        enRevision.estados.estado_interno_parametro_id = environment.ESTADOS_INTERNOS.EN_REVISION_JEFE;
        component.realizarAccion(enRevision, 'Declinar');

        expect(mockMatDialog.open).not.toHaveBeenCalled();
        expect(mockAlertService.showErrorAlert).toHaveBeenCalledTimes(2);
        expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(
          'No puede declinar este contrato: su rol o el estado del contrato no lo permiten.'
        );
        expect(mockContratoMidService.postEstadoContrato).not.toHaveBeenCalled();
      });

      it('si el MID no registra la declinación, muestra su motivo y no cambia el estado', () => {
        component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
        mockMatDialog.open.mockReturnValue({
          afterClosed: () => of({ rechazado: false, mensaje: 'El estado del contrato cambió' }),
        });
        const contrato = borrador();
        component.realizarAccion(contrato, 'Declinar');
        expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith('El estado del contrato cambió');
        expect(contrato.estados.estado_interno_parametro_id).toBe(environment.ESTADOS_INTERNOS.BORRADOR);
      });
    });

    describe('Continuar sin aprobación del jefe (C6/C8)', () => {
      const EI = environment.ESTADOS_INTERNOS;
      const EG = environment.ESTADOS_GENERALES;
      const enRevision = (unidad = RECTORIA): any => ({
        id: 95,
        unidad_ejecutora_id: unidad,
        estados: { estado_interno_parametro_id: EI.EN_REVISION_JEFE, nombre_estado: 'Por aprobar' },
      });

      it('solo el jefe de Rectoría ve la acción, en EN_REVISION_JEFE', () => {
        component.rolActivo = 'JEFE';
        component.roles = ['JEFE_CONTRATACION_RECTOR'];
        expect(component.getAccionesPorRolYEstado(enRevision())).toContain('Continuar sin Aprobación');
        const borrador = enRevision();
        borrador.estados.estado_interno_parametro_id = EI.BORRADOR;
        expect(component.getAccionesPorRolYEstado(borrador)).not.toContain('Continuar sin Aprobación');

        component.roles = ['JEFE_CONTRATACION_IDEXUD'];
        expect(component.getAccionesPorRolYEstado(enRevision(IDEXUD))).not.toContain(
          'Continuar sin Aprobación'
        );
        component.rolActivo = 'ABOGADO';
        component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
        expect(component.getAccionesPorRolYEstado(enRevision())).not.toContain('Continuar sin Aprobación');
      });

      it('registra ENVIADO_SIN_APROBACION con el motivo (modal) y encadena EN_REVISION_CONTRAPARTES, sin APROBADO_JEFE', () => {
        component.roles = ['JEFE_CONTRATACION_RECTOR'];
        mockMatDialog.open
          .mockReturnValueOnce({ afterClosed: () => of({ confirmado: true }) })
          .mockReturnValueOnce({ afterClosed: () => of({ rechazado: true }) });
        const contrato = enRevision();

        component.realizarAccion(contrato, 'Continuar sin Aprobación');

        const [, config] = mockMatDialog.open.mock.calls[1];
        expect(config.data).toEqual(
          expect.objectContaining({
            contrato_general_id: 95,
            rol: 'JEFE_CONTRATACION_RECTOR',
            transicion: expect.objectContaining({
              destino: EI.ENVIADO_SIN_APROBACION,
              estadoGeneral: EG.POR_SUSCRIBIR,
            }),
          })
        );
        const cambios = mockContratoMidService.postEstadoContrato.mock.calls.map(([, c]: any[]) => c);
        expect(cambios).toEqual([
          expect.objectContaining({
            usuario_rol: 'JEFE_CONTRATACION_RECTOR',
            estado_interno_parametro_id: EI.EN_REVISION_CONTRAPARTES,
            estado_parametro_id: EG.SUSCRITO,
          }),
        ]);
        expect(cambios.some((c: any) => c.estado_interno_parametro_id === EI.APROBADO_JEFE)).toBe(false);
        expect(contrato.estados.estado_interno_parametro_id).toBe(EI.EN_REVISION_CONTRAPARTES);
        expect(component.tieneVoBoJefatura(contrato)).toBe(false);
        expect(mockAlertService.showSuccessAlert).toHaveBeenCalled();
      });

      it('si el MID no registra la decisión, muestra su motivo y no envía a firma', () => {
        component.roles = ['JEFE_CONTRATACION_RECTOR'];
        mockMatDialog.open
          .mockReturnValueOnce({ afterClosed: () => of({ confirmado: true }) })
          .mockReturnValueOnce({
            afterClosed: () => of({ rechazado: false, mensaje: 'El estado del contrato cambió' }),
          });
        const contrato = enRevision();
        component.realizarAccion(contrato, 'Continuar sin Aprobación');
        expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith('El estado del contrato cambió');
        expect(mockContratoMidService.postEstadoContrato).not.toHaveBeenCalled();
        expect(contrato.estados.estado_interno_parametro_id).toBe(EI.EN_REVISION_JEFE);
      });

      it('si falla el envío a firma, avisa que se completa desde «Revisar Contrato»', () => {
        component.roles = ['JEFE_CONTRATACION_RECTOR'];
        mockMatDialog.open
          .mockReturnValueOnce({ afterClosed: () => of({ confirmado: true }) })
          .mockReturnValueOnce({ afterClosed: () => of({ rechazado: true }) });
        mockContratoMidService.postEstadoContrato.mockReturnValueOnce(
          throwError(() => ({ status: 500 }))
        );
        const contrato = enRevision();

        component.realizarAccion(contrato, 'Continuar sin Aprobación');

        expect(contrato.estados.estado_interno_parametro_id).toBe(EI.ENVIADO_SIN_APROBACION);
        const [mensaje] = mockAlertService.showErrorAlert.mock.calls[0];
        expect(mensaje).toContain('complete el envío desde «Revisar Contrato»');
        expect(mockAlertService.showSuccessAlert).not.toHaveBeenCalled();
      });

      it('en ENVIADO_SIN_APROBACION solo el jefe de Rectoría ve «Revisar Contrato» para completar el envío', () => {
        const sinAprobacion = enRevision();
        sinAprobacion.estados.estado_interno_parametro_id = EI.ENVIADO_SIN_APROBACION;
        component.rolActivo = 'JEFE';

        component.roles = ['JEFE_CONTRATACION_RECTOR'];
        const acciones = component.getAccionesPorRolYEstado(sinAprobacion);
        expect(acciones).toContain('Revisar Contrato');
        expect(acciones).not.toContain('Continuar sin Aprobación');
        expect(component.tieneVoBoJefatura(sinAprobacion)).toBe(false);

        component.roles = ['JEFE_CONTRATACION_IDEXUD'];
        expect(component.getAccionesPorRolYEstado(sinAprobacion)).not.toContain('Revisar Contrato');
      });

      it('permite rechazar desde consulta antes de la firma del ordenador y lo bloquea si ya firmó (#456)', () => {
        const valService = TestBed.inject(ValidacionResponsablesService);
        const contrato: any = {
          id: 96,
          unidad_ejecutora_id: RECTORIA,
          estados: { estado_interno_parametro_id: EI.EN_REVISION_CONTRAPARTES },
        };
        component.roles = ['ABOGADO_CONTRATACION_RECTOR'];

        jest.spyOn(valService, 'leerEstadosContrato').mockReturnValueOnce(
          of({ actual: EI.EN_REVISION_CONTRAPARTES, historial: [EI.EN_REVISION_CONTRAPARTES] })
        );
        mockMatDialog.open.mockReturnValueOnce({ afterClosed: () => of({ rechazado: true }) });
        component.abrirModalRechazarContrato(contrato);
        expect(mockMatDialog.open).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            data: expect.objectContaining({
              contrato_general_id: 96,
              rol: 'ABOGADO_CONTRATACION_RECTOR',
              transicion: expect.objectContaining({ destino: EI.RECHAZADO }),
            }),
          })
        );
        expect(contrato.estados.estado_interno_parametro_id).toBe(EI.RECHAZADO);

        mockMatDialog.open.mockClear();
        jest.spyOn(valService, 'leerEstadosContrato').mockReturnValueOnce(
          of({
            actual: EI.EN_FIRMA_CONTRATISTA,
            historial: [EI.EN_REVISION_CONTRAPARTES, EI.EN_FIRMA_ORDENADOR, EI.FIRMADO_ORDENADOR, EI.EN_FIRMA_CONTRATISTA],
          })
        );
        component.abrirModalRechazarContrato(contrato);
        expect(mockMatDialog.open).not.toHaveBeenCalled();
        expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(
          expect.stringContaining('No es posible rechazar este contrato')
        );
      });

      it('sin permiso (jefe de IDEXUD) no abre el modal', () => {
        component.roles = ['JEFE_CONTRATACION_IDEXUD'];
        component.realizarAccion(enRevision(), 'Continuar sin Aprobación');
        expect(mockMatDialog.open).not.toHaveBeenCalled();
        expect(mockAlertService.showErrorAlert).toHaveBeenCalled();
      });
    });

    describe('Tomar para firma (Rectoría, firmas en paralelo)', () => {
      const EI = environment.ESTADOS_INTERNOS;
      const EG = environment.ESTADOS_GENERALES;
      const enContrapartes = (): any => ({
        id: 96,
        unidad_ejecutora_id: RECTORIA,
        estados: { estado_interno_parametro_id: EI.EN_REVISION_CONTRAPARTES },
      });
      let confirmar: jest.Mock;

      beforeEach(() => {
        confirmar = jest.fn().mockResolvedValue({ isConfirmed: true });
        (mockAlertService as any).showConfirmAlert = confirmar;
      });

      it('en EN_REVISION_CONTRAPARTES el ordenador y el proveedor ven la acción; el jefe y el abogado(a) no', () => {
        component.rolActivo = 'ORDENADOR';
        component.roles = ['ORDENADOR_DEL_GASTO'];
        expect(component.getAccionesPorRolYEstado(enContrapartes())).toContain('Tomar para Firma');
        component.rolActivo = 'PROVEEDOR';
        component.roles = ['PROVEEDOR'];
        expect(component.getAccionesPorRolYEstado(enContrapartes())).toContain('Tomar para Firma');
        component.rolActivo = 'JEFE';
        component.roles = ['JEFE_CONTRATACION_RECTOR'];
        expect(component.getAccionesPorRolYEstado(enContrapartes())).not.toContain('Tomar para Firma');
        component.rolActivo = 'ABOGADO';
        component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
        expect(component.getAccionesPorRolYEstado(enContrapartes())).not.toContain('Tomar para Firma');
      });

      it('cuando una parte ya lo tomó, la otra no ve la acción', () => {
        const tomadoPorOrdenador = enContrapartes();
        tomadoPorOrdenador.estados.estado_interno_parametro_id = EI.EN_FIRMA_ORDENADOR;
        component.rolActivo = 'PROVEEDOR';
        component.roles = ['PROVEEDOR'];
        expect(component.getAccionesPorRolYEstado(tomadoPorOrdenador)).not.toContain('Tomar para Firma');

        const tomadoPorContratista = enContrapartes();
        tomadoPorContratista.estados.estado_interno_parametro_id = EI.EN_FIRMA_CONTRATISTA;
        component.rolActivo = 'ORDENADOR';
        component.roles = ['ORDENADOR_DEL_GASTO'];
        expect(component.getAccionesPorRolYEstado(tomadoPorContratista)).not.toContain('Tomar para Firma');
      });

      it('el ordenador confirma y registra EN_FIRMA_ORDENADOR (C9) con su rol; el aviso nombra al contratista', async () => {
        component.roles = ['ORDENADOR_DEL_GASTO'];
        const contrato = enContrapartes();

        await component.tomarParaFirma(contrato);

        expect(confirmar.mock.calls[0][0]).toContain('el contratista no podrá firmarlo');
        expect(mockContratoMidService.postEstadoContrato.mock.calls.map(([, c]: any[]) => c)).toEqual([
          expect.objectContaining({
            usuario_rol: 'ORDENADOR_DEL_GASTO',
            estado_interno_parametro_id: EI.EN_FIRMA_ORDENADOR,
            estado_parametro_id: EG.SUSCRITO,
          }),
        ]);
        expect(contrato.estados.estado_interno_parametro_id).toBe(EI.EN_FIRMA_ORDENADOR);
        expect(mockAlertService.showSuccessAlert).toHaveBeenCalled();
      });

      it('el proveedor confirma y registra EN_FIRMA_CONTRATISTA (C10); el aviso nombra al ordenador', async () => {
        component.roles = ['PROVEEDOR'];
        const contrato = enContrapartes();

        await component.tomarParaFirma(contrato);

        expect(confirmar.mock.calls[0][0]).toContain('el ordenador del gasto no podrá firmarlo');
        expect(mockContratoMidService.postEstadoContrato.mock.calls.map(([, c]: any[]) => c)).toEqual([
          expect.objectContaining({
            usuario_rol: 'PROVEEDOR',
            estado_interno_parametro_id: EI.EN_FIRMA_CONTRATISTA,
            estado_parametro_id: EG.SUSCRITO,
          }),
        ]);
        expect(contrato.estados.estado_interno_parametro_id).toBe(EI.EN_FIRMA_CONTRATISTA);
      });

      it('si cancela la confirmación, no registra nada', async () => {
        confirmar.mockResolvedValue({ isConfirmed: false });
        component.roles = ['ORDENADOR_DEL_GASTO'];
        const contrato = enContrapartes();
        await component.tomarParaFirma(contrato);
        expect(mockContratoMidService.postEstadoContrato).not.toHaveBeenCalled();
        expect(contrato.estados.estado_interno_parametro_id).toBe(EI.EN_REVISION_CONTRAPARTES);
      });

      it('si la otra parte lo tomó antes, muestra el motivo del MID y no cambia el estado', async () => {
        component.roles = ['PROVEEDOR'];
        mockContratoMidService.postEstadoContrato.mockReturnValue(
          throwError(() => ({ status: 409, details: { Message: 'El estado actual del contrato no permite este cambio' } }))
        );
        const contrato = enContrapartes();
        await component.tomarParaFirma(contrato);
        expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(
          'El estado actual del contrato no permite este cambio'
        );
        expect(contrato.estados.estado_interno_parametro_id).toBe(EI.EN_REVISION_CONTRAPARTES);
        expect(mockAlertService.showSuccessAlert).not.toHaveBeenCalled();
      });

      it('tras la primera firma, la otra parte ve «Tomar para Firma» (C15, C16); en IDEXUD no', () => {
        const firmado = (estado: number, unidad = RECTORIA): any => ({
          id: 97,
          unidad_ejecutora_id: unidad,
          estados: { estado_interno_parametro_id: estado },
        });
        component.rolActivo = 'PROVEEDOR';
        component.roles = ['PROVEEDOR'];
        expect(component.getAccionesPorRolYEstado(firmado(EI.FIRMADO_ORDENADOR))).toContain('Tomar para Firma');
        expect(component.getAccionesPorRolYEstado(firmado(EI.FIRMADO_ORDENADOR, IDEXUD))).not.toContain(
          'Tomar para Firma'
        );
        component.rolActivo = 'ORDENADOR';
        component.roles = ['ORDENADOR_DEL_GASTO'];
        expect(component.getAccionesPorRolYEstado(firmado(EI.FIRMADO_CONTRATISTA))).toContain('Tomar para Firma');
        expect(component.getAccionesPorRolYEstado(firmado(EI.FIRMADO_ORDENADOR))).not.toContain('Tomar para Firma');
      });

      it('C16: el ordenador toma el contrato que ya firmó el contratista; el aviso lo dice', async () => {
        component.roles = ['ORDENADOR_DEL_GASTO'];
        const contrato: any = {
          id: 98,
          unidad_ejecutora_id: RECTORIA,
          estados: { estado_interno_parametro_id: EI.FIRMADO_CONTRATISTA },
        };

        await component.tomarParaFirma(contrato);

        expect(confirmar.mock.calls[0][0]).toBe('El contratista ya firmó el contrato. ¿Desea tomarlo para su firma?');
        expect(mockContratoMidService.postEstadoContrato.mock.calls.map(([, c]: any[]) => c)).toEqual([
          expect.objectContaining({
            usuario_rol: 'ORDENADOR_DEL_GASTO',
            estado_interno_parametro_id: EI.EN_FIRMA_ORDENADOR,
            estado_parametro_id: EG.SUSCRITO,
          }),
        ]);
        expect(contrato.estados.estado_interno_parametro_id).toBe(EI.EN_FIRMA_ORDENADOR);
      });

      it('sin permiso (jefe o abogado(a)) no pide confirmación ni registra', async () => {
        component.roles = ['JEFE_CONTRATACION_RECTOR'];
        await component.tomarParaFirma(enContrapartes());
        component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
        await component.tomarParaFirma(enContrapartes());
        expect(confirmar).not.toHaveBeenCalled();
        expect(mockContratoMidService.postEstadoContrato).not.toHaveBeenCalled();
        expect(mockAlertService.showErrorAlert).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('Carga y consumo de parámetros con caché', () => {
    it('debe precargar los parámetros maestros usando getParametrosPorTipo en loadInitialData', async () => {
      await component['loadInitialData']();
      expect(mockParametrosService.getParametrosPorTipo).toHaveBeenCalledWith(component.tiposParametrosRequeridos);
      expect(component.unidadEjecutora.length).toBe(2);
      expect(component.vigencia.length).toBe(2);
      expect(component.vigencia[0].Nombre).toBe('2026');
      expect(component.tipoContratoId.length).toBe(1);
      expect(component.tipoPersona.length).toBe(1);
      expect(component.estado.length).toBe(2);
    });

    it('debe manejar error al fallar la carga de parámetros iniciales', async () => {
      mockParametrosService.getParametrosPorTipo.mockRejectedValueOnce(new Error('Fallo MID'));
      await component['loadInitialData']();
      expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(
        'Ocurrió un error al cargar los datos iniciales',
        'Error al cargar los datos iniciales'
      );
    });
  });

  describe('Acción Ver Detalle (Issue #390)', () => {
    const estados = Object.values(environment.ESTADOS_INTERNOS) as number[];
    const contratoEn = (estado: number, unidad = RECTORIA): any => ({
      id: 55,
      unidad_ejecutora_id: unidad,
      estados: { estado_interno_parametro_id: estado },
    });

    it('en la tabla de acciones aparece justo después de "Ver Contrato" y solo donde está', () => {
      Object.entries(accionesPorRolYEstado).forEach(([rol, porEstado]) => {
        Object.entries(porEstado).forEach(([estado, acciones]) => {
          const iContrato = acciones.indexOf('Ver Contrato');
          const iDetalle = acciones.indexOf('Ver Detalle');
          if (iContrato === -1) {
            expect({ rol, estado, iDetalle }).toEqual({ rol, estado, iDetalle: -1 });
          } else {
            expect({ rol, estado, iDetalle }).toEqual({ rol, estado, iDetalle: iContrato + 1 });
          }
        });
      });
    });

    it.each([
      ['ABOGADO', ['ABOGADO_CONTRATACION_RECTOR']],
      ['ABOGADO', ['ABOGADO_CONTRATACION_IDEXUD']],
      ['JEFE', ['JEFE_CONTRATACION_RECTOR']],
      ['JEFE', ['ORDENADOR_DEL_GASTO']],
    ])('rol %s %p: "Ver Detalle" acompaña a "Ver Contrato" en cada estado', (rolActivo, roles) => {
      component.rolActivo = rolActivo as any;
      component.roles = roles as string[];
      estados.forEach((estado) => {
        const acciones = component.getAccionesPorRolYEstado(contratoEn(estado));
        expect({ estado, detalle: acciones.includes('Ver Detalle') }).toEqual({
          estado,
          detalle: acciones.includes('Ver Contrato'),
        });
      });
    });

    it('el abogado ve "Ver Detalle" también en Borrador, junto a "Editar Contrato"', () => {
      component.rolActivo = 'ABOGADO' as any;
      component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
      conCreador(55, 1);
      const acciones = component.getAccionesPorRolYEstado(
        contratoEn(environment.ESTADOS_INTERNOS.BORRADOR)
      );
      expect(acciones).toEqual(
        expect.arrayContaining(['Editar Contrato', 'Ver Contrato', 'Ver Detalle'])
      );
    });

    it('usa el icono "article"', () => {
      expect(component.getIconoAccion('Ver Detalle')).toBe('article');
      expect(component.getIconoAccion('Ver Contrato')).toBe('visibility');
    });

    it.each([
      ['/gestion-contractual/contratos/consulta', '/gestion-contractual/contratos/detalle'],
      ['/contratos/consulta', '/contratos/detalle'],
    ])('desde %s navega a %s/:id', (urlActual, destino) => {
      (mockRouter as any).url = urlActual;
      component.realizarAccion({ id: 55 } as any, 'Ver Detalle');
      expect(mockRouter.navigate).toHaveBeenCalledWith([destino, 55]);
    });

    it('"Ver Contrato" y "Editar Contrato" conservan sus rutas', () => {
      (mockRouter as any).url = '/contratos/consulta';
      component.realizarAccion({ id: 55 } as any, 'Ver Contrato');
      expect(mockRouter.navigate).toHaveBeenLastCalledWith(['/contratos/documentos', 55]);
      component.realizarAccion({ id: 55 } as any, 'Editar Contrato');
      expect(mockRouter.navigate).toHaveBeenLastCalledWith(['/contratos/editar', 55]);
    });

    it('el Ordenador del Gasto ve "Revisar Contrato" en estados de revisión o firma', () => {
      component.rolActivo = 'ORDENADOR';
      component.roles = ['ORDENADOR_DEL_GASTO'];
      const accionesFirma = component.getAccionesPorRolYEstado(
        contratoEn(environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR)
      );
      expect(accionesFirma).toContain('Revisar Contrato');
    });

    it('el Proveedor o Contratista ve "Revisar Contrato" en EN_FIRMA_CONTRATISTA', () => {
      component.rolActivo = 'PROVEEDOR';
      component.roles = ['PROVEEDOR'];
      const acciones = component.getAccionesPorRolYEstado(
        contratoEn(environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA)
      );
      expect(acciones).toContain('Revisar Contrato');
    });

    it('las acciones que cambian el estado siguen la máquina de estados de la unidad del contrato', () => {
      component.rolActivo = 'ABOGADO';
      const borrador = environment.ESTADOS_INTERNOS.BORRADOR;
      conCreador(55, 1);

      component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
      expect(component.getAccionesPorRolYEstado(contratoEn(borrador))).toEqual(
        expect.arrayContaining(['Enviar Aprobación Jefe OC', 'Declinar', 'Editar Contrato'])
      );

      // Un abogado de IDEXUD no envía ni declina un contrato de Rectoría.
      component.roles = ['ABOGADO_CONTRATACION_IDEXUD'];
      const ajenas = component.getAccionesPorRolYEstado(contratoEn(borrador));
      expect(ajenas).not.toContain('Enviar Aprobación Jefe OC');
      expect(ajenas).not.toContain('Declinar');

      // Una unidad sin flujo definido no ofrece transiciones.
      component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
      const sinFlujo = component.getAccionesPorRolYEstado(contratoEn(borrador, 9999));
      expect(sinFlujo).not.toContain('Enviar Aprobación Jefe OC');
      expect(sinFlujo).not.toContain('Declinar');
    });

    describe('«Editar Contrato»: el abogado(a) que lo creó y el jefe de contratación de la unidad', () => {
      const BORRADOR = environment.ESTADOS_INTERNOS.BORRADOR;
      const RECHAZADO = environment.ESTADOS_INTERNOS.RECHAZADO;
      const editar = (contrato: any) => component.getAccionesPorRolYEstado(contrato).includes('Editar Contrato');

      it.each([
        ['el abogado(a) que lo creó', 'ABOGADO', ['ABOGADO_CONTRATACION_RECTOR'], 6635, 6635, true],
        ['otro abogado(a) de la misma unidad', 'ABOGADO', ['ABOGADO_CONTRATACION_RECTOR'], 6635, 6397, false],
        ['un abogado(a) de la otra unidad', 'ABOGADO', ['ABOGADO_CONTRATACION_IDEXUD'], 6635, 6635, false],
        ['el jefe de la unidad', 'JEFE', ['JEFE_CONTRATACION_RECTOR'], 6635, 93543, true],
        ['el jefe de la otra unidad', 'JEFE', ['JEFE_CONTRATACION_IDEXUD'], 6635, 93543, false],
        ['sin creador, el abogado(a)', 'ABOGADO', ['ABOGADO_CONTRATACION_RECTOR'], null, 6635, false],
        ['sin creador, el jefe de la unidad', 'JEFE', ['JEFE_CONTRATACION_RECTOR'], null, 93543, true],
      ])('%s', (_caso, rolActivo, roles, creador, persona, esperado) => {
        component.rolActivo = rolActivo as any;
        component.roles = roles;
        conCreador(55, creador, persona);
        expect(editar(contratoEn(BORRADOR))).toBe(esperado);
        expect(editar(contratoEn(RECHAZADO))).toBe(esperado);
        expect(component.getAccionesPorRolYEstado(contratoEn(BORRADOR))).toContain('Ver Detalle');
      });

      it('no cambia los estados en que se edita: nadie edita un contrato en revisión', () => {
        conCreador(55, 6635, 6635);
        component.rolActivo = 'ABOGADO';
        component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
        expect(editar(contratoEn(environment.ESTADOS_INTERNOS.EN_REVISION_JEFE))).toBe(false);
        component.rolActivo = 'JEFE';
        component.roles = ['JEFE_CONTRATACION_RECTOR'];
        expect(editar(contratoEn(environment.ESTADOS_INTERNOS.EN_REVISION_JEFE))).toBe(false);
      });

      it('mientras no se conoce el creador, el abogado(a) no ve «Editar»; al cargarlo, sí', async () => {
        component.rolActivo = 'ABOGADO';
        component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
        (component as any).personaSesion = 6635;
        mockPermisoEdicion.creador.mockResolvedValue(6635);
        expect(editar(contratoEn(BORRADOR))).toBe(false);

        (component as any).cargarCreadores([contratoEn(BORRADOR), contratoEn(environment.ESTADOS_INTERNOS.EN_REVISION_JEFE)]);
        await new Promise((r) => setTimeout(r));

        expect(mockPermisoEdicion.creador).toHaveBeenCalledTimes(1);
        expect(mockPermisoEdicion.creador).toHaveBeenCalledWith({ id: 55, usuario_id: undefined });
        expect(editar(contratoEn(BORRADOR))).toBe(true);
      });

      it('si el contrato del listado ya trae usuario_id, no consulta el servicio de creador', () => {
        component.rolActivo = 'ABOGADO';
        component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
        (component as any).personaSesion = 6635;

        (component as any).cargarCreadores([{ ...contratoEn(BORRADOR), usuario_id: 6635 }]);

        expect(mockPermisoEdicion.creador).not.toHaveBeenCalled();
        expect(editar(contratoEn(BORRADOR))).toBe(true);
      });
    });

    it('el abogado(a) no revisa tras las firmas de las partes; en Rectoría las partes cierran (C17)', () => {
      component.rolActivo = 'ABOGADO';
      component.roles = ['ABOGADO_CONTRATACION_IDEXUD'];
      // IDEXUD (matriz v5): el abogado(a) revisa en EN_REVISION_ABOGADO (consulta-contrato-idexud.spec.ts).
      expect(
        component.getAccionesPorRolYEstado(contratoEn(environment.ESTADOS_INTERNOS.FIRMADO_ORDENADOR, IDEXUD))
      ).not.toContain('Revisar Contrato');
      component.roles = ['ABOGADO_CONTRATACION_RECTOR'];
      const accionesRectoria = component.getAccionesPorRolYEstado(
        contratoEn(environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA)
      );
      expect(accionesRectoria).not.toContain('Revisar Contrato');
      expect(accionesRectoria).toContain('Ver Contrato');
    });

    it('el jefe sin rol en la unidad del contrato no ve "Revisar Contrato"', () => {
      component.rolActivo = 'JEFE';
      component.roles = ['JEFE_CONTRATACION_IDEXUD'];
      const acciones = component.getAccionesPorRolYEstado(
        contratoEn(environment.ESTADOS_INTERNOS.EN_REVISION_JEFE)
      );
      expect(acciones).not.toContain('Revisar Contrato');
      expect(acciones).toContain('Ver Contrato');
    });

    it('habilita esRolGestion solo para JEFE y ABOGADO, y lo deshabilita para ORDENADOR y PROVEEDOR', () => {
      for (const rol of ['ORDENADOR', 'PROVEEDOR'] as const) {
        component.rolActivo = rol;
        expect(component.esRolGestion).toBe(false);
      }

      for (const rol of ['JEFE', 'ABOGADO'] as const) {
        component.rolActivo = rol;
        expect(component.esRolGestion).toBe(true);
      }
    });

    it('bloquea abrirModalCrearContrato y abrirModalValidarContratista para ORDENADOR y PROVEEDOR', () => {
      mockMatDialog.open.mockClear();
      component.rolActivo = 'ORDENADOR';
      component.abrirModalCrearContrato();
      component.abrirModalValidarContratista();

      component.rolActivo = 'PROVEEDOR';
      component.abrirModalCrearContrato();
      component.abrirModalValidarContratista();

      expect(mockMatDialog.open).not.toHaveBeenCalled();
    });

    it('filtra automáticamente por el documento del usuario cuando rolActivo es PROVEEDOR', () => {
      component.rolActivo = 'PROVEEDOR';
      component.documentoUsuario = '10203040';
      component.form.patchValue({ contratista: '99999999' });

      const params = component['prepararParametros']();
      expect(params.contratista?.numero_documento).toBe('10203040');
    });

    it('sin rol válido (vacío, ADMIN_ARGO o rol ajeno) deja rolActivo en null, no asigna JEFE por defecto y bloquea botones, acciones y consulta', () => {
      for (const rolesInvalidos of [[], ['ADMIN_ARGO'], ['ABOGADO'], ['ROL_DESCONOCIDO']]) {
        component.roles = rolesInvalidos;
        component.determinarRolInicial();
        expect(component.rolActivo).toBeNull();
        expect(component.esRolGestion).toBe(false);
        expect(component.getAccionesPorRolYEstado({ id: 1 } as any)).toEqual([]);
      }

      mockContratoMidService.getContratos.mockClear();
      component.consultar();
      expect(mockContratoMidService.getContratos).not.toHaveBeenCalled();
      expect(component.dataSource.data).toEqual([]);
      expect(component.totalRegistros).toBe(0);

      fixture.detectChanges();
      const nativo = fixture.nativeElement as HTMLElement;
      expect(nativo.querySelector('.btn-action-crear')).toBeNull();
      expect(nativo.querySelector('app-panel-consulta')).toBeNull();
      expect(nativo.querySelector('.filtros-collapsible-card')).toBeNull();
      expect(nativo.textContent).toContain('no cuenta con un rol autorizado');
    });

    it('mantiene la prioridad exacta de roles (JEFE > ORDENADOR > ABOGADO > PROVEEDOR/CONTRATISTA)', () => {
      component.roles = ['ABOGADO_CONTRATACION_RECTOR', 'ORDENADOR_DEL_GASTO'];
      component.determinarRolInicial();
      expect(component.rolActivo).toBe('ORDENADOR');

      component.roles = ['ORDENADOR_DEL_GASTO', 'JEFE_CONTRATACION_IDEXUD'];
      component.determinarRolInicial();
      expect(component.rolActivo).toBe('JEFE');

      // H8 (#418): usuarios como utest01 con rol de abogado y proveedor deben entrar como ABOGADO
      component.roles = ['ABOGADO_CONTRATACION_RECTOR', 'PROVEEDOR'];
      component.determinarRolInicial();
      expect(component.rolActivo).toBe('ABOGADO');

      component.roles = ['ABOGADO_CONTRATACION_IDEXUD', 'CONTRATISTA'];
      component.determinarRolInicial();
      expect(component.rolActivo).toBe('ABOGADO');

      component.roles = ['PROVEEDOR'];
      component.determinarRolInicial();
      expect(component.rolActivo).toBe('PROVEEDOR');

      component.roles = ['CONTRATISTA'];
      component.determinarRolInicial();
      expect(component.rolActivo).toBe('PROVEEDOR');
    });

    it('no expone el selector de rol de pruebas en entornos donde MOSTRAR_SELECTOR_ROL es false y evita consultar sin documento en PROVEEDOR', () => {
      expect(environment.MOSTRAR_SELECTOR_ROL).toBe(false);
      expect(component.mostrarSelectorRol).toBe(false);
      expect((fixture.nativeElement as HTMLElement).querySelector('.test-role-wrap')).toBeNull();

      component.mostrarSelectorRol = true;
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('.test-role-wrap')).not.toBeNull();

      mockContratoMidService.getContratos.mockClear();
      component.rolActivo = 'PROVEEDOR';
      component.documentoUsuario = '';
      component.consultar();
      expect(mockContratoMidService.getContratos).not.toHaveBeenCalled();
    });
  });
});
