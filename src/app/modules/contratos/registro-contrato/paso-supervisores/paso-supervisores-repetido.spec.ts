import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { OrdenadoresSupervisoresContratacionMidService } from 'src/app/services/ordenadores-supervisores-contratacion-mid.service';
import { ParametrosService } from 'src/app/services/parametros.service';
import { environment } from 'src/environments/environment';
import { MENSAJE_SUPERVISOR_REPETIDO, PasoSupervisoresComponent } from './paso-supervisores.component';

describe('PasoSupervisoresComponent — validación de supervisor repetido (#450)', () => {
  let fixture: ComponentFixture<PasoSupervisoresComponent>;
  let component: PasoSupervisoresComponent;
  let alertas: { showAlert: jest.Mock; showSuccessAlert: jest.Mock; showErrorAlert: jest.Mock };
  let crud: Record<string, jest.Mock>;
  let ordenadoresMid: { getSupervisoresDependencia: jest.Mock };

  const respSupervisor = (documento: string, nombre: string, cargo = 'Jefe de Oficina') => ({
    Success: true,
    Data: [{ documento, nombre, cargo, digito_verificacion: '1', cargo_id: 10 }],
  });

  async function montar(supervisoresGuardados: unknown[] = [], supervisoresPorDep: Record<string, any> = {}) {
    alertas = {
      showAlert: jest.fn(),
      showSuccessAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
      showErrorAlert: jest.fn(),
    };
    crud = {
      getSupervisores: jest.fn().mockReturnValue(of({ Success: true, Status: '200', Data: supervisoresGuardados })),
      postSupervisor: jest.fn().mockImplementation((data) => of({ Data: { ...data, id: Math.floor(Math.random() * 1000) + 1 } })),
      putSupervisor: jest.fn().mockImplementation((id, data) => of({ Data: { ...data, id } })),
      put: jest.fn().mockReturnValue(of({ Success: true, Status: '200', Data: { id: 42 } })),
    };
    ordenadoresMid = {
      getSupervisoresDependencia: jest.fn().mockImplementation((depId: string) => {
        const res = supervisoresPorDep[depId];
        if (res === 'error') return throwError(() => new Error('502'));
        return of(res ?? { Success: true, Data: [] });
      }),
    };

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      declarations: [PasoSupervisoresComponent],
      providers: [
        { provide: AlertService, useValue: alertas },
        {
          provide: ContratoGeneralMidService,
          useValue: {
            getDependencias: jest.fn().mockReturnValue(
              of([
                { id: 21, nombre: 'Oficina A' },
                { id: 22, nombre: 'Oficina B' },
                { id: 23, nombre: 'Oficina C' },
              ])
            ),
            getDependencia: jest.fn().mockReturnValue(throwError(() => new Error('sin MID'))),
          },
        },
        { provide: ContratoGeneralCrudService, useValue: crud },
        { provide: OrdenadoresSupervisoresContratacionMidService, useValue: ordenadoresMid },
        {
          provide: ParametrosService,
          useValue: {
            getParametrosPorTipo: jest.fn().mockResolvedValue({
              [environment.TIPO_CONTROL_ID]: [{ Id: 6611, Nombre: 'Técnico' }],
            }),
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });

    fixture = TestBed.createComponent(PasoSupervisoresComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('contratoGeneral', {
      id: 42,
      unidad_ejecutora_id: 6818,
      dependencia_solicitante_id: 21,
      tipo_control_id: 6611,
    } as any);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('permite asignar y guardar dos supervisores distintos', async () => {
    await montar([], {
      '21': respSupervisor('1000000001', 'Ana Uno'),
      '22': respSupervisor('1000000002', 'Luis Dos'),
    });

    component.getSupervisoresFormArray().at(0).get('dependencia')?.setValue(21);
    component.getSupervisoresFormArray().at(0).get('tipoControl')?.setValue(6611);
    component.agregarSupervisor();
    component.getSupervisoresFormArray().at(1).get('dependencia')?.setValue(22);
    component.getSupervisoresFormArray().at(1).get('tipoControl')?.setValue(6611);

    expect(component.supervisoresRepetidos()).toBe(false);
    await component.guardarSupervisores();

    expect(crud['postSupervisor']).toHaveBeenCalledTimes(2);
    expect(alertas.showErrorAlert).not.toHaveBeenCalled();
  });

  it('rechaza elegir la misma dependencia como supervisor 2 y conserva el supervisor 1', async () => {
    await montar([], {
      '21': respSupervisor('1000000001', 'Ana Uno'),
    });

    const arr = component.getSupervisoresFormArray();
    arr.at(0).get('dependencia')?.setValue(21);
    component.agregarSupervisor();
    arr.at(1).get('dependencia')?.setValue(21);

    expect(arr.at(1).get('dependencia')?.value).toBeNull();
    expect(arr.at(1).get('nombre')?.value).toBe('');
    expect(component.supervisorLegacy[0]?.documento).toBe('1000000001');
    expect(arr.at(0).get('nombre')?.value).toBe('Ana Uno');
    expect(alertas.showErrorAlert).toHaveBeenCalledWith(MENSAJE_SUPERVISOR_REPETIDO, 'Supervisor repetido');
  });

  it('rechaza dos dependencias distintas que devuelven la misma persona (mismo documento)', async () => {
    await montar([], {
      '21': respSupervisor('1000000001', 'Ana Uno'),
      '22': respSupervisor('1000000001', 'Ana Uno'),
    });

    const arr = component.getSupervisoresFormArray();
    arr.at(0).get('dependencia')?.setValue(21);
    component.agregarSupervisor();
    arr.at(1).get('dependencia')?.setValue(22);

    expect(arr.at(1).get('dependencia')?.value).toBeNull();
    expect(arr.at(1).get('nombre')?.value).toBe('');
    expect(component.supervisorLegacy[0]?.documento).toBe('1000000001');
    expect(alertas.showErrorAlert).toHaveBeenCalledWith(MENSAJE_SUPERVISOR_REPETIDO, 'Supervisor repetido');
  });

  it('en un contrato guardado con supervisor duplicado, no borra al cargar y bloquea guardar y continuar', async () => {
    await montar(
      [
        { id: 1, documento: 1000000001, dependencia_id: 21, digito_verificacion: 1 },
        { id: 2, documento: 1000000001, dependencia_id: 22, digito_verificacion: 1 },
      ],
      {
        '21': respSupervisor('1000000001', 'Ana Uno'),
        '22': respSupervisor('1000000001', 'Ana Uno'),
      }
    );

    const arr = component.getSupervisoresFormArray();
    const emitNext = jest.fn();
    component.nextStep.subscribe(emitNext);

    expect(arr.length).toBe(2);
    expect(component.supervisoresRepetidos()).toBe(true);

    await component.guardarSupervisores();
    expect(crud['putSupervisor']).not.toHaveBeenCalled();
    expect(crud['postSupervisor']).not.toHaveBeenCalled();
    expect(alertas.showErrorAlert).toHaveBeenCalledWith(MENSAJE_SUPERVISOR_REPETIDO, 'Supervisor repetido');

    await component.guardarYContinuar();
    expect(emitNext).not.toHaveBeenCalled();
  });

  it('al remover el supervisor 1, supervisorLegacy queda alineado con el supervisor restante', async () => {
    await montar([], {
      '21': respSupervisor('1000000001', 'Ana Uno'),
      '22': respSupervisor('1000000002', 'Luis Dos'),
    });

    const arr = component.getSupervisoresFormArray();
    arr.at(0).get('dependencia')?.setValue(21);
    arr.at(0).get('tipoControl')?.setValue(6611);
    component.agregarSupervisor();
    arr.at(1).get('dependencia')?.setValue(22);
    arr.at(1).get('tipoControl')?.setValue(6611);

    component.eliminarSupervisor(0);
    expect(component.supervisorLegacy).toEqual([{ documento: '1000000002' }]);
    expect(component.supervisoresRepetidos()).toBe(false);

    await component.guardarSupervisores();
    expect(crud['postSupervisor']).toHaveBeenCalledWith(
      expect.objectContaining({ documento: 1000000002, dependencia_id: 22 })
    );
  });

  it('si falla la carga del supervisor 2, solo limpia el slot 2 y conserva el documento del supervisor 1', async () => {
    await montar([], {
      '21': respSupervisor('1000000001', 'Ana Uno'),
      '22': 'error',
    });

    const arr = component.getSupervisoresFormArray();
    arr.at(0).get('dependencia')?.setValue(21);
    component.agregarSupervisor();
    arr.at(1).get('dependencia')?.setValue(22);

    expect(component.supervisorLegacy[0]?.documento).toBe('1000000001');
    expect(component.supervisorLegacy[1]?.documento).toBe('');
    expect(arr.at(1).get('nombre')?.value).toBe('');
  });

  it('si el supervisor vigente de una dependencia cambió al cargar, no sobrescribe el documento guardado y muestra alerta (#456)', async () => {
    await montar(
      [{ id: 9, documento: 1000000001, dependencia_id: 21, digito_verificacion: 1, cargo_legado: 'Jefe' }],
      {
        '21': {
          Success: true,
          Data: [
            {
              documento: '2000000002',
              nombre: 'Marta Nueva',
              cargo: 'Jefe Actual',
              digito_verificacion: '2',
              cargo_id: 11,
              fecha_fin: '2027-06-30',
            },
          ],
        },
      }
    );

    expect(component.supervisorLegacy[0]?.documento).toBe('1000000001');
    expect(component.supervisorCambios[0]?.nombre).toBe('Marta Nueva');
    expect(component.formatearFechaFin(component.supervisorCambios[0]?.fechaFin)).toBe('30/06/2027');

    component.actualizarSupervisorVigente(0);
    expect(component.supervisorLegacy[0]?.documento).toBe('2000000002');
    expect(component.supervisorCambios[0]).toBeNull();
    expect(component.supervisorFechasFin[0]).toBe('2027-06-30');
  });
});
