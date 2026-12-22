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
  '22': { documento: '1000000003', digito_verificacion: '5' },
};
/** Supervisores A (901) y B (902) guardados en el contrato 42. */
const GUARDADOS = [
  { id: 901, documento: 1000000001, supervisor_id: 1000000001, dependencia_id: 20, digito_verificacion: 3 },
  { id: 902, documento: 1000000002, supervisor_id: 1000000002, dependencia_id: 21, digito_verificacion: 7 },
];
const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('PasoSupervisoresComponent — guardar y eliminar supervisores (#447)', () => {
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
    deleteSupervisor: jest.fn(),
    put: jest.fn(),
  };
  const ordenadores = {
    getSupervisoresDependencia: jest.fn((dependencia: string) =>
      SUPERVISOR_POR_DEPENDENCIA[dependencia]
        ? of({
            Success: true,
            Data: [{ nombre: 'SUPERVISOR DE PRUEBA', cargo: 'Decano', cargo_id: '45', ...SUPERVISOR_POR_DEPENDENCIA[dependencia] }],
          })
        : of({ Success: true, Data: [] })
    ),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    crud.getSupervisores.mockReturnValue(of({ Data: [] }));
    crud.put.mockReturnValue(of({ Data: { id: 42 } }));
    crud.putSupervisor.mockImplementation((id: number) => of({ Data: { id } }));
    crud.deleteSupervisor.mockImplementation((id: number) => of({ Data: { id } }));

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule, FormsModule, MaterialModule, NoopAnimationsModule],
      declarations: [PasoSupervisoresComponent],
      providers: [
        FormBuilder,
        { provide: CdkStepper, useValue: {} },
        { provide: MatStepper, useValue: {} },
        { provide: AlertService, useValue: alertas },
        { provide: ContratoGeneralCrudService, useValue: crud },
        { provide: ContratoGeneralMidService, useValue: { getDependencias: () => of([]), getDependencia: () => of(null) } },
        { provide: ParametrosService, useValue: { getParametrosPorTipo: () => Promise.resolve({}) } },
        { provide: OrdenadoresSupervisoresContratacionMidService, useValue: ordenadores },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  /** Monta el paso con los supervisores activos que responde el CRUD. */
  async function montar(guardados: any[] = []) {
    crud.getSupervisores.mockReturnValue(of({ Data: guardados }));
    fixture = TestBed.createComponent(PasoSupervisoresComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('contratoGeneral', { id: 42, tipo_control_id: 6611 });
    fixture.detectChanges();
    await tick();
  }

  const orden = (mock: jest.Mock, llamada = 0) => mock.mock.invocationCallOrder[llamada];

  /** Dos supervisores nuevos: el 1 en la dependencia 20 y el 2 en la 21. */
  function dosSupervisores() {
    component.agregarSupervisor();
    const filas = component.getSupervisoresFormArray();
    filas.at(0).patchValue({ dependencia: 20, tipoControl: 6611 });
    filas.at(1).patchValue({ dependencia: 21, tipoControl: 6611 });
  }

  it('crea el supervisor 1 y, solo cuando responde, el supervisor 2', async () => {
    await montar();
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
    await montar();
    crud.postSupervisor.mockReturnValueOnce(throwError(() => new Error('CRUD caído')));
    dosSupervisores();

    await component.guardarSupervisores();

    expect(crud.postSupervisor).toHaveBeenCalledTimes(1);
    expect(component.supervisoresIds).toEqual([]);
    expect(alertas.showErrorAlert).toHaveBeenCalledWith('Ocurrió un error al guardar el supervisor 1.');
    expect(crud.put).not.toHaveBeenCalled();
  });

  it('si falla el supervisor 2, informa el error y el reintento actualiza el 1 sin duplicarlo', async () => {
    await montar();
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
    await montar();
    crud.postSupervisor.mockReturnValueOnce(of({ Data: {} }));
    dosSupervisores();

    await component.guardarSupervisores();

    expect(crud.postSupervisor).toHaveBeenCalledTimes(1);
    expect(alertas.showErrorAlert).toHaveBeenCalledWith('Ocurrió un error al guardar el supervisor 1.');
  });

  it('con supervisores ya guardados los actualiza en orden, cada uno con sus datos, sin crear nuevos', async () => {
    await montar(GUARDADOS);

    await component.guardarSupervisores();

    expect(crud.postSupervisor).not.toHaveBeenCalled();
    expect(crud.putSupervisor.mock.calls).toEqual([
      [901, expect.objectContaining({ documento: 1000000001, dependencia_id: 20, digito_verificacion: 3 })],
      [902, expect.objectContaining({ documento: 1000000002, dependencia_id: 21, digito_verificacion: 7 })],
    ]);
    expect(crud.deleteSupervisor).not.toHaveBeenCalled();
    expect(component.supervisoresIds).toEqual([901, 902]);
  });

  it('al cargar solo consulta los supervisores activos del contrato, por id', async () => {
    await montar(GUARDADOS);
    expect(crud.getSupervisores).toHaveBeenCalledWith(
      expect.objectContaining({ query: 'contrato_general_id.id:42,activo:true', sortby: 'id', order: 'asc' })
    );
    expect(component.getSupervisoresFormArray().length).toBe(2);
  });

  describe('eliminar', () => {
    it('eliminar el 1: actualiza B con sus propios datos y después desactiva A; B queda como principal', async () => {
      await montar(GUARDADOS);

      component.eliminarSupervisor(0);
      // La fila que queda es la de B, con su id y su documento.
      expect(component.getSupervisoresFormArray().at(0).get('id')?.value).toBe(902);
      expect(component.getSupervisoresFormArray().at(0).get('documento')?.value).toBe('1000000002');
      expect(crud.deleteSupervisor).not.toHaveBeenCalled(); // se desactiva al guardar

      await component.guardarSupervisores();

      expect(crud.putSupervisor.mock.calls).toEqual([
        [902, expect.objectContaining({ supervisor_id: 1000000002, documento: 1000000002, dependencia_id: 21, digito_verificacion: 7 })],
      ]);
      expect(crud.deleteSupervisor.mock.calls).toEqual([[901]]);
      // Primero se guarda el que queda y después se desactiva el eliminado.
      expect(orden(crud.putSupervisor)).toBeLessThan(orden(crud.deleteSupervisor));
      expect(crud.postSupervisor).not.toHaveBeenCalled();
      expect(component.supervisoresIds).toEqual([902]);
      expect(component.supervisoresPorDesactivar).toEqual([]);
      expect(alertas.showSuccessAlert).toHaveBeenCalled();
    });

    it('eliminar el 2: actualiza A y desactiva B', async () => {
      await montar(GUARDADOS);

      component.eliminarSupervisor(1);
      await component.guardarSupervisores();

      expect(crud.putSupervisor.mock.calls).toEqual([
        [901, expect.objectContaining({ documento: 1000000001, dependencia_id: 20, digito_verificacion: 3 })],
      ]);
      expect(crud.deleteSupervisor.mock.calls).toEqual([[902]]);
      expect(component.supervisoresIds).toEqual([901]);
    });

    it('eliminar uno y agregar otro: actualiza B, crea el nuevo y al final desactiva A', async () => {
      await montar(GUARDADOS);
      crud.postSupervisor.mockReturnValueOnce(of({ Data: { id: 903 } }));

      component.eliminarSupervisor(0);
      component.agregarSupervisor();
      component.getSupervisoresFormArray().at(1).patchValue({ dependencia: 22, tipoControl: 6611 });
      await component.guardarSupervisores();

      expect(crud.putSupervisor.mock.calls).toEqual([[902, expect.objectContaining({ documento: 1000000002 })]]);
      expect(crud.postSupervisor.mock.calls).toEqual([[expect.objectContaining({ documento: 1000000003, dependencia_id: 22 })]]);
      expect(crud.deleteSupervisor.mock.calls).toEqual([[901]]);
      expect(orden(crud.putSupervisor)).toBeLessThan(orden(crud.postSupervisor));
      expect(orden(crud.postSupervisor)).toBeLessThan(orden(crud.deleteSupervisor));
      expect(component.supervisoresIds).toEqual([902, 903]);
    });

    it('una fila que nunca se guardó solo se quita', async () => {
      await montar();
      crud.postSupervisor.mockReturnValueOnce(of({ Data: { id: 901 } }));
      dosSupervisores();

      component.eliminarSupervisor(1);
      await component.guardarSupervisores();

      expect(component.supervisoresPorDesactivar).toEqual([]);
      expect(crud.deleteSupervisor).not.toHaveBeenCalled();
      expect(crud.postSupervisor.mock.calls).toEqual([[expect.objectContaining({ documento: 1000000001 })]]);
      expect(component.supervisoresIds).toEqual([901]);
    });

    it('si falla la desactivación no informa éxito, lo dice y el reintento no duplica', async () => {
      await montar(GUARDADOS);
      crud.deleteSupervisor.mockReturnValueOnce(throwError(() => new Error('CRUD caído')));

      component.eliminarSupervisor(0);
      await component.guardarSupervisores();

      expect(alertas.showSuccessAlert).not.toHaveBeenCalled();
      expect(alertas.showErrorAlert).toHaveBeenCalledWith(expect.stringContaining('no se pudo desactivar el supervisor eliminado (registro 901)'));
      expect(component.supervisoresPorDesactivar).toEqual([901]);
      expect(crud.put).not.toHaveBeenCalled();

      await component.guardarSupervisores();

      expect(crud.postSupervisor).not.toHaveBeenCalled();
      expect(crud.putSupervisor.mock.calls.map((c) => c[0])).toEqual([902, 902]);
      expect(crud.deleteSupervisor.mock.calls).toEqual([[901], [901]]);
      expect(component.supervisoresPorDesactivar).toEqual([]);
      expect(crud.put).toHaveBeenCalledWith(42, { tipo_control_id: 6611 });
      expect(alertas.showSuccessAlert).toHaveBeenCalledTimes(1);
    });

    it('no deja quitar la última fila ni guardar sin supervisores', async () => {
      await montar(GUARDADOS);
      component.eliminarSupervisor(1);
      component.eliminarSupervisor(0);
      expect(component.getSupervisoresFormArray().length).toBe(1);
      expect(component.supervisoresPorDesactivar).toEqual([902]);

      component.getSupervisoresFormArray().clear();
      await component.guardarSupervisores();

      expect(alertas.showErrorAlert).toHaveBeenCalledWith('El contrato debe tener al menos un supervisor');
      expect(crud.putSupervisor).not.toHaveBeenCalled();
      expect(crud.postSupervisor).not.toHaveBeenCalled();
      expect(crud.deleteSupervisor).not.toHaveBeenCalled();
    });
  });

  describe('cambiar la persona', () => {
    it('cambiar la dependencia de una fila guardada actualiza todos sus datos, incluido el documento', async () => {
      await montar(GUARDADOS);

      component.getSupervisoresFormArray().at(0).patchValue({ dependencia: 22 });
      await component.guardarSupervisores();

      expect(crud.putSupervisor.mock.calls[0]).toEqual([
        901,
        expect.objectContaining({ supervisor_id: 1000000003, documento: 1000000003, dependencia_id: 22, digito_verificacion: 5 }),
      ]);
      expect(crud.putSupervisor.mock.calls[1]).toEqual([902, expect.objectContaining({ documento: 1000000002 })]);
    });

    it('si no se obtiene el documento de la nueva persona, no guarda con el documento anterior', async () => {
      await montar(GUARDADOS);

      component.getSupervisoresFormArray().at(0).patchValue({ dependencia: 23 }); // el MID no trae supervisor
      await component.guardarSupervisores();

      expect(component.getSupervisoresFormArray().at(0).get('documento')?.value).toBe('');
      expect(alertas.showErrorAlert).toHaveBeenCalledWith(
        'No se tiene el documento del supervisor 1. Seleccione de nuevo su dependencia.'
      );
      expect(crud.putSupervisor).not.toHaveBeenCalled();
    });
  });

  it('si falla el tipo de control, lo informa sin culpar a los supervisores', async () => {
    await montar();
    crud.postSupervisor.mockReturnValueOnce(of({ Data: { id: 901 } }));
    crud.put.mockReturnValueOnce(throwError(() => new Error('CRUD caído')));
    component.getSupervisoresFormArray().at(0).patchValue({ dependencia: 20, tipoControl: 6611 });

    await component.guardarSupervisores();

    expect(component.supervisoresIds).toEqual([901]);
    expect(alertas.showErrorAlert).toHaveBeenCalledWith('Ocurrió un error al guardar el tipo y alcance del control');
  });
});
