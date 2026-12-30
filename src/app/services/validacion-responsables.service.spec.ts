import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { ContratoGeneralCrudService } from './contrato-general-crud.service';
import { ContratoGeneralMidService } from './contrato-general-mid.service';
import { OrdenadoresSupervisoresContratacionMidService } from './ordenadores-supervisores-contratacion-mid.service';
import {
  ValidacionResponsablesService,
  clasificarVigencia,
  esFirmadoPorOrdenador,
  formatearFechaVigencia,
} from './validacion-responsables.service';
import { environment } from 'src/environments/environment';

describe('ValidacionResponsablesService (#456)', () => {
  let service: ValidacionResponsablesService;
  let crudMock: {
    getOrdenadores: jest.Mock;
    getSupervisores: jest.Mock;
    getEstados: jest.Mock;
  };
  let midMock: { getDependencia: jest.Mock };
  let ordSupMock: {
    getOrdenadorPorId: jest.Mock;
    getOrdenadorActuales: jest.Mock;
    getSupervisoresDependencia: jest.Mock;
  };

  const hoy = new Date(2026, 11, 30); // 2026-12-30

  beforeEach(() => {
    crudMock = {
      getOrdenadores: jest.fn().mockReturnValue(of({ Data: [] })),
      getSupervisores: jest.fn().mockReturnValue(of({ Data: [] })),
      getEstados: jest.fn().mockReturnValue(of({ Data: [] })),
    };
    midMock = {
      getDependencia: jest.fn().mockReturnValue(of({ id: 21, nombre: 'Oficina Jurídica' })),
    };
    ordSupMock = {
      getOrdenadorPorId: jest.fn().mockReturnValue(of({ Data: null })),
      getOrdenadorActuales: jest.fn().mockReturnValue(of({ Status: 200, Data: [] })),
      getSupervisoresDependencia: jest.fn().mockReturnValue(of({ Success: true, Data: [] })),
    };

    TestBed.configureTestingModule({
      providers: [
        ValidacionResponsablesService,
        { provide: ContratoGeneralCrudService, useValue: crudMock },
        { provide: ContratoGeneralMidService, useValue: midMock },
        { provide: OrdenadoresSupervisoresContratacionMidService, useValue: ordSupMock },
      ],
    });
    service = TestBed.inject(ValidacionResponsablesService);
  });

  describe('helpers puros', () => {
    it('formatearFechaVigencia convierte ISO YYYY-MM-DD a DD/MM/YYYY sin corrimiento', () => {
      expect(formatearFechaVigencia('2026-12-31T00:00:00Z')).toBe('31/12/2026');
      expect(formatearFechaVigencia('2027-01-15')).toBe('15/01/2027');
      expect(formatearFechaVigencia(null)).toBe('Sin fecha fin');
    });

    it('clasificarVigencia distingue vencido, próximo a vencer, vigente y sin fecha', () => {
      expect(clasificarVigencia('2026-12-29', hoy)).toBe('vencido');
      expect(clasificarVigencia('2027-01-05', hoy)).toBe('proximo_vencer');
      expect(clasificarVigencia('2027-06-30', hoy)).toBe('vigente');
      expect(clasificarVigencia('', hoy)).toBe('sin_fecha');
    });

    it('esFirmadoPorOrdenador respeta FIRMADO_ORDENADOR, MINUTA_APROBADA y reinicio tras RECHAZADO', () => {
      const EI = environment.ESTADOS_INTERNOS;
      expect(esFirmadoPorOrdenador(EI.FIRMADO_ORDENADOR)).toBe(true);
      expect(esFirmadoPorOrdenador(EI.MINUTA_APROBADA)).toBe(true);
      expect(esFirmadoPorOrdenador(EI.FIRMADO_CONTRATISTA, [EI.EN_FIRMA_CONTRATISTA, EI.FIRMADO_CONTRATISTA])).toBe(false);
      expect(
        esFirmadoPorOrdenador(EI.EN_FIRMA_CONTRATISTA, [
          EI.EN_FIRMA_ORDENADOR,
          EI.FIRMADO_ORDENADOR,
          EI.EN_FIRMA_CONTRATISTA,
        ])
      ).toBe(true);
      expect(
        esFirmadoPorOrdenador(EI.EN_FIRMA_CONTRATISTA, [
          EI.EN_FIRMA_ORDENADOR,
          EI.FIRMADO_ORDENADOR,
          EI.RECHAZADO,
          EI.EN_REVISION_JEFE,
          EI.EN_FIRMA_CONTRATISTA,
        ])
      ).toBe(false);
    });
  });

  it('detecta ausencia de cambios cuando ordenador y supervisor siguen vigentes', async () => {
    crudMock.getOrdenadores.mockReturnValue(
      of({ Data: [{ ordenador_argo_id: 201, fecha_creacion: '2026-06-01' }] })
    );
    crudMock.getSupervisores.mockReturnValue(
      of({ Data: [{ dependencia_id: 21, documento: 1001, cargo_legado: 'Jefe' }] })
    );
    ordSupMock.getOrdenadorPorId.mockReturnValue(
      of({
        Data: {
          id: 201,
          rol_id: 3,
          nombre_ordenador: 'Ana Rectora',
          rol_nombre: 'Rector',
          fecha_inicio: '2026-01-01',
          fecha_fin: '2027-12-31',
        },
      })
    );
    ordSupMock.getOrdenadorActuales.mockReturnValue(
      of({
        Status: 200,
        Data: [
          {
            id: 201,
            rol_id: 3,
            nombre_ordenador: 'Ana Rectora',
            rol_nombre: 'Rector',
            fecha_inicio: '2026-01-01',
            fecha_fin: '2027-12-31',
          },
        ],
      })
    );
    ordSupMock.getSupervisoresDependencia.mockReturnValue(
      of({
        Success: true,
        Data: [
          {
            documento: '1001',
            nombre: 'Carlos Supervisor',
            cargo: 'Jefe Jurídica',
            fecha_inicio: '2026-01-01',
            fecha_fin: '2027-06-30',
          },
        ],
      })
    );

    const res = await firstValueFrom(
      service.validarContrato(10, {
        numeroContrato: 'RC-10',
        estadoInternoActual: environment.ESTADOS_INTERNOS.EN_REVISION_JEFE,
        historialEstados: [environment.ESTADOS_INTERNOS.BORRADOR, environment.ESTADOS_INTERNOS.EN_REVISION_JEFE],
        hoy,
      })
    );

    expect(res.hayCambios).toBe(false);
    expect(res.hayVencidos).toBe(false);
    expect(res.yaFirmadoPorOrdenador).toBe(false);
    expect(res.ordenador.registrado?.fechaFinTexto).toBe('31/12/2027');
    expect(res.supervisores[0].registrado.fechaFinTexto).toBe('30/06/2027');
  });

  it('detecta cambio de ordenador solo, cambio de supervisor solo y cambios simultáneos', async () => {
    crudMock.getOrdenadores.mockReturnValue(
      of({ Data: [{ ordenador_argo_id: 201, fecha_creacion: '2026-06-01' }] })
    );
    crudMock.getSupervisores.mockReturnValue(
      of({ Data: [{ dependencia_id: 21, documento: 1001, cargo_legado: 'Jefe' }] })
    );
    ordSupMock.getOrdenadorPorId.mockReturnValue(
      of({
        Data: {
          id: 201,
          rol_id: 3,
          nombre_ordenador: 'Ana Anterior',
          rol_nombre: 'Rector',
          fecha_inicio: '2026-01-01',
          fecha_fin: '2026-12-20',
        },
      })
    );
    ordSupMock.getOrdenadorActuales.mockReturnValue(
      of({
        Status: 200,
        Data: [
          {
            id: 205,
            rol_id: 3,
            nombre_ordenador: 'Luis Nuevo',
            rol_nombre: 'Rector',
            fecha_inicio: '2026-12-21',
            fecha_fin: '2027-12-31',
          },
        ],
      })
    );
    ordSupMock.getSupervisoresDependencia.mockReturnValue(
      of({
        Success: true,
        Data: [
          {
            documento: '2002',
            nombre: 'Marta Nueva',
            cargo: 'Jefe Jurídica',
            fecha_inicio: '2026-12-21',
            fecha_fin: '2027-12-31',
          },
        ],
      })
    );

    const res = await firstValueFrom(service.validarContrato(10, { hoy }));

    expect(res.hayCambioOrdenador).toBe(true);
    expect(res.hayCambioSupervisor).toBe(true);
    expect(res.hayCambios).toBe(true);
    expect(res.hayVencidos).toBe(true);
    expect(res.ordenador.vigente?.nombre).toBe('Luis Nuevo');
    expect(res.supervisores[0].registrado.nombre).toBe('Documento registrado: 1001');
    expect(res.supervisores[0].vigente?.nombre).toBe('Marta Nueva');
  });

  it('validarLote reutiliza consultas repetidas por rol y dependencia', async () => {
    crudMock.getOrdenadores.mockReturnValue(
      of({ Data: [{ ordenador_argo_id: 201, fecha_creacion: '2026-06-01' }] })
    );
    crudMock.getSupervisores.mockReturnValue(
      of({ Data: [{ dependencia_id: 21, documento: 1001 }] })
    );
    ordSupMock.getOrdenadorPorId.mockReturnValue(
      of({ Data: { id: 201, rol_id: 3, nombre_ordenador: 'Ana', fecha_inicio: '2026-01-01', fecha_fin: '2027-12-31' } })
    );
    ordSupMock.getOrdenadorActuales.mockReturnValue(
      of({ Status: 200, Data: [{ id: 201, rol_id: 3, nombre_ordenador: 'Ana', fecha_fin: '2027-12-31' }] })
    );
    ordSupMock.getSupervisoresDependencia.mockReturnValue(
      of({ Success: true, Data: [{ documento: '1001', nombre: 'Carlos', cargo: 'Jefe', fecha_fin: '2027-12-31' }] })
    );

    const res = await firstValueFrom(
      service.validarLote(
        [
          { id: 1, unidad_ejecutora_id: 6818 },
          { id: 2, unidad_ejecutora_id: 6818 },
        ],
        hoy
      )
    );

    expect(res).toHaveLength(2);
    expect(ordSupMock.getOrdenadorActuales).toHaveBeenCalledTimes(1);
    expect(ordSupMock.getSupervisoresDependencia).toHaveBeenCalledTimes(1);
  });

  it('marca errorConsulta sin lanzar si falla el CRUD', async () => {
    crudMock.getOrdenadores.mockReturnValue(throwError(() => new Error('500')));
    const res = await firstValueFrom(service.validarContrato(99, { hoy }));
    expect(res.errorConsulta).toBe(true);
  });
});
