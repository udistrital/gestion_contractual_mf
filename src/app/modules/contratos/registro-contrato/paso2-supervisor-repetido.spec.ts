import { Component, Input, NO_ERRORS_SCHEMA, TemplateRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { environment } from 'src/environments/environment';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { OrdenadoresSupervisoresContratacionMidService } from 'src/app/services/ordenadores-supervisores-contratacion-mid.service';
import { ParametrosService } from 'src/app/services/parametros.service';
import { ProveedoresService } from 'src/app/services/proveedores.service';
import { ValidacionResponsablesService } from 'src/app/services/validacion-responsables.service';
import { PasoContratistasComponent } from './paso-contratistas/paso-contratistas.component';
import { MENSAJE_SUPERVISOR_REPETIDO, PasoSupervisoresComponent } from './paso-supervisores/paso-supervisores.component';
import { RegistroContratoComponent } from './registro-contrato.component';

@Component({
  selector: 'plantilla-tarjeta-contenedora',
  template: '<ng-container *ngTemplateOutlet="contenido"></ng-container>',
  standalone: false,
})
class PlantillaTarjetaContenedoraStubComponent {
  @Input() title = '';
  @Input() contenido!: TemplateRef<unknown>;
}

const tick = () => new Promise((resolve) => setTimeout(resolve));

const contrato = {
  id: 42,
  unidad_ejecutora_id: environment.UNIDADES_EJECUTORAS.RECTORIA,
  dependencia_solicitante_id: 21,
  tipo_control_id: 6611,
  proveedor_numero_documento: '1000000009',
  tipo_persona_id: 1,
  clase_proveedor_id: 9120,
};

const supervisorGuardado = (id: number, documento: number, dependencia: number) => ({
  id,
  documento,
  dependencia_id: dependencia,
  digito_verificacion: 1,
  sede_legado: '',
  dependencia_legado: '',
  cargo_legado: '',
});

const respSupervisor = (documento: string, nombre: string) => ({
  Success: true,
  Data: [{ documento, nombre, cargo: 'Jefe de Oficina', digito_verificacion: '1', cargo_id: 10 }],
});

describe('Paso 2 del registro: «Siguiente» con supervisores repetidos', () => {
  let fixture: ComponentFixture<RegistroContratoComponent>;
  let component: RegistroContratoComponent;
  let alertas: { showAlert: jest.Mock; showSuccessAlert: jest.Mock; showErrorAlert: jest.Mock };
  let crud: Record<string, jest.Mock>;

  async function montar(supervisores: unknown[], porDependencia: Record<string, unknown>) {
    jest.spyOn(RegistroContratoComponent.prototype, 'ngAfterViewInit').mockImplementation(() => undefined);
    alertas = {
      showAlert: jest.fn(),
      showSuccessAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
      showErrorAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
    };
    crud = {
      get: jest.fn().mockReturnValue(of({ Success: true, Status: '200', Data: contrato })),
      put: jest.fn().mockReturnValue(of({ Success: true, Status: '200', Data: { id: 42 } })),
      getSupervisores: jest.fn().mockReturnValue(of({ Success: true, Status: '200', Data: supervisores })),
      postSupervisor: jest.fn().mockImplementation((data) => of({ Data: { ...data, id: 99 } })),
      putSupervisor: jest.fn().mockImplementation((id, data) => of({ Data: { ...data, id } })),
    };

    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [
        RegistroContratoComponent,
        PasoSupervisoresComponent,
        PasoContratistasComponent,
        PlantillaTarjetaContenedoraStubComponent,
      ],
      providers: [
        { provide: Router, useValue: { navigate: jest.fn() } },
        { provide: AlertService, useValue: alertas },
        {
          provide: ValidacionResponsablesService,
          useValue: {
            validarContrato: jest.fn().mockReturnValue(
              of({
                contratoId: 42,
                numeroContrato: 'RC-42',
                ordenador: { registrado: null, vigente: null, cambioDetectado: false, vencido: false },
                supervisores: [],
                hayCambioOrdenador: false,
                hayCambioSupervisor: false,
                hayCambios: false,
                hayVencidos: false,
                yaFirmadoPorOrdenador: false,
                errorConsulta: false,
              })
            ),
          },
        },
        { provide: ContratoGeneralCrudService, useValue: crud },
        {
          provide: ContratoGeneralMidService,
          useValue: {
            getDependencias: jest.fn().mockReturnValue(
              of([
                { id: 21, nombre: 'Oficina A' },
                { id: 22, nombre: 'Oficina B' },
              ])
            ),
            getDependencia: jest.fn().mockReturnValue(of({ id: 21, nombre: 'Oficina A' })),
          },
        },
        {
          provide: OrdenadoresSupervisoresContratacionMidService,
          useValue: {
            getSupervisoresDependencia: jest
              .fn()
              .mockImplementation((dep: string) => of(porDependencia[String(dep)] ?? { Success: true, Data: [] })),
          },
        },
        {
          provide: ParametrosService,
          useValue: {
            getParametrosPorTipo: jest.fn().mockResolvedValue({
              [environment.TIPO_CONTROL_ID]: [{ Id: 6611, Nombre: 'Técnico' }],
              [environment.CLASE_CONTRATISTA_ID]: [{ Id: 9120, Nombre: 'Contratista Único' }],
            }),
          },
        },
        {
          provide: ProveedoresService,
          useValue: {
            get: jest.fn().mockReturnValue(
              of({
                Status: 200,
                Data: {
                  proveedor: {
                    tipo_persona: 'NATURAL',
                    numero_documento: '1000000009',
                    nombre_completo_proveedor: 'Contratista de prueba',
                    tipo_persona_id: 1,
                  },
                  contratos: [],
                },
              })
            ),
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });

    fixture = TestBed.createComponent(RegistroContratoComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('editMode', true);
    fixture.componentRef.setInput('contratoGeneralId', 42);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await tick();
    fixture.detectChanges();
  }

  function botonSiguiente(): HTMLButtonElement {
    const contratistas = (fixture.nativeElement as HTMLElement).querySelector('app-paso-contratistas')!;
    const boton = Array.from(contratistas.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Siguiente: Estructura y Necesidad')
    );
    expect(boton).toBeTruthy();
    expect(boton!.disabled).toBe(false);
    return boton!;
  }

  afterEach(() => jest.restoreAllMocks());

  it('con la misma persona como supervisor 1 y 2 no guarda el contratista, no avanza y muestra el aviso', async () => {
    await montar([supervisorGuardado(1, 1000000001, 21), supervisorGuardado(2, 1000000001, 22)], {
      '21': respSupervisor('1000000001', 'Ana Uno'),
      '22': respSupervisor('1000000001', 'Ana Uno'),
    });
    const avanzar = jest.spyOn(component, 'goToNextStep');

    botonSiguiente().click();
    await fixture.whenStable();
    await tick();

    expect(crud['put']).not.toHaveBeenCalled();
    expect(avanzar).not.toHaveBeenCalled();
    expect(alertas.showErrorAlert).toHaveBeenCalledWith(MENSAJE_SUPERVISOR_REPETIDO, 'Supervisor repetido');
  });

  it('con supervisores distintos guarda el contratista y avanza', async () => {
    await montar([supervisorGuardado(1, 1000000001, 21), supervisorGuardado(2, 1000000002, 22)], {
      '21': respSupervisor('1000000001', 'Ana Uno'),
      '22': respSupervisor('1000000002', 'Luis Dos'),
    });
    const avanzar = jest.spyOn(component, 'goToNextStep').mockImplementation(() => undefined);

    botonSiguiente().click();
    await fixture.whenStable();
    await tick();

    expect(crud['put']).toHaveBeenCalledWith(42, expect.objectContaining({ proveedor_numero_documento: '1000000009' }));
    expect(avanzar).toHaveBeenCalledTimes(1);
    expect(alertas.showErrorAlert).not.toHaveBeenCalled();
  });
});
