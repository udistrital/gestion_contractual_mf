import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import {
  ModalValidacionResponsablesComponent,
  ModalValidacionResponsablesData,
} from './modal-validacion-responsables.component';
import {
  ValidacionResponsablesContrato,
  ValidacionResponsablesService,
} from 'src/app/services/validacion-responsables.service';

describe('ModalValidacionResponsablesComponent (#456)', () => {
  let fixture: ComponentFixture<ModalValidacionResponsablesComponent>;
  let component: ModalValidacionResponsablesComponent;
  let dialogRefMock: { close: jest.Mock };
  let validacionServiceMock: { validarContrato: jest.Mock };

  const baseValidacion: ValidacionResponsablesContrato = {
    contratoId: 10,
    numeroContrato: 'RC-10',
    ordenador: {
      registrado: {
        id: 201,
        rolId: 3,
        nombre: 'Ana Rectora',
        cargo: 'Rector',
        documento: '111',
        fechaInicio: '2026-01-01',
        fechaFin: '2026-12-31',
        fechaFinTexto: '31/12/2026',
        estadoVigencia: 'proximo_vencer',
      },
      vigente: {
        id: 201,
        rolId: 3,
        nombre: 'Ana Rectora',
        cargo: 'Rector',
        documento: '111',
        fechaInicio: '2026-01-01',
        fechaFin: '2026-12-31',
        fechaFinTexto: '31/12/2026',
        estadoVigencia: 'proximo_vencer',
      },
      cambioDetectado: false,
      vencido: false,
    },
    supervisores: [
      {
        registrado: {
          dependenciaId: 21,
          dependenciaNombre: 'Oficina Jurídica',
          nombre: 'Carlos Supervisor',
          cargo: 'Jefe Jurídica',
          documento: '222',
          fechaInicio: '2026-01-01',
          fechaFin: '2027-03-31',
          fechaFinTexto: '31/03/2027',
          estadoVigencia: 'vigente',
        },
        vigente: null,
        cambioDetectado: false,
        vencido: false,
      },
    ],
    hayCambioOrdenador: false,
    hayCambioSupervisor: false,
    hayCambios: false,
    hayVencidos: false,
    yaFirmadoPorOrdenador: false,
    errorConsulta: false,
  };

  function crear(data: ModalValidacionResponsablesData) {
    dialogRefMock = { close: jest.fn() };
    validacionServiceMock = {
      validarContrato: jest.fn().mockReturnValue(of(baseValidacion)),
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      declarations: [ModalValidacionResponsablesComponent],
      providers: [
        { provide: MatDialogRef, useValue: dialogRefMock },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: ValidacionResponsablesService, useValue: validacionServiceMock },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(ModalValidacionResponsablesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('consulta la validación al abrir en modo clausulas y muestra fechas rojas', () => {
    crear({ modo: 'clausulas', contratoId: 10, numeroContrato: 'RC-10' });
    expect(validacionServiceMock.validarContrato).toHaveBeenCalledWith(10, {
      numeroContrato: 'RC-10',
      estadoInternoActual: undefined,
      historialEstados: undefined,
    });
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('Ana Rectora');
    expect(texto).toContain('31/12/2026');
    expect(texto).toContain('Carlos Supervisor');
    expect(texto).toContain('31/03/2027');
    expect(component.mostrarCancelar).toBe(true);
    component.cancelar();
    expect(dialogRefMock.close).toHaveBeenCalledWith({ confirmado: false });
    component.confirmar();
    expect(dialogRefMock.close).toHaveBeenCalledWith({ confirmado: true });
  });

  it('en modo edicion usa la validacion precargada y oculta el boton Cancelar', () => {
    crear({
      modo: 'edicion',
      contratoId: 10,
      numeroContrato: 'RC-10',
      validacion: { ...baseValidacion, hayCambios: true, hayCambioOrdenador: true },
    });
    expect(validacionServiceMock.validarContrato).not.toHaveBeenCalled();
    expect(component.mostrarCancelar).toBe(false);
    expect(component.tieneAlerta).toBe(true);
    expect(component.textoConfirmar).toBe('Entendido, continuar editando');
  });
});
