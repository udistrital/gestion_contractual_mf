import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AmparoContratoComponent } from './amparo-contrato.component';
import {
  PolizasService,
  TIPO_DOCUMENTO_ACTA_SIN_CONFIGURAR,
} from 'src/app/services/polizas.service';
import { ParametrosService } from 'src/app/services/parametros.service';
import { AlertService } from 'src/app/services/alert.service';
import * as visorPdf from 'src/app/utils/visor-pdf';
import {
  commonPolizasTestImports,
  commonPolizasTestSchemas,
  mockMatSnackBar,
} from 'src/app/testing/angular-testbed.helpers';

describe('AmparoContratoComponent', () => {
  let component: AmparoContratoComponent;
  let fixture: ComponentFixture<AmparoContratoComponent>;
  let polizasService: jest.Mocked<Partial<PolizasService>>;
  let parametrosService: jest.Mocked<Partial<ParametrosService>>;
  let alertService: jest.Mocked<Partial<AlertService>>;
  let snackBar: ReturnType<typeof mockMatSnackBar>;

  const amparoBase = {
    id: 1,
    descripcion: 'Cumplimiento del contrato',
    tipo_valor_amparo_id: 1,
    suficiencia: '10',
    poliza_id: null,
    valor: null,
    fecha_inicio: null,
    fecha_fin: null,
    amparo: 'Cumplimiento',
  };

  beforeEach(async () => {
    polizasService = {
      getAmparosContratoMid: jest.fn().mockReturnValue(of({ Data: [] })),
      putAmparo: jest.fn().mockReturnValue(of({ Success: true })),
      getActaAprobacionPoliza: jest
        .fn()
        .mockReturnValue(of({ Success: true, Status: 200, Data: 'QUNUQQ==' })),
      subirActa: jest
        .fn()
        .mockReturnValue(
          of({ Status: '200', res: { Id: 10, Enlace: 'enlace-nuxeo' } })
        ),
      registrarDocumentoActa: jest.fn().mockReturnValue(of({ Success: true })),
      tipoDocumentoActa: jest.fn().mockReturnValue(4321),
    };
    parametrosService = {
      get: jest.fn().mockReturnValue(of({ Data: [] })),
    };
    // El registro pide confirmación porque además guarda el acta de aprobación
    alertService = {
      showConfirmAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
    };
    snackBar = mockMatSnackBar();

    await TestBed.configureTestingModule({
      declarations: [AmparoContratoComponent],
      imports: [...commonPolizasTestImports],
      schemas: [...commonPolizasTestSchemas],
      providers: [
        { provide: PolizasService, useValue: polizasService },
        { provide: ParametrosService, useValue: parametrosService },
        { provide: AlertService, useValue: alertService },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AmparoContratoComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('carga de amparos', () => {
    it('separa vinculados/disponibles cuando polizaId ya está seteado', () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({
          Data: [
            { ...amparoBase, id: 1, poliza_id: 99 },
            { ...amparoBase, id: 2, poliza_id: null },
          ],
        })
      );

      component.polizaId = 99;
      component.contratoId = '5';

      expect(component.amparosDisponibles).toEqual([
        expect.objectContaining({ id: 2 }),
      ]);
      expect(component.amparosFormArray.length).toBe(1);
      expect(component.amparosFormArray.at(0).get('id')?.value).toBe(1);
    });

    it('precarga las fechas de un amparo con el mismo día guardado en el CRUD', () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({
          Data: [
            { ...amparoBase, id: 1, poliza_id: 99, fecha_inicio: '2026-01-01', fecha_fin: '2026-12-31' },
          ],
        })
      );

      component.polizaId = 99;
      component.contratoId = '5';

      const amparo = component.amparosFormArray.at(0);
      expect(amparo.get('fecha_inicio')?.value.getDate()).toBe(1);
      expect(amparo.get('fecha_inicio')?.value.getFullYear()).toBe(2026);
      expect(amparo.get('fecha_fin')?.value.getDate()).toBe(31);
    });

    it('sin polizaId todos los amparos quedan disponibles y la tabla vacía', () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({
          Data: [
            { ...amparoBase, id: 1, poliza_id: 5 },
            { ...amparoBase, id: 2, poliza_id: null },
          ],
        })
      );

      component.contratoId = '5';

      expect(component.amparosDisponibles.length).toBe(2);
      expect(component.amparosFormArray.length).toBe(0);
    });

    it('ngOnChanges re-separa al cambiar polizaId (no primer cambio) sin recargar HTTP', () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({
          Data: [{ ...amparoBase, id: 1, poliza_id: 42 }],
        })
      );
      component.contratoId = '5';
      expect(component.amparosFormArray.length).toBe(0);
      (polizasService.getAmparosContratoMid as jest.Mock).mockClear();

      component.polizaId = 42;
      component.ngOnChanges({
        polizaId: {
          previousValue: null,
          currentValue: 42,
          firstChange: false,
          isFirstChange: () => false,
        },
      });

      expect(component.amparosFormArray.length).toBe(1);
      expect(polizasService.getAmparosContratoMid).not.toHaveBeenCalled();
    });

    it('agrega/quita amparos entre disponibles y el FormArray', () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [{ ...amparoBase, id: 1, poliza_id: null }] })
      );
      component.contratoId = '5';

      component.form.get('amparoSeleccionado')?.setValue(1);
      component.addAmparo();

      expect(component.amparosDisponibles.length).toBe(0);
      expect(component.amparosFormArray.length).toBe(1);

      component.removeAmparo(0);

      expect(component.amparosDisponibles.length).toBe(1);
      expect(component.amparosFormArray.length).toBe(0);
    });

    it('etiqueta tipo_valor_amparo_id 1 como SMLV y 2 como Porcentaje al agregar', () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({
          Data: [
            { ...amparoBase, id: 1, tipo_valor_amparo_id: 1, poliza_id: 1 },
            { ...amparoBase, id: 2, tipo_valor_amparo_id: 2, poliza_id: 1 },
          ],
        })
      );
      component.polizaId = 1;
      component.contratoId = '5';

      expect(component.amparosFormArray.at(0).get('tipo_valor_amparo')?.value).toBe(
        'SMLV'
      );
      expect(component.amparosFormArray.at(1).get('tipo_valor_amparo')?.value).toBe(
        'Porcentaje'
      );
    });

    /** Texto de las columnas Tipo y Suficiencia de cada fila de la tabla. */
    const filasDeLaTabla = () => {
      fixture.detectChanges();
      const filas: HTMLElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('tr.mat-mdc-row')
      );
      return filas.map((fila) => ({
        tipo: fila
          .querySelector('.mat-column-tipo_valor_amparo')
          ?.textContent?.trim(),
        suficiencia: fila
          .querySelector('.mat-column-suficiencia')
          ?.textContent?.trim(),
      }));
    };

    it('la tabla muestra SMLV o Porcentaje según el tipo de cada amparo', () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({
          Data: [
            { ...amparoBase, id: 1, tipo_valor_amparo_id: 1, suficiencia: 200, poliza_id: 1 },
            { ...amparoBase, id: 2, tipo_valor_amparo_id: 2, suficiencia: 10, poliza_id: 1 },
          ],
        })
      );
      component.polizaId = 1;
      component.contratoId = '5';

      expect(filasDeLaTabla()).toEqual([
        { tipo: 'SMLV', suficiencia: '200 SMLV' },
        { tipo: 'Porcentaje', suficiencia: '10%' },
      ]);
    });

    it('un amparo SMLV que se quita y se vuelve a agregar sigue como SMLV', () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({
          Data: [
            { ...amparoBase, id: 1, tipo_valor_amparo_id: 1, suficiencia: 200, poliza_id: 1 },
          ],
        })
      );
      component.polizaId = 1;
      component.contratoId = '5';

      component.removeAmparo(0);
      component.form.get('amparoSeleccionado')?.setValue(1);
      component.addAmparo();

      expect(component.amparosFormArray.at(0).get('tipo_valor_amparo')?.value).toBe(
        'SMLV'
      );
      expect(filasDeLaTabla()).toEqual([
        { tipo: 'SMLV', suficiencia: '200 SMLV' },
      ]);
    });

    it('loadAmparos: Data vacío muestra mensaje NO_AMPAROS', () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [] })
      );

      component.contratoId = '5';

      expect(snackBar.open).toHaveBeenCalledWith(
        expect.stringContaining('No se encontraron amparos'),
        'Cerrar',
        expect.anything()
      );
    });

    it('loadAmparos: error 404/400 muestra el mismo mensaje de "completa el paso"', () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        throwError(() => ({ status: 404 }))
      );

      component.contratoId = '5';

      expect(snackBar.open).toHaveBeenCalledWith(
        expect.stringContaining('completa ese paso'),
        'Cerrar',
        expect.anything()
      );
    });

    it('loadAmparos: error genérico muestra mensaje distinto', () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        throwError(() => ({ status: 500 }))
      );

      component.contratoId = '5';

      expect(snackBar.open).toHaveBeenCalledWith(
        'Error al cargar los amparos del contrato',
        'Cerrar',
        expect.anything()
      );
    });
  });

  describe('registrarAmparos', () => {
    it('sin polizaId no llama al service y muestra error', async () => {
      component.polizaId = null;

      await component.registrarAmparos();

      expect(polizasService.putAmparo).not.toHaveBeenCalled();
      expect(snackBar.open).toHaveBeenCalledWith(
        'Primero guarde los datos básicos de la póliza',
        'Cerrar',
        expect.anything()
      );
    });

    it('formulario inválido marca todo como touched y no llama al service', async () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [{ ...amparoBase, id: 1, poliza_id: 1, valor: null }] })
      );
      component.polizaId = 1;
      component.contratoId = '5';
      component.amparosFormArray.at(0).patchValue({ valor: '' });

      await component.registrarAmparos();

      expect(polizasService.putAmparo).not.toHaveBeenCalled();
    });

    it('vincula filas con fecha_fin (no fecha_final) y desvincula las quitadas', async () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({
          Data: [
            { ...amparoBase, id: 1, poliza_id: 1 },
            { ...amparoBase, id: 2, poliza_id: 1 },
          ],
        })
      );
      component.polizaId = 1;
      component.contratoId = '5';

      component.amparosFormArray.at(0).patchValue({
        valor: '100',
        fecha_inicio: new Date('2026-01-01'),
        fecha_fin: new Date('2026-12-31'),
      });
      component.removeAmparo(1);

      await component.registrarAmparos();

      expect(polizasService.putAmparo).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          poliza_id: 1,
          valor: 100,
          fecha_inicio: expect.any(String),
          fecha_fin: expect.any(String),
        }),
        'todos'
      );
      expect(polizasService.putAmparo).toHaveBeenCalledWith(2, { poliza_id: null }, 'todos');
    });

    it('éxito muestra mensaje info y recarga; error muestra mensaje de error', async () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [{ ...amparoBase, id: 1, poliza_id: 1 }] })
      );
      component.polizaId = 1;
      component.contratoId = '5';
      component.amparosFormArray.at(0).patchValue({
        valor: '100',
        fecha_inicio: new Date(),
        fecha_fin: new Date(),
      });

      await component.registrarAmparos();

      expect(snackBar.open).toHaveBeenCalledWith(
        'Amparos registrados correctamente para la póliza',
        'Cerrar',
        expect.anything()
      );
      expect(component.isRegistrando).toBe(false);
    });

    it('error en putAmparo muestra mensaje de error y limpia isRegistrando', async () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [{ ...amparoBase, id: 1, poliza_id: 1 }] })
      );
      component.polizaId = 1;
      component.contratoId = '5';
      component.amparosFormArray.at(0).patchValue({
        valor: '100',
        fecha_inicio: new Date(),
        fecha_fin: new Date(),
      });
      (polizasService.putAmparo as jest.Mock).mockReturnValue(
        throwError(() => new Error('boom'))
      );

      await component.registrarAmparos();

      expect(snackBar.open).toHaveBeenCalledWith(
        expect.stringContaining('No se pudo registrar el amparo "Cumplimiento": boom.'),
        'Cerrar',
        expect.anything()
      );
      expect(component.isRegistrando).toBe(false);
    });

    it('cancelar la confirmación no registra amparos ni genera el acta', async () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [{ ...amparoBase, id: 1, poliza_id: 1 }] })
      );
      component.polizaId = 1;
      component.contratoId = '5';
      component.amparosFormArray.at(0).patchValue({
        valor: '100',
        fecha_inicio: new Date(),
        fecha_fin: new Date(),
      });
      (alertService.showConfirmAlert as jest.Mock).mockResolvedValue({
        isConfirmed: false,
      });

      await component.registrarAmparos();

      expect(alertService.showConfirmAlert).toHaveBeenCalled();
      expect(polizasService.putAmparo).not.toHaveBeenCalled();
      expect(polizasService.getActaAprobacionPoliza).not.toHaveBeenCalled();
      expect(component.isRegistrando).toBe(false);
    });

    it('genera el acta, la sube al gestor documental y la registra en la póliza', async () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [{ ...amparoBase, id: 1, poliza_id: 1 }] })
      );
      component.polizaId = 1;
      component.contratoId = '5';
      component.amparosFormArray.at(0).patchValue({
        valor: '100',
        fecha_inicio: new Date(),
        fecha_fin: new Date(),
      });

      await component.registrarAmparos();

      expect(polizasService.getActaAprobacionPoliza).toHaveBeenCalledWith(5, 1);
      expect(polizasService.subirActa).toHaveBeenCalledWith(5, 'QUNUQQ==');
      expect(polizasService.registrarDocumentoActa).toHaveBeenCalledWith(
        1,
        10,
        'enlace-nuxeo'
      );
      expect(snackBar.open).toHaveBeenCalledWith(
        'Póliza registrada y acta de aprobación guardada',
        'Cerrar',
        expect.anything()
      );
    });

    it('si falla la subida al gestor documental avisa que los amparos sí quedaron registrados', async () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [{ ...amparoBase, id: 1, poliza_id: 1 }] })
      );
      component.polizaId = 1;
      component.contratoId = '5';
      component.amparosFormArray.at(0).patchValue({
        valor: '100',
        fecha_inicio: new Date(),
        fecha_fin: new Date(),
      });
      (polizasService.subirActa as jest.Mock).mockReturnValue(
        of({ Status: '500' })
      );

      await component.registrarAmparos();

      expect(polizasService.registrarDocumentoActa).not.toHaveBeenCalled();
      expect(snackBar.open).toHaveBeenCalledWith(
        'Amparos registrados, pero no se pudo guardar el acta en el gestor documental',
        'Cerrar',
        expect.anything()
      );
    });

    it('sin tipo de documento del acta registra los amparos y no genera, sube ni registra el acta', async () => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [{ ...amparoBase, id: 1, poliza_id: 1 }] })
      );
      (polizasService.tipoDocumentoActa as jest.Mock).mockReturnValue(null);
      component.polizaId = 1;
      component.contratoId = '5';
      component.amparosFormArray.at(0).patchValue({
        valor: '100',
        fecha_inicio: new Date(),
        fecha_fin: new Date(),
      });

      await component.registrarAmparos();

      expect(polizasService.putAmparo).toHaveBeenCalled();
      expect(polizasService.getActaAprobacionPoliza).not.toHaveBeenCalled();
      expect(polizasService.subirActa).not.toHaveBeenCalled();
      expect(polizasService.registrarDocumentoActa).not.toHaveBeenCalled();
      expect(snackBar.open).toHaveBeenCalledWith(
        `Amparos registrados, pero no se guardó el acta de aprobación: ${TIPO_DOCUMENTO_ACTA_SIN_CONFIGURAR}`,
        'Cerrar',
        expect.anything()
      );
    });
  });

  describe('flujo del acta en Rectoría (#447)', () => {
    function prepararRegistro() {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [{ ...amparoBase, id: 1, poliza_id: 1 }] })
      );
      component.polizaId = 1;
      component.contratoId = '5';
      component.amparosFormArray.at(0).patchValue({
        valor: '100',
        fecha_inicio: new Date(),
        fecha_fin: new Date(),
      });
    }

    it('"Registrar" guarda los amparos pero ya no genera, sube ni asocia el acta sin firmar', async () => {
      component.conFlujoActa = true;
      prepararRegistro();
      const emitidos: unknown[] = [];
      component.amparosRegistrados.subscribe((v) => emitidos.push(v));

      await component.registrarAmparos();

      expect(alertService.showConfirmAlert).toHaveBeenCalledWith(
        expect.stringContaining('fírmela y cárguela'),
        '¿Registrar los amparos?'
      );
      expect(polizasService.putAmparo).toHaveBeenCalled();
      expect(polizasService.getActaAprobacionPoliza).not.toHaveBeenCalled();
      expect(polizasService.subirActa).not.toHaveBeenCalled();
      expect(polizasService.registrarDocumentoActa).not.toHaveBeenCalled();
      expect(emitidos).toHaveLength(1);
    });

    it('IDEXUD (sin flujo) sigue generando y guardando el acta como hoy', async () => {
      component.conFlujoActa = false;
      prepararRegistro();

      await component.registrarAmparos();

      expect(polizasService.subirActa).toHaveBeenCalled();
      expect(polizasService.registrarDocumentoActa).toHaveBeenCalled();
    });

    it('solo lectura: no agrega, no quita ni registra amparos y deshabilita el formulario', async () => {
      prepararRegistro();
      component.editable = false;
      component.ngOnChanges({
        editable: { currentValue: false, previousValue: true, firstChange: false, isFirstChange: () => false },
      });
      const filas = component.amparosFormArray.length;

      component.removeAmparo(0);
      component.addAmparo();
      await component.registrarAmparos();

      expect(component.form.disabled).toBe(true);
      expect(component.amparosFormArray.length).toBe(filas);
      expect(polizasService.putAmparo).not.toHaveBeenCalled();
      expect(alertService.showConfirmAlert).not.toHaveBeenCalled();
    });

    describe('falla a mitad de varios amparos', () => {
      function prepararDos() {
        (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
          of({
            Data: [
              { ...amparoBase, id: 1, poliza_id: 1, amparo: 'Cumplimiento' },
              { ...amparoBase, id: 2, poliza_id: 1, amparo: 'Calidad del servicio' },
              { ...amparoBase, id: 3, poliza_id: 1, amparo: 'Salarios' },
            ],
          })
        );
        component.conFlujoActa = true;
        component.polizaId = 1;
        component.contratoId = '5';
        [0, 1, 2].forEach((i) =>
          component.amparosFormArray.at(i).patchValue({
            valor: '100',
            fecha_inicio: new Date(),
            fecha_fin: new Date(),
          })
        );
      }

      it('dice cuántos quedaron guardados, cuál falló y por qué; conserva las filas para reintentar', async () => {
        prepararDos();
        (polizasService.putAmparo as jest.Mock)
          .mockReturnValueOnce(of({ Success: true }))
          .mockReturnValueOnce(
            throwError(() => ({
              status: 502,
              details: { Message: 'No se pudo consultar el estado de la póliza' },
            }))
          );
        const emitidos: unknown[] = [];
        component.amparosRegistrados.subscribe((v) => emitidos.push(v));
        const cargas = (polizasService.getAmparosContratoMid as jest.Mock).mock.calls.length;

        await component.registrarAmparos();

        expect(polizasService.putAmparo).toHaveBeenCalledTimes(2);
        const mensaje = snackBar.open.mock.calls.at(-1)[0];
        expect(mensaje).toContain('Calidad del servicio');
        expect(mensaje).toContain('No se pudo consultar el estado de la póliza');
        expect(mensaje).toContain('1 de 3');
        expect(mensaje).toContain('no se duplican');
        expect(mensaje).not.toMatch(/\.\./);
        expect((polizasService.getAmparosContratoMid as jest.Mock).mock.calls.length).toBe(cargas);
        expect(component.amparosFormArray.length).toBe(3);
        expect(component.amparosFormArray.at(1).get('valor')?.value).toBe('100');
        expect(emitidos).toEqual([]);
        expect(component.isRegistrando).toBe(false);

        // Reintento: repite los PUT (vincular es idempotente) y termina.
        (polizasService.putAmparo as jest.Mock).mockReturnValue(of({ Success: true }));
        await component.registrarAmparos();
        expect(polizasService.putAmparo).toHaveBeenCalledTimes(5);
        expect(emitidos).toHaveLength(1);
      });

      it('409 del MID: muestra su mensaje y avisa que la póliza cambió de estado', async () => {
        prepararDos();
        (polizasService.putAmparo as jest.Mock).mockReturnValue(
          throwError(() => ({
            status: 409,
            details: {
              Message:
                'No se pueden modificar los amparos: la póliza 1 está en EN_REVISION_JEFE. Los amparos solo se modifican con la póliza en POR_REGISTRAR_ACTA o RECHAZADA',
              Data: { polizas_bloqueadas: [{ poliza_id: 1, estado: 'EN_REVISION_JEFE' }] },
            },
          }))
        );
        const emitidos: unknown[] = [];
        component.amparosRegistrados.subscribe((v) => emitidos.push(v));
        const cargas = (polizasService.getAmparosContratoMid as jest.Mock).mock.calls.length;

        await component.registrarAmparos();

        const mensaje = snackBar.open.mock.calls.at(-1)[0];
        expect(mensaje).toBe(
          'La póliza está en "En revisión del jefe": los amparos solo se modifican con la póliza en ' +
            '"Por registrar acta" o "Rechazada". Ningún amparo se modificó. Se actualizó el estado de la póliza.'
        );
        expect((polizasService.getAmparosContratoMid as jest.Mock).mock.calls.length).toBe(cargas + 1);
        expect(emitidos).toHaveLength(1);
      });

      it('falla al desvincular un amparo quitado: lo informa con su nombre', async () => {
        prepararDos();
        component.removeAmparo(2);
        (polizasService.putAmparo as jest.Mock)
          .mockReturnValueOnce(of({ Success: true }))
          .mockReturnValueOnce(of({ Success: true }))
          .mockReturnValueOnce(throwError(() => ({ status: 500, details: { Message: 'falla' } })));

        await component.registrarAmparos();

        expect(polizasService.putAmparo).toHaveBeenLastCalledWith(3, { poliza_id: null }, 'todos');
        const mensaje = snackBar.open.mock.calls.at(-1)[0];
        expect(mensaje).toContain('quitar');
        expect(mensaje).toContain('Salarios');
      });

        it('409 sin el detalle de pólizas: muestra el mensaje del MID', async () => {
        prepararDos();
        (polizasService.putAmparo as jest.Mock).mockReturnValue(
          throwError(() => ({ status: 409, details: { Message: 'La póliza cambió de estado' } }))
        );

        await component.registrarAmparos();

        expect(snackBar.open.mock.calls.at(-1)[0]).toBe(
          'La póliza cambió de estado. Ningún amparo se modificó. Se actualizó el estado de la póliza.'
        );
      });

    it('los PUT van sin la alerta genérica: el componente muestra el mensaje', async () => {
        prepararDos();

        await component.registrarAmparos();

        expect(polizasService.putAmparo).toHaveBeenCalledWith(1, expect.any(Object), 'todos');
      });
    });

    it('bloquea el doble clic: un solo registro mientras se guarda', async () => {
      component.conFlujoActa = true;
      prepararRegistro();

      await Promise.all([component.registrarAmparos(), component.registrarAmparos()]);

      expect(alertService.showConfirmAlert).toHaveBeenCalledTimes(1);
    });
  });

  describe('ngOnDestroy', () => {
    it('hace unsubscribe de la subscripción interna', () => {
      component.contratoId = '5';
      const sub = (component as any).subscription;
      const spy = jest.spyOn(sub, 'unsubscribe');

      component.ngOnDestroy();

      expect(spy).toHaveBeenCalled();
    });
  });

  describe('acta con poliza_id (#447)', () => {
    let ventana: { close: jest.Mock };

    beforeEach(() => {
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [{ ...amparoBase, id: 1, poliza_id: 1 }] })
      );
      component.polizaId = 1;
      component.contratoId = '5';
      component.amparosFormArray.at(0).patchValue({
        valor: '100',
        fecha_inicio: new Date('2026-12-05T00:00:00'),
        fecha_fin: new Date('2027-12-05T00:00:00'),
      });
      ventana = { close: jest.fn() };
      jest.spyOn(visorPdf, 'abrirVentanaPdf').mockReturnValue(ventana as any);
      jest.spyOn(visorPdf, 'mostrarPdfEnVentana').mockImplementation(() => undefined);
    });

    afterEach(() => jest.restoreAllMocks());

    it('el borrador se pide con el id de la póliza y las filas en pantalla', () => {
      (polizasService as any).getBorradorActaAprobacion = jest
        .fn()
        .mockReturnValue(of({ Success: true, Status: 200, Data: 'JVBER' }));

      component.verBorrador();

      expect((polizasService as any).getBorradorActaAprobacion).toHaveBeenCalledWith(
        5,
        1,
        [expect.objectContaining({ id: 1, valor: 100 })]
      );
      expect(visorPdf.mostrarPdfEnVentana).toHaveBeenCalledWith(ventana, 'JVBER');
    });

    it.each([
      [
        'en el cuerpo (Status 409)',
        () =>
          of({
            Success: false,
            Status: 409,
            Message: 'El contrato tiene varias pólizas activas: indique la póliza del acta con el parámetro poliza_id',
          }),
        'No se generó el borrador del acta: El contrato tiene varias pólizas activas: indique la póliza del acta con el parámetro poliza_id.',
      ],
      [
        'como error HTTP',
        () =>
          throwError(() => ({
            status: 400,
            details: { Message: 'El parámetro poliza_id debe ser un entero positivo' },
          })),
        'No se generó el borrador del acta: El parámetro poliza_id debe ser un entero positivo.',
      ],
    ])('si la minuta responde error %s cierra la ventana y lo explica', (_caso, respuesta, mensaje) => {
      (polizasService as any).getBorradorActaAprobacion = jest.fn().mockReturnValue(respuesta());

      component.verBorrador();

      expect(ventana.close).toHaveBeenCalled();
      expect(visorPdf.mostrarPdfEnVentana).not.toHaveBeenCalled();
      expect(snackBar.open).toHaveBeenCalledWith(mensaje, 'Cerrar', expect.anything());
    });

    it('IDEXUD: si la minuta falla no sube nada y muestra el motivo', async () => {
      (polizasService.getActaAprobacionPoliza as jest.Mock).mockReturnValue(
        throwError(() => ({ status: 400, error: { Message: 'El parámetro poliza_id debe ser un entero positivo' } }))
      );

      await component.registrarAmparos();

      expect(polizasService.getActaAprobacionPoliza).toHaveBeenCalledWith(5, 1);
      expect(polizasService.subirActa).not.toHaveBeenCalled();
      expect(snackBar.open).toHaveBeenCalledWith(
        'Amparos registrados, pero no se guardó el acta de aprobación: El parámetro poliza_id debe ser un entero positivo.',
        'Cerrar',
        expect.anything()
      );
    });
  });
});
