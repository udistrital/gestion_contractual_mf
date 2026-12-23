import { ComponentFixture, TestBed } from '@angular/core/testing';
import { esClaseContratistaUnico, esNombreContratistaUnico, PasoContratistasComponent } from './paso-contratistas.component';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { MaterialModule } from 'src/app/shared/modules/material.module';
import { CdkStepper } from '@angular/cdk/stepper';
import { MatStepper } from '@angular/material/stepper';
import { AlertService } from 'src/app/services/alert.service';
import { ProveedoresService } from 'src/app/services/proveedores.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { of } from 'rxjs';
import { ParametrosService } from 'src/app/services/parametros.service';
import { environment } from 'src/environments/environment';

// Ids ficticios: el de "Contratista Único" se toma por nombre, no por Id.
const UNICO = 9120;
const CONSORCIO = 9121;
const CLASES = [
  { Id: UNICO, Nombre: 'Contratista Único' },
  { Id: CONSORCIO, Nombre: 'Consorcio' },
  { Id: 9122, Nombre: 'Unión Temporal' },
];
const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('PasoContratistasComponent', () => {
  let component: PasoContratistasComponent;
  let fixture: ComponentFixture<PasoContratistasComponent>;

  const mockAlertService = {
    showAlert: jest.fn(),
    showError: jest.fn(),
    showSuccessAlert: jest.fn().mockResolvedValue(true),
    showErrorAlert: jest.fn().mockResolvedValue(true),
  };

  const mockProveedoresService = {
    get: jest.fn(),
  };

  const mockParametrosService = {
    getParametrosPorTipo: jest.fn(),
  };

  const mockContratoGeneralCrudService = {
    // El contratista vive en contrato_general.
    get: jest.fn().mockReturnValue(
      of({ Success: true, Status: '200', Data: { id: 105, proveedor_numero_documento: '', tipo_persona_id: 0 } })
    ),
    put: jest.fn().mockReturnValue(of({ Success: true, Status: '200', Data: { id: 105 } })),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockParametrosService.getParametrosPorTipo.mockResolvedValue({ [environment.CLASE_CONTRATISTA_ID]: CLASES });
    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule, FormsModule, MaterialModule, NoopAnimationsModule],
      declarations: [PasoContratistasComponent],
      providers: [
        FormBuilder,
        { provide: CdkStepper, useValue: {} },
        { provide: MatStepper, useValue: {} },
        { provide: AlertService, useValue: mockAlertService },
        { provide: ProveedoresService, useValue: mockProveedoresService },
        { provide: ContratoGeneralCrudService, useValue: mockContratoGeneralCrudService },
        { provide: ParametrosService, useValue: mockParametrosService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PasoContratistasComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await tick();
  });

  it('debe crearse exitosamente', () => {
    expect(component).toBeTruthy();
  });

  it('carga las clases del parámetro tipo 120 y preselecciona Contratista Único por nombre', () => {
    expect(mockParametrosService.getParametrosPorTipo).toHaveBeenCalledWith([environment.CLASE_CONTRATISTA_ID]);
    expect(component.tiposContratista).toEqual(CLASES);
    expect(component.claseContratistaUnicoId).toBe(UNICO);
    expect(component.form.get('claseContratista')?.value).toBe(UNICO);
    expect(component.mostrarConsulta).toBe(true);
    expect(component.form.get('documentoContratista')?.value).toBe('');
  });

  it('otra clase oculta la consulta del contratista', () => {
    component.form.get('documentoContratista')?.setValue('1000000001');
    component.form.get('claseContratista')?.setValue(CONSORCIO);
    expect(component.mostrarConsulta).toBe(false);
    expect(component.form.get('documentoContratista')?.value).toBeNull();
  });

  it('debe precargar datos del contratista y bloquear los controles si bloquearContratista es true', () => {
    const mockPrevalidado = {
      proveedor: {
        tipo_persona: 'NATURAL',
        numero_documento: '1000000001',
        nombre_completo_proveedor: 'CONTRATISTA DE PRUEBA',
        direccion: 'Calle 100 # 15-20',
        ciudad_contacto: 'Bogotá',
        correo: 'contratista@prueba.local',
        ciudad_expedicion_documento: 'Bogotá',
        tipo_persona_id: 1,
      },
      contratos: [],
      ultimoContrato: {
        numero_contrato: 'CTR-2024-001',
        vigencia: '2024',
      },
    };

    fixture.componentRef.setInput('bloquearContratista', true);
    fixture.componentRef.setInput('contratistaPrevalidado', mockPrevalidado);
    fixture.detectChanges();

    expect(component.datosContratista).toEqual(mockPrevalidado);
    expect(component.form.get('documentoContratista')?.value).toBe('1000000001');
    expect(component.form.get('documentoContratista')?.disabled).toBe(true);
    expect(component.form.get('claseContratista')?.disabled).toBe(true);
    expect(component.contratistaObject.nombre).toBe('CONTRATISTA DE PRUEBA');
  });

  it('debe permitir guardar y continuar cuando el contratista está prevalidado y bloqueado', async () => {
    const mockPrevalidado = {
      proveedor: {
        tipo_persona: 'NATURAL',
        numero_documento: '1000000001',
        nombre_completo_proveedor: 'CONTRATISTA DE PRUEBA',
        direccion: 'Calle 100 # 15-20',
        ciudad_contacto: 'Bogotá',
        correo: 'contratista@prueba.local',
        ciudad_expedicion_documento: 'Bogotá',
        tipo_persona_id: 1,
      },
      contratos: [],
    };

    fixture.componentRef.setInput('bloquearContratista', true);
    fixture.componentRef.setInput('contratistaPrevalidado', mockPrevalidado);
    fixture.componentRef.setInput('contratoGeneral', { id: 105, numero_contrato: '123' } as any);
    fixture.detectChanges();
    await tick();

    const nextStepSpy = jest.fn();
    component.nextStep.subscribe(nextStepSpy);

    expect(component.form.valid).toBe(true);
    expect(component.datosContratista).toBeTruthy();

    component.guardarYContinuar();

    expect(mockContratoGeneralCrudService.put).toHaveBeenCalledWith(105, {
      proveedor_numero_documento: '1000000001',
      tipo_persona_id: 1,
      clase_proveedor_id: UNICO,
    });
    expect(mockAlertService.showSuccessAlert).toHaveBeenCalled();
  });

  it('sin el tipo de persona no guarda ni avanza', async () => {
    const prevalidado = {
      proveedor: { tipo_persona: 'JURIDICA', numero_documento: '900000001', nombre_completo_proveedor: 'EMPRESA DE PRUEBA' },
      contratos: [],
    };
    fixture.componentRef.setInput('bloquearContratista', true);
    fixture.componentRef.setInput('contratistaPrevalidado', prevalidado);
    fixture.componentRef.setInput('contratoGeneral', { id: 105, numero_contrato: '123' } as any);
    fixture.detectChanges();
    await tick();
    const nextStepSpy = jest.fn();
    component.nextStep.subscribe(nextStepSpy);

    component.guardarYContinuar();

    expect(mockContratoGeneralCrudService.put).not.toHaveBeenCalled();
    expect(nextStepSpy).not.toHaveBeenCalled();
    expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(
      expect.stringContaining('tipo de persona')
    );
  });

  describe('lo escrito sin guardar al crear el contrato (#450, D15)', () => {
    it('la clase elegida antes de guardar el paso 1 no se pisa con la guardada', async () => {
      component.form.get('claseContratista')?.setValue(CONSORCIO);
      component.form.get('claseContratista')?.markAsDirty();
      mockContratoGeneralCrudService.get.mockClear();
      fixture.componentRef.setInput('contratoGeneral', { id: 108 } as any);
      fixture.detectChanges();
      await tick();
      expect(component.form.get('claseContratista')?.value).toBe(CONSORCIO);
      expect(mockContratoGeneralCrudService.get).not.toHaveBeenCalled();
    });

    it('otro contrato se carga aunque haya cambios sin guardar', async () => {
      fixture.componentRef.setInput('contratoGeneral', { id: 106 } as any);
      fixture.detectChanges();
      await tick();
      component.form.get('claseContratista')?.setValue(CONSORCIO);
      component.form.get('claseContratista')?.markAsDirty();
      fixture.componentRef.setInput('contratoGeneral', { id: 109 } as any);
      fixture.detectChanges();
      await tick();
      expect(component.form.get('claseContratista')?.value).toBe(UNICO);
    });
  });

  describe('clase de contratista guardada', () => {
    it('al editar carga la clase guardada en clase_proveedor_id', async () => {
      mockContratoGeneralCrudService.get.mockReturnValueOnce(
        of({ Success: true, Status: '200', Data: { id: 106, proveedor_numero_documento: '', clase_proveedor_id: CONSORCIO } })
      );
      fixture.componentRef.setInput('contratoGeneral', { id: 106 } as any);
      fixture.detectChanges();
      await tick();
      expect(component.form.get('claseContratista')?.value).toBe(CONSORCIO);
    });

    it('un contrato sin clase guardada queda como Contratista Único', async () => {
      mockContratoGeneralCrudService.get.mockReturnValueOnce(
        of({ Success: true, Status: '200', Data: { id: 107, proveedor_numero_documento: '', clase_proveedor_id: null } })
      );
      fixture.componentRef.setInput('contratoGeneral', { id: 107 } as any);
      fixture.detectChanges();
      await tick();
      expect(component.form.get('claseContratista')?.value).toBe(UNICO);
    });
  });

  describe('nombre de Contratista Único en Parámetros (#418, H6)', () => {
    async function crearCon(clases: { Id: number; Nombre: string }[]) {
      mockParametrosService.getParametrosPorTipo.mockReturnValueOnce(
        Promise.resolve({ [environment.CLASE_CONTRATISTA_ID]: clases })
      );
      fixture = TestBed.createComponent(PasoContratistasComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      await tick();
      fixture.detectChanges();
    }

    it('reconoce "Único Contratista" de pruebas por su código UC y lo preselecciona sin error', async () => {
      await crearCon([
        { Id: 6615, Nombre: 'Único Contratista', CodigoAbreviacion: 'UC' } as any,
        { Id: 6616, Nombre: 'Sociedad Temporal', CodigoAbreviacion: 'ST' } as any,
      ]);
      expect(component.claseContratistaUnicoId).toBe(6615);
      expect(component.form.get('claseContratista')?.value).toBe(6615);
      expect(component.errorClases).toBeFalsy();
    });

    it.each([
      [{ Nombre: 'Otro nombre', CodigoAbreviacion: 'UC' }, true],
      [{ Nombre: 'Único Contratista', CodigoAbreviacion: 'uc ' }, true],
      [{ Nombre: 'Único Contratista', CodigoAbreviacion: 'ST' }, false],
      [{ Nombre: 'Único Contratista' }, true],
      [{ Nombre: 'Sociedad Temporal', CodigoAbreviacion: '' }, false],
    ])('esClaseContratistaUnico(%j) = %p', (clase, esperado) => {
      expect(esClaseContratistaUnico(clase)).toBe(esperado);
    });

    it.each([
      ['Contratista Único', true],
      ['Único Contratista', true],
      ['CONTRATISTA UNICO', true],
      ['  unico   contratista ', true],
      ['único-contratista', true],
      ['Sociedad Temporal', false],
      ['Contratista', false],
      ['Contratista Único Temporal', false],
      [undefined, false],
    ])('esNombreContratistaUnico(%p) = %p', (nombre, esperado) => {
      expect(esNombreContratistaUnico(nombre as string | undefined)).toBe(esperado);
    });
  });

  describe('sin clases en Parámetros', () => {
    async function crearCon(respuesta: Promise<unknown>) {
      mockParametrosService.getParametrosPorTipo.mockReturnValueOnce(respuesta);
      fixture = TestBed.createComponent(PasoContratistasComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      await tick();
      fixture.detectChanges();
    }

    it('muestra un mensaje claro si Parámetros no devuelve opciones', async () => {
      await crearCon(Promise.resolve({ [environment.CLASE_CONTRATISTA_ID]: [] }));
      expect(component.errorClases).toContain('No se pudieron cargar las clases de contratista');
      expect(fixture.nativeElement.textContent).toContain('No se pudieron cargar las clases de contratista');
      expect(component.form.get('claseContratista')?.value).toBeNull();
    });

    it('muestra el mismo mensaje si la consulta a Parámetros falla', async () => {
      await crearCon(Promise.reject(new Error('caído')));
      expect(component.errorClases).toContain('No se pudieron cargar las clases de contratista');
    });

    it('con el contratista bloqueado y sin clase no guarda', async () => {
      await crearCon(Promise.resolve({ [environment.CLASE_CONTRATISTA_ID]: [] }));
      fixture.componentRef.setInput('bloquearContratista', true);
      fixture.componentRef.setInput('contratistaPrevalidado', {
        proveedor: { tipo_persona: 'NATURAL', numero_documento: '1000000001', nombre_completo_proveedor: 'CONTRATISTA DE PRUEBA', tipo_persona_id: 1 },
        contratos: [],
      });
      fixture.componentRef.setInput('contratoGeneral', { id: 105 } as any);
      fixture.detectChanges();
      await tick();
      // El contratista prevalidado no se borra aunque no haya clase.
      expect(component.datosContratista).toBeTruthy();
      component.guardarYContinuar();
      expect(mockContratoGeneralCrudService.put).not.toHaveBeenCalled();
      expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(expect.stringContaining('No se pudieron cargar las clases'));
    });

    it('si el prevalidado llega antes que las clases, lo conserva y luego fija Contratista Único', async () => {
      let responder: (valor: unknown) => void = () => {};
      mockParametrosService.getParametrosPorTipo.mockReturnValueOnce(new Promise((r) => (responder = r)));
      fixture = TestBed.createComponent(PasoContratistasComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('bloquearContratista', true);
      fixture.componentRef.setInput('contratistaPrevalidado', {
        proveedor: { tipo_persona: 'NATURAL', numero_documento: '1000000001', nombre_completo_proveedor: 'CONTRATISTA DE PRUEBA', tipo_persona_id: 1 },
        contratos: [],
      });
      fixture.detectChanges();
      expect(component.datosContratista).toBeTruthy();
      responder({ [environment.CLASE_CONTRATISTA_ID]: CLASES });
      await tick();
      expect(component.datosContratista).toBeTruthy();
      expect(component.form.getRawValue().claseContratista).toBe(UNICO);
      expect(component.form.getRawValue().documentoContratista).toBe('1000000001');
    });

    it('sin "Contratista Único" entre las opciones también avisa', async () => {
      await crearCon(Promise.resolve({ [environment.CLASE_CONTRATISTA_ID]: [{ Id: CONSORCIO, Nombre: 'Consorcio' }] }));
      expect(component.errorClases).not.toBe('');
    });
  });

  describe('emisión de stepCompleted y visibilidad en modo edición', () => {
    it('al cargar un contrato existente con contratista guardado en modo edición emite stepCompleted(true) y activa mostrarConsulta', async () => {
      mockContratoGeneralCrudService.get.mockReturnValueOnce(
        of({
          Success: true,
          Status: '200',
          Data: { id: 210, proveedor_numero_documento: '1032365185', clase_proveedor_id: UNICO },
        })
      );
      mockProveedoresService.get.mockReturnValueOnce(
        of({
          Status: '200',
          Data: {
            proveedor: {
              tipo_persona: 'NATURAL',
              numero_documento: '1032365185',
              nombre_completo_proveedor: 'JUAN PABLO MORENO',
              tipo_persona_id: 6711,
            },
            contratos: [],
          },
        })
      );

      const completados: boolean[] = [];
      component.stepCompleted.subscribe((val) => completados.push(val));

      fixture.componentRef.setInput('viewMode', false);
      fixture.componentRef.setInput('contratoGeneral', { id: 210 } as any);
      fixture.detectChanges();
      await tick();

      expect(component.mostrarConsulta).toBe(true);
      expect(component.datosContratista).toBeTruthy();
      expect(completados).toContain(true);
    });

    it('al guardar el contratista con guardarYContinuar() emite stepCompleted(true)', async () => {
      const mockPrevalidado = {
        proveedor: {
          tipo_persona: 'NATURAL',
          numero_documento: '1000000001',
          nombre_completo_proveedor: 'CONTRATISTA DE PRUEBA',
          tipo_persona_id: 1,
        },
        contratos: [],
      };

      const completados: boolean[] = [];
      component.stepCompleted.subscribe((val) => completados.push(val));

      fixture.componentRef.setInput('bloquearContratista', true);
      fixture.componentRef.setInput('contratistaPrevalidado', mockPrevalidado);
      fixture.componentRef.setInput('contratoGeneral', { id: 105 } as any);
      fixture.detectChanges();
      await tick();

      component.guardarYContinuar();
      await tick();

      expect(completados).toContain(true);
    });
  });
});
