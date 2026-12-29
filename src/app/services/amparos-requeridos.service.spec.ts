import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import {
  AmparosRequeridosService,
  MENSAJE_AMPAROS_NO_CONSULTADOS,
  MENSAJE_FALTAN_AMPAROS,
} from './amparos-requeridos.service';
import { ContratoGeneralCrudService } from './contrato-general-crud.service';
import { PolizasService } from './polizas.service';

describe('AmparosRequeridosService', () => {
  let getAmparos: jest.Mock;

  function motivo(contrato: unknown, amparos: unknown) {
    getAmparos = jest.fn().mockReturnValue(amparos);
    TestBed.configureTestingModule({
      providers: [
        { provide: ContratoGeneralCrudService, useValue: { get: jest.fn().mockReturnValue(contrato) } },
        { provide: PolizasService, useValue: { getAmparosPorContrato: getAmparos } },
      ],
    });
    return firstValueFrom(TestBed.inject(AmparosRequeridosService).motivoBloqueo(9));
  }

  const contrato = (tipo: number | null, aplica: boolean | null) =>
    of({ Data: { id: 9, tipo_compromiso_id: tipo, aplica_poliza: aplica } });
  const amparos = (...lista: unknown[]) => of({ Status: 200, Data: lista });

  it('Contrato sin amparos guardados: no se puede (aplica_poliza en null)', async () => {
    expect(await motivo(contrato(environment.CONTRATO_ID, null), amparos())).toBe(MENSAJE_FALTAN_AMPAROS);
  });

  it('Contrato con un amparo activo: sí se puede', async () => {
    expect(await motivo(contrato(environment.CONTRATO_ID, null), amparos({ id: 1, activo: true }))).toBeNull();
  });

  it('solo amparos inactivos cuenta como sin amparos', async () => {
    expect(await motivo(contrato(environment.CONTRATO_ID, null), amparos({ id: 1, activo: false }))).toBe(
      MENSAJE_FALTAN_AMPAROS
    );
  });

  it('Orden con póliza Sí y sin amparos: no se puede', async () => {
    expect(await motivo(contrato(environment.ORDEN_ID, true), amparos())).toBe(MENSAJE_FALTAN_AMPAROS);
  });

  it('Orden con póliza No: sí se puede, sin consultar amparos', async () => {
    expect(await motivo(contrato(environment.ORDEN_ID, false), amparos())).toBeNull();
    expect(getAmparos).not.toHaveBeenCalled();
  });

  it('Orden identificada por tipo_contrato_id (6537/6538) respeta aplica_poliza aunque falte tipo_compromiso_id', async () => {
    const ordenSinCompromiso = (tipoContrato: number, aplica: boolean) =>
      of({ Data: { id: 9, tipo_compromiso_id: null, tipo_contrato_id: tipoContrato, aplica_poliza: aplica } });

    expect(await motivo(ordenSinCompromiso(6537, false), amparos())).toBeNull();
    expect(getAmparos).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    expect(await motivo(ordenSinCompromiso(6538, true), amparos())).toBe(MENSAJE_FALTAN_AMPAROS);
  });

  it('si falla la consulta, no deja continuar y lo dice', async () => {
    expect(await motivo(contrato(environment.CONTRATO_ID, null), throwError(() => new Error('502')))).toBe(
      MENSAJE_AMPAROS_NO_CONSULTADOS
    );
  });
});
