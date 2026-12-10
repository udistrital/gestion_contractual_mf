import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ModalEtapasContratoComponent } from './modal-etapas-contrato.component';
import { TableroDatosService } from 'src/app/services/tablero-datos.service';
import {
  ContratoTablero,
  EstadoHistorial,
} from '../../../types/tablero.models';
import { contratoPrueba } from '../../../testing/contratos-prueba';

describe('ModalEtapasContratoComponent', () => {
  const EI = environment.ESTADOS_INTERNOS;
  const G = environment.ESTADOS_GENERALES;
  const historial: EstadoHistorial[] = [
    {
      estado_parametro_id: G.POR_SUSCRIBIR,
      estado_interno_parametro_id: EI.BORRADOR,
      fecha_creacion: '2026-10-01T08:00:00',
      actual: false,
    },
    {
      estado_parametro_id: G.POR_SUSCRIBIR,
      estado_interno_parametro_id: EI.EN_REVISION_JEFE,
      fecha_creacion: '2026-10-05T08:00:00',
      actual: true,
    },
  ];
  let historialEstados: jest.Mock;

  function crear(
    contrato: ContratoTablero,
  ): ComponentFixture<ModalEtapasContratoComponent> {
    TestBed.configureTestingModule({
      declarations: [ModalEtapasContratoComponent],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { contrato } },
        { provide: TableroDatosService, useValue: { historialEstados } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(ModalEtapasContratoComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    historialEstados = jest.fn().mockReturnValue(of(historial));
  });

  it('muestra la etapa actual, las recorridas con su fecha y las que faltan para pasar al siguiente estado', () => {
    const fixture = crear(
      contratoPrueba({
        id: 7,
        unidadId: environment.UNIDADES_EJECUTORAS.RECTORIA,
        estadoInternoId: EI.EN_REVISION_JEFE,
      }),
    );
    const texto = fixture.nativeElement.textContent;
    expect(historialEstados).toHaveBeenCalledWith(7);
    expect(fixture.componentInstance.etapas().map((e) => e.situacion)).toEqual([
      'completada',
      'actual',
      'pendiente',
    ]);
    expect(texto).toContain('Va en En revisión del jefe desde el 05/10/2026');
    expect(texto).toContain('Le falta 1 etapa para pasar a Suscrito');
    expect(texto).toContain('01/10/2026');
    expect(fixture.nativeElement.querySelectorAll('li.paso')).toHaveLength(3);
  });

  it('no consulta el historial si el estado general no tiene etapas internas', () => {
    const fixture = crear(
      contratoPrueba({
        estado: 'legalizado',
        unidadId: environment.UNIDADES_EJECUTORAS.RECTORIA,
      }),
    );
    expect(historialEstados).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain(
      'no tiene etapas internas',
    );
  });

  it('informa cuando no es posible consultar el historial', () => {
    historialEstados.mockReturnValue(throwError(() => new Error('falla')));
    const fixture = crear(
      contratoPrueba({ unidadId: environment.UNIDADES_EJECUTORAS.RECTORIA }),
    );
    expect(fixture.componentInstance.error()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain(
      'No fue posible consultar las etapas del contrato.',
    );
  });
});
