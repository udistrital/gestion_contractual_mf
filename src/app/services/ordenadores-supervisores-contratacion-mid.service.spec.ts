import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { RequestManager } from '../managers/requestManager';
import { fechaHoy, OrdenadoresSupervisoresContratacionMidService } from './ordenadores-supervisores-contratacion-mid.service';
import { environment } from 'src/environments/environment';

describe('OrdenadoresSupervisoresContratacionMidService', () => {
  const requestManager = { setPath: jest.fn(), get: jest.fn() };
  const productionOriginal = environment.production;
  let service: OrdenadoresSupervisoresContratacionMidService;

  beforeEach(() => {
    jest.clearAllMocks();
    requestManager.get.mockReturnValue(of({ Success: true, Data: [] }));
    TestBed.configureTestingModule({
      providers: [OrdenadoresSupervisoresContratacionMidService, { provide: RequestManager, useValue: requestManager }],
    });
    service = TestBed.inject(OrdenadoresSupervisoresContratacionMidService);
  });

  afterEach(() => {
    environment.production = productionOriginal;
    jest.useRealTimers();
  });

  it('consulta el supervisor con la fecha de hoy en producción', () => {
    environment.production = true;
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 7, 9, 30));
    service.getSupervisoresDependencia('122').subscribe();
    expect(requestManager.get).toHaveBeenCalledWith('supervisores/dependencia?dependenciaId=122&fecha=2026-12-07');
  });

  it('consulta el supervisor con la fecha fija en desarrollo', () => {
    environment.production = false;
    service.getSupervisoresDependencia('122').subscribe();
    expect(requestManager.get).toHaveBeenCalledWith('supervisores/dependencia?dependenciaId=122&fecha=2023-10-01');
  });

  it.each([
    [new Date(2026, 0, 5), '2026-01-05'],
    [new Date(2026, 11, 31, 23, 59), '2026-12-31'],
  ])('fechaHoy(%p) = %p (día local, con dos dígitos)', (fecha, esperado) => {
    expect(fechaHoy(fecha)).toBe(esperado);
  });
});
