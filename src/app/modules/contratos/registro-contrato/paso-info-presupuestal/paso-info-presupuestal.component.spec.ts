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
                .mockReturnValue(of({ Status: 200, Data: [{ nombre_ordenador: 'Ordenador Prueba' }] })),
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
});
