import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { CdkStepper } from '@angular/cdk/stepper';
import { MatStepper } from '@angular/material/stepper';
import { Subject, of, throwError } from 'rxjs';
import { MaterialModule } from 'src/app/shared/modules/material.module';
import { PasoSupervisoresComponent } from './paso-supervisores.component';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { ParametrosService } from 'src/app/services/parametros.service';
import { OrdenadoresSupervisoresContratacionMidService } from 'src/app/services/ordenadores-supervisores-contratacion-mid.service';

// Datos ficticios: dependencia → supervisor que responde el MID de ordenadores.
const SUPERVISOR_POR_DEPENDENCIA: Record<string, { documento: string; digito_verificacion: string }> = {
  '20': { documento: '1000000001', digito_verificacion: '3' },
  '21': { documento: '1000000002', digito_verificacion: '7' },
};
const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('PasoSupervisoresComponent — guardar supervisores (#447)', () => {
  let component: PasoSupervisoresComponent;
  let fixture: ComponentFixture<PasoSupervisoresComponent>;

  const alertas = {
    showAlert: jest.fn(),
    showSuccessAlert: jest.fn().mockResolvedValue(true),
    showErrorAlert: jest.fn().mockResolvedValue(true),
  };
  const crud = {
    getSupervisores: jest.fn(),
    postSupervisor: jest.fn(),
    putSupervisor: jest.fn(),
    put: jest.fn(),
  };
  const ordenadores = {
    getSupervisoresDependencia: jest.fn((dependencia: string) =>
      of({
        Success: true,
        Data: [{ nombre: 'SUPERVISOR DE PRUEBA', cargo: 'Decano', cargo_id: '45', ...SUPERVISOR_POR_DEPENDENCIA[dependencia] }],
      })
    ),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    crud.getSupervisores.mockReturnValue(of({ Data: [] }));
    crud.put.mockReturnValue(of({ Data: { id: 42 } }));
    crud.putSupervisor.mockImplementation((id: number) => of({ Data: { id } }));

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule, FormsModule, MaterialModule, NoopAnimationsModule],
      declarations: [PasoSupervisoresComponent],
      providers: [
        FormBuilder,
        { provide: CdkStepper, useValue: {} },
        { provide: MatStepper, useValue: {} },
        { provide: AlertService, useValue: alertas },
        { provide: ContratoGeneralCrudService, useValue: crud },
        { provide: ContratoGeneralMidService, useValue: { getDependencias: () => of([]) } },
        { provide: ParametrosService, useValue: { getParametrosPorTipo: () => Promise.resolve({}) } },
        { provide: OrdenadoresSupervisoresContratacionMidService, useValue: ordenadores },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PasoSupervisoresComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('contratoGeneral', { id: 42 });
    fixture.detectChanges();
    await tick();
  });

  /** Dos supervisores nuevos: el 1 en la dependencia 20 y el 2 en la 21. */
  function dosSupervisores() {
    component.agregarSupervisor();
    const filas = component.getSupervisoresFormArray();
    filas.at(0).patchValue({ dependencia: 20, tipoControl: 6611 });
    filas.at(1).patchValue({ dependencia: 21, tipoControl: 6611 });
  }

  it('crea el supervisor 1 y, solo cuando responde, el supervisor 2', async () => {
    const respuesta1 = new Subject<any>();
    crud.postSupervisor
      .mockReturnValueOnce(respuesta1)
      .mockReturnValueOnce(of({ Data: { id: 902 } }));
    dosSupervisores();

    const guardado = component.guardarSupervisores();
    await tick();
    // Mientras el 1 no responde, el 2 no se envía.
    expect(crud.postSupervisor).toHaveBeenCalledTimes(1);
    expect(crud.postSupervisor.mock.calls[0][0]).toMatchObject({ documento: 1000000001, dependencia_id: 20 });

    respuesta1.next({ Data: { id: 901 } });
    respuesta1.complete();
    await guardado;

    expect(crud.postSupervisor).toHaveBeenCalledTimes(2);
    expect(crud.postSupervisor.mock.calls[1][0]).toMatchObject({ documento: 1000000002, dependencia_id: 21 });
    expect(component.supervisoresIds).toEqual([901, 902]);
    expect(crud.put).toHaveBeenCalledWith(42, { tipo_control_id: 6611 });
    expect(alertas.showSuccessAlert).toHaveBeenCalled();
  });

  it('si falla el supervisor 1, no envía el 2', async () => {
    crud.postSupervisor.mockReturnValueOnce(throwError(() => new Error('CRUD caído')));
    dosSupervisores();

    await component.guardarSupervisores();

    expect(crud.postSupervisor).toHaveBeenCalledTimes(1);
    expect(component.supervisoresIds).toEqual([]);
    expect(alertas.showErrorAlert).toHaveBeenCalledWith('Ocurrió un error al guardar el supervisor 1.');
    expect(crud.put).not.toHaveBeenCalled();
  });

  it('si falla el supervisor 2, informa el error y el reintento actualiza el 1 sin duplicarlo', async () => {
    crud.postSupervisor
      .mockReturnValueOnce(of({ Data: { id: 901 } }))
      .mockReturnValueOnce(throwError(() => new Error('CRUD caído')))
      .mockReturnValueOnce(of({ Data: { id: 902 } }));
    dosSupervisores();

    await component.guardarSupervisores();

    expect(alertas.showErrorAlert).toHaveBeenCalledWith(
      expect.stringContaining('Ocurrió un error al guardar el supervisor 2.')
    );
    expect(alertas.showErrorAlert.mock.calls[0][0]).toContain('no se duplican');
    expect(component.supervisoresIds).toEqual([901]);
    expect(alertas.showSuccessAlert).not.toHaveBeenCalled();

    await component.guardarSupervisores();

    expect(crud.putSupervisor).toHaveBeenCalledTimes(1);
    expect(crud.putSupervisor).toHaveBeenCalledWith(901, expect.objectContaining({ documento: 1000000001 }));
    // Tres POST en total: el 1, el 2 que falló y el 2 del reintento; el 1 no se vuelve a crear.
    expect(crud.postSupervisor).toHaveBeenCalledTimes(3);
    expect(crud.postSupervisor.mock.calls[2][0]).toMatchObject({ documento: 1000000002 });
    expect(component.supervisoresIds).toEqual([901, 902]);
    expect(alertas.showSuccessAlert).toHaveBeenCalled();
  });

  it('sin id en la respuesta del CRUD lo trata como error y no sigue con el 2', async () => {
    crud.postSupervisor.mockReturnValueOnce(of({ Data: {} }));
    dosSupervisores();

    await component.guardarSupervisores();

    expect(crud.postSupervisor).toHaveBeenCalledTimes(1);
    expect(alertas.showErrorAlert).toHaveBeenCalledWith('Ocurrió un error al guardar el supervisor 1.');
  });

  it('con supervisores ya guardados los actualiza en orden, sin crear nuevos', async () => {
    crud.postSupervisor.mockReturnValue(of({ Data: { id: 999 } }));
    dosSupervisores();
    component.supervisoresIds = [901, 902];

    await component.guardarSupervisores();

    expect(crud.postSupervisor).not.toHaveBeenCalled();
    expect(crud.putSupervisor.mock.calls.map((c) => c[0])).toEqual([901, 902]);
    expect(component.supervisoresIds).toEqual([901, 902]);
  });

  it('si falla el tipo de control, lo informa sin culpar a los supervisores', async () => {
    crud.postSupervisor.mockReturnValueOnce(of({ Data: { id: 901 } }));
    crud.put.mockReturnValueOnce(throwError(() => new Error('CRUD caído')));
    component.getSupervisoresFormArray().at(0).patchValue({ dependencia: 20, tipoControl: 6611 });

    await component.guardarSupervisores();

    expect(component.supervisoresIds).toEqual([901]);
    expect(alertas.showErrorAlert).toHaveBeenCalledWith('Ocurrió un error al guardar el tipo y alcance del control');
  });
});
