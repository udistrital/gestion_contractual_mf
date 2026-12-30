import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PasoInfoPresupuestalComponent } from './paso-info-presupuestal.component';
import { ParametrosService } from 'src/app/services/parametros.service';
import { AlertService } from 'src/app/services/alert.service';
import { CDP, CDPContratoCRUD, ContratoGeneral } from 'src/app/types/types';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { CdpsService } from 'src/app/services/cdps.service';
import { OrdenadoresSupervisoresContratacionMidService } from 'src/app/services/ordenadores-supervisores-contratacion-mid.service';
import { environment } from 'src/environments/environment';
import { VigenciaService } from 'src/app/services/vigencia.service';
import { MatTableModule } from '@angular/material/table';

describe('PasoInfoPresupuestalComponent', () => {
  let component: PasoInfoPresupuestalComponent;
  let fixture: ComponentFixture<PasoInfoPresupuestalComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [PasoInfoPresupuestalComponent],
      providers: [
        {
          provide: ParametrosService,
          useValue: {
            getParametrosPorTipo: jest.fn().mockResolvedValue({}),
            getParametroPorPadreIdyTipoId: jest.fn().mockReturnValue([]),
          },
        },
        {
          provide: AlertService,
          useValue: {
            showErrorAlert: jest.fn().mockResolvedValue(true),
            showSuccessAlert: jest.fn().mockResolvedValue(true),
          },
        },
        { provide: VigenciaService, useValue: { vigencias: jest.fn().mockReturnValue(of(['2026', '2025', '2024'])) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PasoInfoPresupuestalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('consultas a presupuesto_contractual_mid', () => {
    const cdps = () => TestBed.inject(CdpsService);
    const CDP_14 = { numero_disponibilidad: '14', estadocdp: 'VIGENTE', valor_contratacion: '33999000' };

    beforeEach(() => cdps().updateLocalCDP([]));

    it('CDPS_SERVICE incluye la versión del API', () => {
      expect(environment.CDPS_SERVICE).toMatch(/\/presupuesto_contractual_mid\/v1\/$/);
    });

    it('el buscador solo ofrece CDP vigentes: omite anulados, agotados y vigente-agotados', () => {
      jest.spyOn(cdps(), 'get').mockReturnValue(
        of({
          Status: 200,
          Data: [
            { numero_disponibilidad: '1455', estadocdp: 'VIGENTE' },
            { numero_disponibilidad: '1456', estadocdp: 'ANULADO' },
            { numero_disponibilidad: '1457', estadocdp: 'VIGENTE-AGOTADO' },
            { numero_disponibilidad: '1458', estadocdp: 'AGOTADO' },
            { numero_disponibilidad: '1459', estadocdp: 'ANULADO' },
            { numero_disponibilidad: '1459', estadocdp: 'VIGENTE' },
          ],
        })
      );

      component.obtenerNumeroDisponibilidad('2026');

      expect(component.cdps).toEqual([
        { Id: '1455', Nombre: '1455' },
        { Id: '1459', Nombre: '1459' },
      ]);
      expect(component.cdpsSinResultados).toBe(false);
    });

    it('un año con CDP anulados o vigente-agotados y ninguno vigente es «sin resultados»', () => {
      jest.spyOn(cdps(), 'get').mockReturnValue(
        of({
          Status: 200,
          Data: [
            { numero_disponibilidad: '14', estadocdp: 'ANULADO' },
            { numero_disponibilidad: '22', estadocdp: 'VIGENTE-AGOTADO' },
          ],
        })
      );

      component.obtenerNumeroDisponibilidad('2024');

      expect(component.cdps).toEqual([]);
      expect(component.cdpsSinResultados).toBe(true);
    });

    it('lista los números de disponibilidad con los parámetros en snake_case y omite los agotados', () => {
      const get = jest.spyOn(cdps(), 'get').mockReturnValue(
        of({ Status: 200, Data: [CDP_14, CDP_14, { numero_disponibilidad: '1', estadocdp: 'AGOTADO' }] })
      );

      component.obtenerNumeroDisponibilidad('2024');

      expect(get).toHaveBeenCalledWith('cdps/numeros-disponibilidad?vigencia=2024&unidad_ejecutora=01');
      expect(component.cdps).toEqual([{ Id: '14', Nombre: '14' }]);
    });

    it('consulta el CDP elegido con los parámetros en snake_case', () => {
      const get = jest.spyOn(cdps(), 'get').mockReturnValue(of({ Status: 200, Data: [CDP_14] }));

      component.obtenerCDP('2024', '14');

      expect(get).toHaveBeenCalledWith('cdps?vigencia=2024&unidad_ejecutora=01&numero_disponibilidad=14');
      expect(component.selectedCDP.map((c) => c.numero_disponibilidad)).toEqual(['14']);
    });

    it('una respuesta 200 sin CDP deja la lista y la selección vacías', () => {
      jest.spyOn(cdps(), 'get').mockReturnValue(of({ Status: 200, Data: [] }));

      component.obtenerNumeroDisponibilidad('1990');
      component.obtenerCDP('2024', '999999');

      expect(component.cdps).toEqual([]);
      expect(component.selectedCDP).toEqual([]);
    });
  });

  describe('vigencia fiscal del CDP', () => {
    const cdps = () => TestBed.inject(CdpsService);
    const cdp = (numero: string, vigencia: string): CDP =>
      ({ numero_disponibilidad: numero, vigencia, valor_contratacion: '100', valor_a_tomar: 100 }) as unknown as CDP;

    beforeEach(() => jest.spyOn(cdps(), 'get').mockReturnValue(of({ Status: 200, Data: [] })));

    it('lista todas las vigencias de Parámetros, de la más reciente a la más antigua', () => {
      expect(component.vigencias.map((v) => v.value)).toEqual(['2026', '2025', '2024']);
    });

    it('al cambiar la vigencia quita los CDP elegidos sin asociar y conserva los asociados', () => {
      component.cdpsContrato = [{ id: 1, numero_cdp_id: 328, vigencia_cdp_id: 2024 } as unknown as CDPContratoCRUD];
      component.selectedCDP = [cdp('328', '2024'), cdp('14', '2024')];

      component.form.get('vigencia')?.setValue('2025');

      expect(component.selectedCDP.map((c) => c.numero_disponibilidad)).toEqual(['328']);
      expect(cdps().getLocalCDP().map((c: CDP) => c.numero_disponibilidad)).toEqual(['328']);
    });

    it('un año sin CDP muestra «sin resultados», no un error', () => {
      component.obtenerNumeroDisponibilidad('2031');
      expect(component.cdpsSinResultados).toBe(true);
      expect(component.errorCdps).toBe(false);
    });

    it('un año con solo CDP agotados también es «sin resultados»', () => {
      jest.spyOn(cdps(), 'get').mockReturnValue(
        of({ Status: 200, Data: [{ numero_disponibilidad: '1', estadocdp: 'AGOTADO' }] })
      );
      component.obtenerNumeroDisponibilidad('2010');
      expect(component.cdpsSinResultados).toBe(true);
    });

    it('un 404 es «sin resultados»; otra falla del servicio es un error', () => {
      jest.spyOn(cdps(), 'get').mockReturnValue(throwError(() => ({ status: 404 })));
      component.obtenerNumeroDisponibilidad('2031');
      expect(component.cdpsSinResultados).toBe(true);
      expect(component.errorCdps).toBe(false);

      jest.spyOn(cdps(), 'get').mockReturnValue(throwError(() => ({ status: 502 })));
      component.obtenerNumeroDisponibilidad('2026');
      expect(component.cdpsSinResultados).toBe(false);
      expect(component.errorCdps).toBe(true);
    });
  });

  describe('valor_a_tomar de cada CDP en el CRUD', () => {
    const esperarPromesas = () => new Promise((resolve) => setTimeout(resolve, 0));

    const cdpFinanciera = (numero: string, total: string, valorATomar?: number): CDP => ({
      vigencia: '2026',
      num_sol_adq: '1',
      numero_disponibilidad: numero,
      valor_contratacion: total,
      nombre_dependencia: 'Dependencia de prueba',
      descripcion: 'CDP de prueba',
      estado: 'EXPEDIDO',
      ...(valorATomar !== undefined ? { valor_a_tomar: valorATomar } : {}),
    });

    const guardadoCrud = (id: number, numero: number, valorATomar: number | null): CDPContratoCRUD => ({
      id,
      numero_cdp_id: numero,
      vigencia_cdp_id: 2026,
      fecha_registro: '2026-11-11',
      contrato_general_id: { id: 31 },
      valor_a_tomar: valorATomar,
    });

    // Servicios de raíz: son las mismas instancias que usa el componente.
    const crud = () => TestBed.inject(ContratoGeneralCrudService);
    const cdps = () => TestBed.inject(CdpsService);

    beforeEach(() => {
      fixture.componentRef.setInput('contratoGeneral', { id: 31 } as ContratoGeneral);
      cdps().updateLocalCDP([]);
    });

    describe('doble guardado de «Asociar CDP» (#450)', () => {
      it('un segundo disparo mientras guarda no manda otro POST', async () => {
        component.selectedCDP = [cdpFinanciera('28', '2500000')];
        const pendiente = new Subject<any>();
        const postCdp = jest.spyOn(crud(), 'postCdp').mockReturnValue(pendiente.asObservable());

        const primero = component.guardarListaCDP();
        expect(component.guardando()).toBe(true);
        await component.guardarListaCDP();
        expect(postCdp).toHaveBeenCalledTimes(1);

        pendiente.next({ Data: { ...guardadoCrud(10, 28, 2500000) } });
        pendiente.complete();
        await primero;
        expect(component.guardando()).toBe(false);
      });

      it('si el POST falla, desbloquea y se puede reintentar', async () => {
        component.selectedCDP = [cdpFinanciera('28', '2500000')];
        const postCdp = jest
          .spyOn(crud(), 'postCdp')
          .mockReturnValueOnce(throwError(() => new Error('500')))
          .mockReturnValueOnce(of({ Data: guardadoCrud(10, 28, 2500000) }));

        await component.guardarListaCDP();
        expect(component.guardando()).toBe(false);
        await component.guardarListaCDP();
        expect(postCdp).toHaveBeenCalledTimes(2);
      });
    });

    it('el POST envía el valor a tomar de cada CDP (el diligenciado o, si no hay, el total)', async () => {
      component.selectedCDP = [cdpFinanciera('28', '2500000', 1200000.5), cdpFinanciera('29', '800000')];
      const postCdp = jest
        .spyOn(crud(), 'postCdp')
        .mockImplementation((cdp: CDPContratoCRUD) => of({ Data: { ...cdp, id: cdp.numero_cdp_id + 100 } }));
      const putCdp = jest.spyOn(crud(), 'putCdp');

      await component.guardarListaCDP();

      expect(postCdp).toHaveBeenCalledTimes(2);
      expect(postCdp.mock.calls[0][0]).toEqual({
        numero_cdp_id: 28,
        fecha_registro: expect.any(String),
        vigencia_cdp_id: 2026,
        contrato_general_id: { id: 31 },
        valor_a_tomar: 1200000.5,
      });
      expect((postCdp.mock.calls[1][0] as CDPContratoCRUD).valor_a_tomar).toBe(800000);
      expect(putCdp).not.toHaveBeenCalled();
    });

    it('al cargar un contrato guardado usa el valor a tomar del CRUD y lo pasa al servicio local de la minuta', async () => {
      jest.spyOn(crud(), 'getCdps').mockReturnValue(of({ Data: [guardadoCrud(10, 28, 1200000.5)] }));
      jest.spyOn(cdps(), 'get').mockReturnValue(of({ Status: 200, Data: [cdpFinanciera('28', '2500000')] }));

      component['cargarCDPsContrato'](31);
      await esperarPromesas();

      expect(cdps().get).toHaveBeenCalledWith('cdps?vigencia=2026&unidad_ejecutora=01&numero_disponibilidad=28');
      expect(component.selectedCDP[0].valor_a_tomar).toBe(1200000.5);
      expect(cdps().getLocalCDP()[0].valor_a_tomar).toBe(1200000.5);
      expect(component.form.get('valorAcumulado')?.value).toBe(1200000.5);
    });

    it('un CDP asociado al contrato se sigue mostrando aunque hoy esté anulado o agotado', async () => {
      jest
        .spyOn(crud(), 'getCdps')
        .mockReturnValue(of({ Data: [guardadoCrud(10, 28, 1200000), guardadoCrud(11, 29, 500000)] }));
      jest.spyOn(cdps(), 'get').mockImplementation((ruta: string) =>
        of({
          Status: 200,
          Data: [
            ruta.endsWith('=28')
              ? { ...cdpFinanciera('28', '2500000'), estadocdp: 'ANULADO' }
              : { ...cdpFinanciera('29', '800000'), estadocdp: 'AGOTADO' },
          ],
        })
      );

      component['cargarCDPsContrato'](31);
      await esperarPromesas();

      expect(component.selectedCDP.map((c) => c.numero_disponibilidad)).toEqual(['28', '29']);
      expect(component.cdpsSinAsociar()).toEqual([]);
    });

    it('al cargar un CDP con valor a tomar null conserva el total del CDP', async () => {
      jest.spyOn(crud(), 'getCdps').mockReturnValue(of({ Data: [guardadoCrud(10, 28, null)] }));
      jest.spyOn(cdps(), 'get').mockReturnValue(of({ Status: 200, Data: [cdpFinanciera('28', '2500000')] }));

      component['cargarCDPsContrato'](31);
      await esperarPromesas();

      expect(component.selectedCDP[0].valor_a_tomar).toBe(2500000);
      expect(cdps().getLocalCDP()[0].valor_a_tomar).toBe(2500000);
    });

    it('al guardar el paso hace PUT solo de los CDP guardados cuyo valor cambió, enviando solo valor_a_tomar', async () => {
      component.cdpsContrato = [guardadoCrud(10, 28, 2500000), guardadoCrud(11, 29, 1000000)];
      component.selectedCDP = [cdpFinanciera('28', '2500000', 2500000), cdpFinanciera('29', '1000000', 800000)];
      Object.defineProperty(component.form, 'valid', { get: () => true });
      component.ordenadorArgoId = 203;
      jest.spyOn(crud(), 'getOrdenadores').mockReturnValue(of({ Data: [{ id: 5 }] }));
      jest.spyOn(crud(), 'putOrdenadorContrato').mockReturnValue(of({ Data: { id: 5 } }));
      jest.spyOn(crud(), 'put').mockReturnValue(of({ Data: { id: 31 } }));
      const putCdp = jest
        .spyOn(crud(), 'putCdp')
        .mockReturnValue(of({ Success: true, Status: 200, Message: '', Data: guardadoCrud(11, 29, 800000) }));

      await component.guardarYContinuar();

      expect(putCdp).toHaveBeenCalledTimes(1);
      expect(putCdp).toHaveBeenCalledWith(11, { valor_a_tomar: 800000 });
      expect(component.cdpsContrato[1].valor_a_tomar).toBe(800000);

      putCdp.mockClear();
      await component.guardarYContinuar();
      expect(putCdp).not.toHaveBeenCalled();
    });

    describe('CDP elegido sin asociar al guardar el paso (#450, D17)', () => {
      const prepararGuardado = () => {
        Object.defineProperty(component.form, 'valid', { get: () => true });
        // Cargo elegido y ordenador vigente simulado, como en pantalla.
        jest
          .spyOn(TestBed.inject(OrdenadoresSupervisoresContratacionMidService), 'getOrdenadorActuales')
          .mockReturnValue(of({ Status: 200, Data: [{ id: '203', rol_id: '3', nombre_ordenador: 'Ordenador Prueba' }] }));
        component.form.get('ordenadorGasto')?.setValue(3);
        jest.spyOn(crud(), 'getOrdenadores').mockReturnValue(of({ Data: [{ id: 5 }] }));
        const putOrdenador = jest.spyOn(crud(), 'putOrdenadorContrato').mockReturnValue(of({ Data: { id: 5 } }));
        const put = jest.spyOn(crud(), 'put').mockReturnValue(of({ Data: { id: 31 } }));
        const postCdp = jest.spyOn(crud(), 'postCdp');
        const alertas = TestBed.inject(AlertService) as unknown as Record<string, jest.Mock>;
        const avanza = jest.fn();
        component.nextStep.subscribe(avanza);
        return { putOrdenador, put, postCdp, alertas, avanza };
      };

      it('no guarda, no dice que guardó ni avanza, y pide asociar o quitar el CDP', async () => {
        component.cdpsContrato = [];
        component.selectedCDP = [cdpFinanciera('328', '12000000')];
        const { putOrdenador, put, postCdp, alertas, avanza } = prepararGuardado();

        await component.guardarYContinuar();

        expect(put).not.toHaveBeenCalled();
        expect(putOrdenador).not.toHaveBeenCalled();
        expect(postCdp).not.toHaveBeenCalled();
        expect(alertas['showSuccessAlert']).not.toHaveBeenCalled();
        expect(avanza).not.toHaveBeenCalled();
        expect(alertas['showErrorAlert']).toHaveBeenCalledWith(expect.stringContaining('328'), 'CDP sin asociar');
        expect(alertas['showErrorAlert'].mock.calls[0][0]).toContain('Asociar CDP');
      });

      it('con uno asociado y otro no, tampoco guarda y nombra solo el que falta', async () => {
        component.cdpsContrato = [guardadoCrud(10, 28, 2500000)];
        component.selectedCDP = [cdpFinanciera('28', '2500000', 2500000), cdpFinanciera('329', '800000')];
        const { put, alertas, avanza } = prepararGuardado();

        await component.guardarYContinuar();

        expect(put).not.toHaveBeenCalled();
        expect(avanza).not.toHaveBeenCalled();
        const mensaje = alertas['showErrorAlert'].mock.calls[0][0] as string;
        expect(mensaje).toContain('329');
        expect(mensaje).not.toContain('28,');
      });

      it('después de «Asociar CDP» guarda y avanza', async () => {
        component.cdpsContrato = [];
        component.selectedCDP = [cdpFinanciera('328', '12000000')];
        const { put, alertas, avanza } = prepararGuardado();
        jest.spyOn(crud(), 'postCdp').mockReturnValue(of({ Data: guardadoCrud(9, 328, 12000000) }));

        await component.guardarListaCDP();
        alertas['showSuccessAlert'].mockClear();
        await component.guardarYContinuar();

        expect(put).toHaveBeenCalledTimes(1);
        expect(alertas['showSuccessAlert']).toHaveBeenCalledWith(
          'La información presupuestal se ha guardado correctamente',
          'Datos guardados'
        );
        expect(avanza).toHaveBeenCalledTimes(1);
      });

      it('si se quita el CDP de la tabla, guarda y avanza', async () => {
        component.cdpsContrato = [];
        const cdp = cdpFinanciera('328', '12000000');
        component.selectedCDP = [cdp];
        const { put, avanza } = prepararGuardado();

        await component.eliminarCDP(cdp);
        await component.guardarYContinuar();

        expect(put).toHaveBeenCalledTimes(1);
        expect(avanza).toHaveBeenCalledTimes(1);
      });

      it('si existe el mismo número de CDP en otra vigencia, también lo trata como sin asociar', async () => {
        component.cdpsContrato = [{ ...guardadoCrud(10, 328, 12000000), vigencia_cdp_id: 2024 }];
        component.selectedCDP = [{ ...cdpFinanciera('328', '12000000'), vigencia: '2025' }];
        const { put, alertas, avanza } = prepararGuardado();

        await component.guardarYContinuar();

        expect(put).not.toHaveBeenCalled();
        expect(avanza).not.toHaveBeenCalled();
        expect(alertas['showErrorAlert']).toHaveBeenCalledWith(expect.stringContaining('328'), 'CDP sin asociar');
      });
    });

    it('hace PUT del valor vigente cuando el CRUD lo tiene en null (contratos guardados antes de la columna)', async () => {
      component.cdpsContrato = [guardadoCrud(10, 28, null)];
      component.selectedCDP = [cdpFinanciera('28', '2500000', 2500000)];
      const putCdp = jest
        .spyOn(crud(), 'putCdp')
        .mockReturnValue(of({ Success: true, Status: 200, Message: '', Data: guardadoCrud(10, 28, 2500000) }));

      await component.guardarListaCDP();

      expect(putCdp).toHaveBeenCalledWith(10, { valor_a_tomar: 2500000 });
    });

    it('al borrar un CDP guardado y volver a agregarlo, lo registra con POST y no con PUT', async () => {
      component.cdpsContrato = [guardadoCrud(10, 28, 2500000)];
      const cdp = cdpFinanciera('28', '2500000', 2500000);
      component.selectedCDP = [cdp];
      const deleteCdp = jest.spyOn(crud(), 'deleteCdp').mockReturnValue(of({ Data: { id: 10 } }));
      const postCdp = jest
        .spyOn(crud(), 'postCdp')
        .mockImplementation((nuevo: CDPContratoCRUD) => of({ Data: { ...nuevo, id: 20 } }));
      const putCdp = jest.spyOn(crud(), 'putCdp');

      await component.eliminarCDP(cdp);

      expect(deleteCdp).toHaveBeenCalledWith(10);
      expect(component.cdpsContrato).toEqual([]);

      component.selectedCDP = [cdpFinanciera('28', '2500000', 1800000)];
      await component.guardarListaCDP();

      expect(postCdp).toHaveBeenCalledTimes(1);
      expect((postCdp.mock.calls[0][0] as CDPContratoCRUD).valor_a_tomar).toBe(1800000);
      expect(putCdp).not.toHaveBeenCalled();
      expect(component.cdpsContrato.map((c) => c.id)).toEqual([20]);
    });

    it('si el borrado en el CRUD falla, el CDP sigue contando como guardado', async () => {
      component.cdpsContrato = [guardadoCrud(10, 28, 2500000)];
      const cdp = cdpFinanciera('28', '2500000', 2500000);
      component.selectedCDP = [cdp];
      jest.spyOn(crud(), 'deleteCdp').mockReturnValue(throwError(() => ({ status: 500, message: 'Error' })));

      await component.eliminarCDP(cdp);

      expect(component.cdpsContrato.map((c) => c.id)).toEqual([10]);
      expect(component.selectedCDP).toHaveLength(1);
    });
  });

  describe('selectores simplificados y valores por defecto (#436)', () => {
    const parametrosCatalogo = {
      [122]: [
        { Id: 6634, Nombre: 'Pesos Colombianos', CodigoAbreviacion: 'COP' },
        { Id: 6635, Nombre: 'Dólar Americano', CodigoAbreviacion: 'USD' },
        { Id: 6636, Nombre: 'Euro', CodigoAbreviacion: 'EUR' },
        { Id: 6637, Nombre: 'Libra Esterlina', CodigoAbreviacion: 'GBP' },
      ],
      [123]: [
        { Id: 1, Nombre: '1 - Inversión' },
        { Id: 2, Nombre: '2 - Funcionamiento' },
        { Id: 3, Nombre: '3 - Operación Comercial' },
        { Id: 5, Nombre: '5 - Contratación derivada' },
      ],
      [124]: [
        { Id: 10, Nombre: 'Origen de Recursos', CodigoAbreviacion: '0' },
        { Id: 11, Nombre: '7 - Recursos Propios', CodigoAbreviacion: '7' },
      ],
      [125]: [
        { Id: 104, Nombre: '4 - Propio' },
        { Id: 105, Nombre: '5 - Unidad de Extensión' },
        { Id: 106, Nombre: '6 - Otros' },
      ],
      [126]: [
        { Id: 201, Nombre: '1 - Dotación' },
        { Id: 206, Nombre: '6 - Prestación de Servicios' },
      ],
    };

    const montarConCatalogo = async (unidadEjecutoraId: number | null, contrato?: Partial<ContratoGeneral>) => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        declarations: [PasoInfoPresupuestalComponent],
        providers: [
          {
            provide: ParametrosService,
            useValue: {
              getParametrosPorTipo: jest.fn().mockResolvedValue(parametrosCatalogo),
              getParametroPorPadreIdyTipoId: jest.fn().mockReturnValue([]),
            },
          },
          {
            provide: AlertService,
            useValue: {
              showErrorAlert: jest.fn().mockResolvedValue(true),
              showSuccessAlert: jest.fn().mockResolvedValue(true),
            },
          },
          {
            provide: OrdenadoresSupervisoresContratacionMidService,
            useValue: {
              getRolOrdenadores: jest.fn().mockReturnValue(of({ Status: 200, Data: [] })),
              getOrdenadorActuales: jest
                .fn()
                .mockReturnValue(of({ Status: 200, Data: [{ id: '203', nombre_ordenador: 'Ordenador Prueba' }] })),
            },
          },
          {
            provide: CdpsService,
            useValue: {
              getLocalCDP: jest.fn().mockReturnValue([]),
              updateLocalCDP: jest.fn(),
              get: jest.fn().mockReturnValue(of({ Status: 200, Data: [] })),
            },
          },
          {
            provide: ContratoGeneralCrudService,
            useValue: {
              getOrdenadores: jest.fn().mockReturnValue(of({ Data: [] })),
              getCdps: jest.fn().mockReturnValue(of({ Data: [] })),
              postOrdenadorContrato: jest.fn().mockReturnValue(of({ Data: { id: 8 } })),
              putOrdenadorContrato: jest.fn().mockReturnValue(of({ Data: { id: 8 } })),
              put: jest.fn().mockReturnValue(of({ Data: { id: 99 } })),
              postCdp: jest.fn(),
              putCdp: jest.fn(),
              deleteCdp: jest.fn(),
            },
          },
        ],
        schemas: [NO_ERRORS_SCHEMA],
      });
      const localFixture = TestBed.createComponent(PasoInfoPresupuestalComponent);
      const localComponent = localFixture.componentInstance;
      if (unidadEjecutoraId !== null) {
        localFixture.componentRef.setInput('unidadEjecutoraId', unidadEjecutoraId);
      }
      if (contrato) {
        localFixture.componentRef.setInput('contratoGeneral', contrato as ContratoGeneral);
      }
      localFixture.detectChanges();
      await localFixture.whenStable();
      await new Promise((r) => setTimeout(r));
      localFixture.detectChanges();
      return { localFixture, localComponent };
    };

    it('filtra monedas, tipos de gasto y origen de recursos; preselecciona tema gasto 6 y origen presupuesto según unidad', async () => {
      const { localFixture, localComponent } = await montarConCatalogo(6818);
      expect(localComponent.monedas.map((m) => m.CodigoAbreviacion)).toEqual(['COP', 'USD', 'EUR']);
      expect(localComponent.gastos.map((g) => g.Id)).toEqual([1, 2, 5]);
      expect(localComponent.origen_recursos.map((o) => o.Id)).toEqual([11]);
      expect(localComponent.origen_presupuestos.map((o) => o.Id)).toEqual([104]);
      expect(localComponent.form.getRawValue().origenPresupuesto).toBe(104);
      expect(localComponent.form.getRawValue().temaGasto).toBe(206);

      // Al cambiar a IDEXUD (6819), actualiza origen de presupuesto a 5 - Unidad de Extensión
      localFixture.componentRef.setInput('unidadEjecutoraId', 6819);
      localFixture.detectChanges();
      expect(localComponent.origen_presupuestos.map((o) => o.Id)).toEqual([105]);
      expect(localComponent.form.getRawValue().origenPresupuesto).toBe(105);
    });

    it('no borra los valores preseleccionados cuando contratoGeneral recarga con campos presupuestales nulos', async () => {
      const { localFixture, localComponent } = await montarConCatalogo(6818);
      expect(localComponent.form.getRawValue().origenPresupuesto).toBe(104);
      expect(localComponent.form.getRawValue().temaGasto).toBe(206);

      const crud = TestBed.inject(ContratoGeneralCrudService);
      jest.spyOn(crud, 'getOrdenadores').mockReturnValue(of({ Data: [] }));
      jest.spyOn(crud, 'getCdps').mockReturnValue(of({ Data: [] }));

      localFixture.componentRef.setInput('contratoGeneral', {
        id: 55,
        unidad_ejecutora_id: 6818,
      } as ContratoGeneral);
      localFixture.detectChanges();
      await localFixture.whenStable();

      expect(localComponent.form.getRawValue().origenPresupuesto).toBe(104);
      expect(localComponent.form.getRawValue().temaGasto).toBe(206);
    });

    it('retira medioPago y checkboxes de la vista, envía clausula_registro_presupuestal: true, omite medio_pago_id y lee origenPresupuesto deshabilitado', async () => {
      const { localFixture, localComponent } = await montarConCatalogo(6819, {
        id: 99,
        unidad_ejecutora_id: 6819,
      });

      expect(localComponent.form.get('medioPago')).toBeNull();
      expect(localComponent.form.get('clausulaRegistroPresupuestal')).toBeNull();
      expect(localComponent.form.get('reversarSaldos')).toBeNull();
      expect(localFixture.nativeElement.textContent).not.toContain('Medio de Pago');
      expect(localFixture.nativeElement.textContent).not.toContain('reversión automática de saldos');

      // Simular que SearchableSelect deshabilitó origenPresupuesto por tener una sola opción
      localComponent.form.get('origenPresupuesto')?.disable({ emitEvent: false });
      localComponent.form.patchValue({
        tipoMoneda: 6634,
        valorContrato: '1000000',
        ordenadorGasto: 3,
        nombreOrdenador: 'Ordenador Prueba',
        tipoGasto: 1,
        origenRecurso: 11,
        formaPago: '<p>Un solo pago</p>',
      });
      expect(localComponent.form.valid).toBe(true);

      const crud = TestBed.inject(ContratoGeneralCrudService);
      jest.spyOn(crud, 'getOrdenadores').mockReturnValue(of({ Data: [] }));
      jest.spyOn(crud, 'postOrdenadorContrato').mockReturnValue(of({ Data: { id: 8 } }));
      const putSpy = jest.spyOn(crud, 'put').mockReturnValue(of({ Data: { id: 99 } }));

      await localComponent.guardarYContinuar();

      expect(putSpy).toHaveBeenCalledTimes(1);
      const payload = putSpy.mock.calls[0][1] as Record<string, unknown>;
      expect(payload).toEqual(
        expect.objectContaining({
          origen_presupuesto_id: 105,
          tema_gasto_inversion_id: 206,
          clausula_registro_presupuestal: true,
        })
      );
      expect(payload).not.toHaveProperty('medio_pago_id');
    });

    it('al editar un contrato con valores ya no permitidos los descarta del formulario y no los vuelve a guardar', async () => {
      const { localComponent } = await montarConCatalogo(6818, {
        id: 120,
        unidad_ejecutora_id: 6818,
        tipo_moneda_id: 6637, // GBP (ya no permitida)
        tipo_gasto_id: 3, // Operación Comercial (ya no permitida)
        origen_recursos_id: 10, // Genérico (ya no permitido)
        origen_presupuesto_id: 106, // Otros (ya no permitido)
        valor_pesos: 1500000,
        modo_pago: 'Un solo pago',
      });

      const raw = localComponent.form.getRawValue();
      expect(raw.tipoMoneda).toBeNull();
      expect(raw.tipoGasto).toBeNull();
      expect(raw.origenRecurso).toBeNull();
      expect(raw.origenPresupuesto).toBe(104); // 4 - Propio de Rectoría
      expect(localComponent.form.valid).toBe(false);
    });

    describe('valor y tasa en moneda extranjera (#450)', () => {
      const base = {
        valorContrato: '1000000',
        ordenadorGasto: 3,
        nombreOrdenador: 'Ordenador Prueba',
        tipoGasto: 1,
        origenRecurso: 11,
        formaPago: '<p>Un solo pago</p>',
      };

      const guardar = async (localComponent: PasoInfoPresupuestalComponent) => {
        const crud = TestBed.inject(ContratoGeneralCrudService);
        const putSpy = jest.spyOn(crud, 'put').mockReturnValue(of({ Data: { id: 99 } }));
        await localComponent.guardarYContinuar();
        expect(putSpy).toHaveBeenCalledTimes(1);
        return putSpy.mock.calls[0][1] as Record<string, unknown>;
      };

      it('en dólares envía el valor y la tasa al CRUD', async () => {
        const { localComponent } = await montarConCatalogo(6818, { id: 99, unidad_ejecutora_id: 6818 });
        localComponent.form.patchValue({ ...base, tipoMoneda: 6635 });
        localComponent.form.patchValue({ monedaExtranjera: 12500, tasaCambio: 3950 });
        expect(localComponent.showCambioMonedaFields).toBe(true);
        expect(localComponent.form.valid).toBe(true);

        const payload = await guardar(localComponent);

        expect(payload).toEqual(
          expect.objectContaining({ tipo_moneda_id: 6635, valor_contrato_me: 12500, valor_tasa_cambio: 3950 })
        );
      });

      it('en dólares son obligatorios y mayores que cero', async () => {
        const { localComponent } = await montarConCatalogo(6818, { id: 99, unidad_ejecutora_id: 6818 });
        localComponent.form.patchValue({ ...base, tipoMoneda: 6635 });
        expect(localComponent.form.valid).toBe(false);

        localComponent.form.patchValue({ monedaExtranjera: 0, tasaCambio: 3950 });
        expect(localComponent.form.get('monedaExtranjera')?.hasError('mayorQueCero')).toBe(true);
        expect(localComponent.form.valid).toBe(false);

        localComponent.form.patchValue({ monedaExtranjera: 12500 });
        expect(localComponent.form.valid).toBe(true);
      });

      it('al volver a pesos no son obligatorios y se envían en null para vaciarlos en el CRUD', async () => {
        const { localComponent } = await montarConCatalogo(6818, {
          id: 99,
          unidad_ejecutora_id: 6818,
          tipo_moneda_id: 6635,
          valor_contrato_me: 12500,
          valor_tasa_cambio: 3950,
        });
        localComponent.form.patchValue({ ...base, tipoMoneda: 6634 });
        expect(localComponent.showCambioMonedaFields).toBe(false);
        expect(localComponent.form.valid).toBe(true);

        const payload = await guardar(localComponent);

        expect(payload).toHaveProperty('valor_contrato_me', null);
        expect(payload).toHaveProperty('valor_tasa_cambio', null);
      });

      it('al editar carga el valor y la tasa guardados', async () => {
        const { localComponent } = await montarConCatalogo(6818, {
          id: 99,
          unidad_ejecutora_id: 6818,
          tipo_moneda_id: 6635,
          valor_pesos: 49375000,
          valor_contrato_me: 12500,
          valor_tasa_cambio: 3950.25,
        });

        const raw = localComponent.form.getRawValue();
        expect(raw.tipoMoneda).toBe(6635);
        expect(localComponent.showCambioMonedaFields).toBe(true);
        expect(raw.monedaExtranjera).toBe(12500);
        expect(raw.tasaCambio).toBe(3950.25);
      });

      it('al editar un contrato en pesos no muestra ni exige los campos', async () => {
        const { localComponent } = await montarConCatalogo(6818, {
          id: 99,
          unidad_ejecutora_id: 6818,
          tipo_moneda_id: 6634,
          valor_pesos: 1000000,
        });

        expect(localComponent.showCambioMonedaFields).toBe(false);
        expect(localComponent.form.get('monedaExtranjera')?.disabled).toBe(true);
        expect(localComponent.form.get('tasaCambio')?.disabled).toBe(true);
      });
    });

    it('en modo visualización conserva los valores históricos aunque ya no estén en el catálogo filtrado', async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        declarations: [PasoInfoPresupuestalComponent],
        providers: [
          {
            provide: ParametrosService,
            useValue: {
              getParametrosPorTipo: jest.fn().mockResolvedValue(parametrosCatalogo),
              getParametroPorPadreIdyTipoId: jest.fn().mockReturnValue([]),
            },
          },
          {
            provide: AlertService,
            useValue: {
              showErrorAlert: jest.fn().mockResolvedValue(true),
              showSuccessAlert: jest.fn().mockResolvedValue(true),
            },
          },
          {
            provide: OrdenadoresSupervisoresContratacionMidService,
            useValue: {
              getRolOrdenadores: jest.fn().mockReturnValue(of({ Status: 200, Data: [] })),
              getOrdenadorActuales: jest.fn().mockReturnValue(of({ Status: 200, Data: [] })),
            },
          },
          {
            provide: CdpsService,
            useValue: {
              getLocalCDP: jest.fn().mockReturnValue([]),
              updateLocalCDP: jest.fn(),
              get: jest.fn().mockReturnValue(of({ Status: 200, Data: [] })),
            },
          },
          {
            provide: ContratoGeneralCrudService,
            useValue: {
              getOrdenadores: jest.fn().mockReturnValue(of({ Data: [] })),
              getCdps: jest.fn().mockReturnValue(of({ Data: [] })),
            },
          },
        ],
        schemas: [NO_ERRORS_SCHEMA],
      });
      const localFixture = TestBed.createComponent(PasoInfoPresupuestalComponent);
      const localComponent = localFixture.componentInstance;
      localFixture.componentRef.setInput('viewMode', true);
      localFixture.componentRef.setInput('unidadEjecutoraId', 6818);
      localFixture.componentRef.setInput('contratoGeneral', {
        id: 121,
        unidad_ejecutora_id: 6818,
        tipo_moneda_id: 6637,
        tipo_gasto_id: 3,
        origen_recursos_id: 10,
        origen_presupuesto_id: 106,
        valor_pesos: 1500000,
        modo_pago: 'Un solo pago',
      } as ContratoGeneral);
      localFixture.detectChanges();
      await localFixture.whenStable();
      await new Promise((r) => setTimeout(r));
      localFixture.detectChanges();

      const raw = localComponent.form.getRawValue();
      expect(raw.tipoMoneda).toBe(6637);
      expect(raw.tipoGasto).toBe(3);
      expect(raw.origenRecurso).toBe(10);
      expect(raw.origenPresupuesto).toBe(106);
    });
  });

  describe('ordenador del gasto: id del ordenador asignado y ordenador vigente del cargo', () => {
    const roles = [
      { id: '1', rol: 'RECTOR' },
      { id: '3', rol: 'VICERRECTOR ADMINISTRATIVO Y FINANCIERO' },
      { id: '5', rol: 'DIRECTOR CENTRO DE INVESTIGACIONES' },
    ];
    // Ordenadores ficticios de ordenador_supervisor_mid.
    const ordenadoresMid: Record<number, any> = {
      3: { id: '3', rol_id: '5', nombre_ordenador: 'Ordenador 2017', fecha_inicio: '2017-01-01+00:00', fecha_fin: '2017-06-26+00:00' },
      5: { id: '5', rol_id: '1', nombre_ordenador: 'Ordenador Llave Baja', fecha_inicio: '2025-01-01+00:00', fecha_fin: '2025-12-31+00:00' },
      203: { id: '203', rol_id: '3', nombre_ordenador: 'Ordenador Histórico', fecha_inicio: '2024-10-26+00:00', fecha_fin: '2026-12-31+00:00' },
    };
    let vigenteDelCargo: any;

    const montar = async (
      filaOrdenador: Record<string, unknown> | null,
      opciones: { vigente?: any; viewMode?: boolean; rolesFalla?: boolean; ordenadorPorId?: (id: number) => any } = {}
    ) => {
      vigenteDelCargo =
        'vigente' in opciones ? opciones.vigente : { id: '203', rol_id: '3', nombre_ordenador: 'Ordenador Vigente' };
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        declarations: [PasoInfoPresupuestalComponent],
        providers: [
          {
            provide: ParametrosService,
            useValue: {
              getParametrosPorTipo: jest.fn().mockResolvedValue({}),
              getParametroPorPadreIdyTipoId: jest.fn().mockReturnValue([]),
            },
          },
          {
            provide: AlertService,
            useValue: {
              showErrorAlert: jest.fn().mockResolvedValue(true),
              showSuccessAlert: jest.fn().mockResolvedValue(true),
            },
          },
          {
            provide: OrdenadoresSupervisoresContratacionMidService,
            useValue: {
              getRolOrdenadores: jest.fn().mockReturnValue(
                opciones.rolesFalla ? throwError(() => ({ status: 502 })) : of({ Status: 200, Data: roles })
              ),
              getOrdenadorActuales: jest.fn().mockImplementation(() =>
                vigenteDelCargo === 'error'
                  ? throwError(() => ({ status: 502 }))
                  : vigenteDelCargo
                    ? of({ Status: 200, Data: [vigenteDelCargo] })
                    : of({ Status: 404, Data: [] })
              ),
              getOrdenadorPorId: jest.fn().mockImplementation((id: number) =>
                opciones.ordenadorPorId
                  ? opciones.ordenadorPorId(id)
                  : ordenadoresMid[id]
                    ? of({ Status: 200, Data: ordenadoresMid[id] })
                    : throwError(() => ({ status: 404 }))
              ),
            },
          },
          {
            provide: CdpsService,
            useValue: {
              getLocalCDP: jest.fn().mockReturnValue([]),
              updateLocalCDP: jest.fn(),
              get: jest.fn().mockReturnValue(of({ Status: 200, Data: [] })),
            },
          },
          {
            provide: ContratoGeneralCrudService,
            useValue: {
              getOrdenadores: jest.fn().mockReturnValue(of({ Data: filaOrdenador ? [filaOrdenador] : [] })),
              getCdps: jest.fn().mockReturnValue(of({ Data: [] })),
              postOrdenadorContrato: jest.fn().mockReturnValue(of({ Data: { id: 8 } })),
              putOrdenadorContrato: jest.fn().mockReturnValue(of({ Data: { id: 6 } })),
              put: jest.fn().mockReturnValue(of({ Data: { id: 9 } })),
              putCdp: jest.fn(),
            },
          },
        ],
        schemas: [NO_ERRORS_SCHEMA],
      });
      const localFixture = TestBed.createComponent(PasoInfoPresupuestalComponent);
      const localComponent = localFixture.componentInstance;
      localFixture.componentRef.setInput('contratoGeneral', { id: 9, unidad_ejecutora_id: 6818 } as ContratoGeneral);
      if (opciones.viewMode) localFixture.componentRef.setInput('viewMode', true);
      localFixture.detectChanges();
      await localFixture.whenStable();
      for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r));
      localFixture.detectChanges();
      // La carga del ordenador es asíncrona.
      for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r));
      return {
        localFixture,
        localComponent,
        mid: TestBed.inject(OrdenadoresSupervisoresContratacionMidService) as unknown as Record<string, jest.Mock>,
        crud: TestBed.inject(ContratoGeneralCrudService) as unknown as Record<string, jest.Mock>,
        alertas: TestBed.inject(AlertService) as unknown as Record<string, jest.Mock>,
      };
    };

    const completar = (c: PasoInfoPresupuestalComponent) =>
      c.form.patchValue(
        { tipoMoneda: 6634, valorContrato: '1000000', tipoGasto: 1, origenRecurso: 11, formaPago: '<p>Pago</p>' },
        { emitEvent: false }
      );
    const forzarValido = (c: PasoInfoPresupuestalComponent) => Object.defineProperty(c.form, 'valid', { get: () => true });

    it('al elegir el cargo guarda en ordenador_argo_id la llave del ordenador vigente, no el id del rol', async () => {
      const { localComponent, crud } = await montar(null);
      localComponent.form.get('ordenadorGasto')?.setValue(3);
      expect(localComponent.form.getRawValue().nombreOrdenador).toBe('Ordenador Vigente');
      completar(localComponent);
      forzarValido(localComponent);

      await localComponent.guardarYContinuar();

      expect(crud['postOrdenadorContrato']).toHaveBeenCalledTimes(1);
      expect(crud['postOrdenadorContrato'].mock.calls[0][0]).toEqual(
        expect.objectContaining({ ordenador_argo_id: 203, contrato_general_id: { id: 9 } })
      );
    });

    const fila203 = { id: 6, ordenador_argo_id: 203, fecha_creacion: '2025-03-10T09:00:00Z' };
    const nuevo = { id: '250', rol_id: '3', nombre_ordenador: 'Ordenador Nuevo' };

    it('en edición, si el cargo sigue con el mismo ordenador, muestra el guardado sin aviso', async () => {
      const { localComponent, mid, crud } = await montar(fila203, { vigente: ordenadoresMid[203] });

      expect(mid['getOrdenadorPorId']).toHaveBeenCalledWith(203);
      expect(mid['getOrdenadorActuales']).toHaveBeenCalledWith(3);
      expect(localComponent.form.getRawValue().ordenadorGasto).toBe(3);
      expect(localComponent.form.getRawValue().nombreOrdenador).toBe('Ordenador Histórico');
      expect(localComponent.ordenadorCambio).toBe(false);
      expect(localComponent.ordenadorVigente).toBeNull();
      expect(crud['putOrdenadorContrato']).not.toHaveBeenCalled();
    });

    const aviso = (fixture: { nativeElement: HTMLElement; detectChanges: () => void }) => {
      fixture.detectChanges();
      return fixture.nativeElement.querySelector('.aviso-ordenador-vigente') as HTMLElement | null;
    };

    it('en edición, si el cargo tiene otro ordenador, conserva el guardado y avisa con el nombre del vigente', async () => {
      const { localFixture, localComponent, crud } = await montar(fila203, { vigente: nuevo });

      expect(localComponent.form.getRawValue().ordenadorGasto).toBe(3);
      expect(localComponent.form.getRawValue().nombreOrdenador).toBe('Ordenador Histórico');
      expect(localComponent.ordenadorArgoId).toBe(203);
      expect(localComponent.ordenadorVigente).toEqual({ id: 250, nombre: 'Ordenador Nuevo', fechaFin: null });
      expect(aviso(localFixture)?.textContent).toContain('Ordenador Nuevo');
      expect(aviso(localFixture)?.querySelector('button')?.textContent?.trim()).toBe('Actualizar');
      expect(crud['putOrdenadorContrato']).not.toHaveBeenCalled();

      completar(localComponent);
      forzarValido(localComponent);
      await localComponent.guardarYContinuar();
      expect(crud['putOrdenadorContrato']).toHaveBeenCalledWith(6, expect.objectContaining({ ordenador_argo_id: 203 }));
    });

    it('al pulsar «Actualizar» cambia al vigente en el formulario y lo guarda al guardar el paso', async () => {
      const { localFixture, localComponent, crud } = await montar(fila203, { vigente: nuevo });
      const boton = aviso(localFixture)?.querySelector('button');
      expect(boton).toBeTruthy();
      expect(localComponent.form.getRawValue().nombreOrdenador).toBe('Ordenador Histórico');

      boton!.click();

      expect(localComponent.form.getRawValue().nombreOrdenador).toBe('Ordenador Nuevo');
      expect(localComponent.ordenadorArgoId).toBe(250);
      expect(aviso(localFixture)).toBeNull();
      expect(crud['putOrdenadorContrato']).not.toHaveBeenCalled();

      completar(localComponent);
      forzarValido(localComponent);
      await localComponent.guardarYContinuar();
      expect(crud['putOrdenadorContrato']).toHaveBeenCalledWith(6, expect.objectContaining({ ordenador_argo_id: 250 }));
    });

    it('muestra la etiqueta roja de fecha fin del ordenador al cargarlo (#456)', async () => {
      const conFecha = {
        ...fila203,
      };
      vigenteDelCargo = {
        id: '250',
        rol_id: '3',
        nombre_ordenador: 'Ordenador Con Fecha',
        fecha_inicio: '2026-01-01',
        fecha_fin: '2027-06-30',
      };
      const { localFixture, localComponent } = await montar(conFecha, { vigente: vigenteDelCargo });
      localComponent.actualizarOrdenador();
      localFixture.detectChanges();
      const label = localFixture.nativeElement.querySelector('.label-vigencia-roja') as HTMLElement | null;
      expect(label?.textContent).toContain('30/06/2027');
    });

    it('en consulta muestra el ordenador guardado aunque el cargo tenga otro', async () => {
      const { localFixture, localComponent, mid } = await montar(fila203, { vigente: nuevo, viewMode: true });

      expect(localComponent.form.getRawValue().nombreOrdenador).toBe('Ordenador Histórico');
      expect(mid['getOrdenadorActuales']).not.toHaveBeenCalled();
      expect(localComponent.ordenadorCambio).toBe(false);
      expect(localComponent.ordenadorVigente).toBeNull();
      expect(aviso(localFixture)).toBeNull();
    });

    it('si falla la consulta del vigente, conserva el ordenador guardado', async () => {
      const { localFixture, localComponent, crud } = await montar(fila203, { vigente: 'error' });

      expect(localComponent.form.getRawValue().nombreOrdenador).toBe('Ordenador Histórico');
      expect(localComponent.ordenadorCambio).toBe(false);
      expect(aviso(localFixture)).toBeNull();

      completar(localComponent);
      forzarValido(localComponent);
      await localComponent.guardarYContinuar();
      expect(crud['putOrdenadorContrato']).toHaveBeenCalledWith(6, expect.objectContaining({ ordenador_argo_id: 203 }));
    });

    it('si el usuario cambia el cargo, guarda el id del ordenador vigente del nuevo cargo', async () => {
      const { localFixture, localComponent, crud } = await montar(fila203, { vigente: nuevo });
      expect(aviso(localFixture)).not.toBeNull();
      vigenteDelCargo = { id: '17', rol_id: '1', nombre_ordenador: 'Ordenador Rector' };
      localComponent.form.get('ordenadorGasto')?.setValue(1);
      expect(localComponent.form.getRawValue().nombreOrdenador).toBe('Ordenador Rector');
      expect(aviso(localFixture)).toBeNull();
      completar(localComponent);
      forzarValido(localComponent);

      await localComponent.guardarYContinuar();
      expect(crud['putOrdenadorContrato']).toHaveBeenCalledWith(6, expect.objectContaining({ ordenador_argo_id: 17 }));
    });

    it('un id que no era de un ordenador vigente al registrar y coincide con un cargo se toma como el cargo', async () => {
      const { localComponent, crud } = await montar({ id: 6, ordenador_argo_id: 3, fecha_creacion: '2026-12-22T17:00:00Z' });

      expect(localComponent.form.getRawValue().ordenadorGasto).toBe(3);
      expect(localComponent.form.getRawValue().nombreOrdenador).toBe('Ordenador Vigente');
      expect(localComponent.form.getRawValue().nombreOrdenador).not.toBe('Ordenador 2017');
      expect(localComponent.ordenadorCambio).toBe(true);
      expect(localComponent.ordenadorPorCargoLegado).toBe(true);
      expect(crud['putOrdenadorContrato']).not.toHaveBeenCalled();

      completar(localComponent);
      forzarValido(localComponent);
      await localComponent.guardarYContinuar();
      expect(crud['putOrdenadorContrato']).toHaveBeenCalledWith(6, expect.objectContaining({ ordenador_argo_id: 203 }));
    });

    it('un id que coincide con un cargo es del ordenador si este estaba vigente al registrar', async () => {
      const { localComponent } = await montar(
        { id: 6, ordenador_argo_id: 5, fecha_creacion: '2025-06-01T08:00:00Z' },
        { vigente: ordenadoresMid[5] }
      );
      expect(localComponent.form.getRawValue().ordenadorGasto).toBe(1);
      expect(localComponent.form.getRawValue().nombreOrdenador).toBe('Ordenador Llave Baja');
      expect(localComponent.ordenadorCambio).toBe(false);
    });

    it('si no se puede obtener la llave del ordenador, no guarda nada y avisa', async () => {
      const { localComponent, crud, alertas } = await montar(null);
      localComponent.form.get('ordenadorGasto')?.setValue(3, { emitEvent: false });
      vigenteDelCargo = null;
      completar(localComponent);
      forzarValido(localComponent);

      await localComponent.guardarYContinuar();

      expect(crud['postOrdenadorContrato']).not.toHaveBeenCalled();
      expect(crud['put']).not.toHaveBeenCalled();
      expect(alertas['showErrorAlert']).toHaveBeenCalledWith(expect.stringContaining('ordenador del gasto'), 'Ordenador del gasto');
      expect(alertas['showSuccessAlert']).not.toHaveBeenCalled();
    });

    it('si falla la carga de roles y el ordenador no estaba vigente al registrar, no lo confunde con un ordenador antiguo', async () => {
      const { localComponent } = await montar(
        { id: 6, ordenador_argo_id: 3, fecha_creacion: '2026-12-22T17:00:00Z' },
        { rolesFalla: true }
      );

      expect(localComponent.form.getRawValue().ordenadorGasto).toBeNull();
      expect(localComponent.form.getRawValue().nombreOrdenador).not.toBe('Ordenador 2017');
      expect(localComponent.ordenadorArgoId).toBeNull();
    });

    it('si el usuario cambia el cargo mientras carga el ordenador guardado, la respuesta tardía no lo sobreescribe', async () => {
      let resolver!: (valor: any) => void;
      const pendiente = new Promise<any>((resolve) => (resolver = resolve));
      const { localComponent } = await montar(fila203, {
        vigente: ordenadoresMid[203],
        ordenadorPorId: () => pendiente,
      });

      vigenteDelCargo = { id: '17', rol_id: '1', nombre_ordenador: 'Ordenador Rector' };
      localComponent.form.get('ordenadorGasto')?.setValue(1);
      expect(localComponent.form.getRawValue().nombreOrdenador).toBe('Ordenador Rector');

      resolver({ Status: 200, Data: ordenadoresMid[203] });
      for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r));

      expect(localComponent.form.getRawValue().ordenadorGasto).toBe(1);
      expect(localComponent.form.getRawValue().nombreOrdenador).toBe('Ordenador Rector');
      expect(localComponent.ordenadorArgoId).toBe(17);
    });
  });
});

describe('PasoInfoPresupuestalComponent — CDP elegidos sin asociar en la tabla', () => {
  let component: PasoInfoPresupuestalComponent;
  let fixture: ComponentFixture<PasoInfoPresupuestalComponent>;

  const cdp = (numero: string, vigencia: string, valor: number): CDP =>
    ({
      numero_disponibilidad: numero,
      vigencia,
      numero_necesidad: '1',
      valor_contratacion: String(valor),
      valor_a_tomar: valor,
      estadocdp: 'VIGENTE',
    }) as unknown as CDP;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MatTableModule],
      declarations: [PasoInfoPresupuestalComponent],
      providers: [
        {
          provide: ParametrosService,
          useValue: {
            getParametrosPorTipo: jest.fn().mockResolvedValue({}),
            getParametroPorPadreIdyTipoId: jest.fn().mockReturnValue([]),
          },
        },
        {
          provide: AlertService,
          useValue: {
            showErrorAlert: jest.fn().mockResolvedValue(true),
            showSuccessAlert: jest.fn().mockResolvedValue(true),
          },
        },
        { provide: VigenciaService, useValue: { vigencias: jest.fn().mockReturnValue(of(['2026', '2024'])) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PasoInfoPresupuestalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    component.cdpConstructorTabla = [
      { columnDef: 'numero', header: 'Número de Disponibilidad', cell: (e: CDP) => e.numero_disponibilidad },
      { columnDef: 'estado', header: 'Estado', cell: () => '' },
    ] as any;
    component.tablaCdpColumnas = ['numero', 'estado'];
    component.cdpsContrato = [{ id: 1, numero_cdp_id: 328, vigencia_cdp_id: 2024 } as unknown as CDPContratoCRUD];
    component.selectedCDP = [cdp('328', '2024', 12000000), cdp('1455', '2026', 5800000)];
    component.form.get('valorContrato')?.setValue('12000000');
    component.isLoading = false;
    fixture.detectChanges();
  });

  const texto = () => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

  it('«CDP vinculados» cuenta solo los asociados', () => {
    expect(component.cdpsAsociados.map((c) => c.numero_disponibilidad)).toEqual(['328']);
    expect(texto()).toContain('1 CDP VINCULADOS');
  });

  it('el total acumulado y el porcentaje de cobertura cuentan solo los asociados', () => {
    expect(component.valorTotalAcumulado).toBe(12000000);
    expect(component.porcentajeCobertura).toBe('100.0');
    expect(component.coberturaSuficiente).toBe(true);
    expect(texto()).toContain('Cobertura Presupuestal Suficiente (100.0%)');
  });

  it('la fila del CDP sin asociar se distingue de la asociada', () => {
    const filas = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tr.mat-mdc-row'));
    expect(filas).toHaveLength(2);
    const [asociada, sinAsociar] = filas;
    expect(asociada.textContent).toContain('328');
    expect(asociada.classList).not.toContain('fila-sin-asociar');
    expect(asociada.textContent).toContain('Aprobado');
    expect(sinAsociar.textContent).toContain('1455');
    expect(sinAsociar.classList).toContain('fila-sin-asociar');
    expect(sinAsociar.textContent).toContain('Sin asociar');
    expect(sinAsociar.textContent).not.toContain('Aprobado');
  });

  it('al asociarlo pasa a contarse y deja de marcarse', () => {
    component.cdpsContrato = [
      ...component.cdpsContrato,
      { id: 2, numero_cdp_id: 1455, vigencia_cdp_id: 2026 } as unknown as CDPContratoCRUD,
    ];
    fixture.detectChanges();

    expect(texto()).toContain('2 CDP VINCULADOS');
    expect(component.valorTotalAcumulado).toBe(17800000);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tr.fila-sin-asociar')).toHaveLength(0);
  });
});
