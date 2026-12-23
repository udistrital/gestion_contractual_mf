import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';
import { PasoGarantiasComponent } from './paso-garantias.component';
import { PolizasService } from 'src/app/services/polizas.service';
import { ParametrosService } from 'src/app/services/parametros.service';
import { AlertService } from 'src/app/services/alert.service';
import { environment } from 'src/environments/environment';

describe('PasoGarantiasComponent', () => {
  let component: PasoGarantiasComponent;
  let fixture: ComponentFixture<PasoGarantiasComponent>;
  let polizasService: jest.Mocked<Partial<PolizasService>>;
  let parametrosService: jest.Mocked<Partial<ParametrosService>>;
  let alertService: jest.Mocked<Partial<AlertService>>;

  const mockParametrosService = {
    get: jest.fn().mockReturnValue(of({
      Status: '200',
      Data: [
        { Id: 1, Nombre: 'Buen manejo del anticipo' },
        { Id: 2, Nombre: 'Cumplimiento del contrato' },
      ],
    })),
  };

  const mockPolizasService = {
    getAmparos: jest.fn().mockReturnValue(of({ Status: '200', Data: [] })),
    postAmparos: jest.fn().mockReturnValue(of({ Status: '200', Data: [] })),
    putAmparos: jest.fn().mockReturnValue(of({ Status: '200', Data: [] })),
    putAmparo: jest.fn().mockReturnValue(of({ Success: true, Status: 200, Data: {} })),
    deleteAmparo: jest.fn().mockReturnValue(of({ Success: true, Status: 200, Data: {} })),
  };

  const mockAlertService = {
    showAlert: jest.fn(),
    showSuccessAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
    showErrorAlert: jest.fn(),
    showConfirmAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [PasoGarantiasComponent],
      providers: [
        FormBuilder,
        { provide: ParametrosService, useValue: mockParametrosService },
        { provide: PolizasService, useValue: mockPolizasService },
        { provide: AlertService, useValue: mockAlertService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PasoGarantiasComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('contratoGeneral', { id: 100 } as any);
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('debe permitir agregar una nueva fila', () => {
    const initialLength = component.filasFormArray.length;
    component.agregarFila();
    expect(component.filasFormArray.length).toBe(initialLength + 1);
  });

  it('debe permitir eliminar una fila', () => {
    component.agregarFila();
    const countBefore = component.filasFormArray.length;
    component.eliminarFila(0);
    expect(component.filasFormArray.length).toBe(countBefore - 1);
  });

  describe('lo escrito sin guardar al recargar el contrato (#450, D15)', () => {
    const guardado = (suficiencia: number) =>
      of({ Success: true, Status: '200', Data: [{ id: 1, amparo_id: 2, tipo_valor_amparo_id: 2, suficiencia, descripcion: 'Cumplimiento' }] });
    const porcentaje = () => component.filasFormArray.at(0).get('suficienciaPorcentaje');
    const recargar = async (contrato: any) => {
      fixture.componentRef.setInput('contratoGeneral', contrato);
      fixture.detectChanges();
      await fixture.whenStable();
    };

    beforeEach(async () => {
      mockPolizasService.getAmparos.mockReturnValue(guardado(10));
      fixture.detectChanges();
      await fixture.whenStable();
    });

    it('guardar otro paso no pisa el porcentaje escrito y sin guardar', async () => {
      expect(porcentaje()?.value).toBe(10);
      porcentaje()?.setValue(20);
      porcentaje()?.markAsDirty();
      await recargar({ id: 100, plazo_ejecucion: 8 });
      expect(porcentaje()?.value).toBe(20);
    });

    it('una fila agregada sin guardar sigue después de recargar', async () => {
      component.agregarFila();
      await recargar({ id: 100, plazo_ejecucion: 8 });
      expect(component.filasFormArray.length).toBe(2);
    });

    it('sin cambios, la recarga trae lo guardado', async () => {
      mockPolizasService.getAmparos.mockReturnValue(guardado(30));
      await recargar({ id: 100, plazo_ejecucion: 8 });
      expect(porcentaje()?.value).toBe(30);
      expect(component.form.dirty).toBe(false);
    });

    it('otro contrato se carga aunque haya cambios sin guardar', async () => {
      porcentaje()?.setValue(20);
      porcentaje()?.markAsDirty();
      mockPolizasService.getAmparos.mockReturnValue(guardado(40));
      await recargar({ id: 101 });
      expect(porcentaje()?.value).toBe(40);
    });

    it('sin amparos guardados, recargar no agrega otra fila vacía', async () => {
      mockPolizasService.getAmparos.mockReturnValue(of({ Success: true, Status: '200', Data: [] }));
      await recargar({ id: 102 });
      await recargar({ id: 102, plazo_ejecucion: 8 });
      expect(component.filasFormArray.length).toBe(1);
    });
  });

  describe('porcentaje del amparo (#450)', () => {
    const campo = (valor: string, inicio: number, fin = inicio) => {
      const input = document.createElement('input');
      input.value = valor;
      input.setSelectionRange(inicio, fin);
      return input;
    };
    const tecla = (key: string, target: HTMLInputElement, extra: Partial<KeyboardEvent> = {}) =>
      ({ key, target, ctrlKey: false, metaKey: false, preventDefault: jest.fn(), ...extra }) as unknown as KeyboardEvent;
    const pegado = (texto: string, target: HTMLInputElement) =>
      ({
        target,
        clipboardData: { getData: () => texto },
        preventDefault: jest.fn(),
      }) as unknown as ClipboardEvent;

    it('permite reemplazar el valor seleccionado (10 seleccionado + 2 = 2)', () => {
      const ev = tecla('2', campo('10', 0, 2));
      component.onlyNumbersFrom1To100(ev, '10');
      expect(ev.preventDefault).not.toHaveBeenCalled();
    });

    it('reemplaza solo la parte seleccionada y mantiene el rango de 1 a 100', () => {
      const a = tecla('5', campo('10', 0, 1)); // 50
      component.onlyNumbersFrom1To100(a, '10');
      expect(a.preventDefault).not.toHaveBeenCalled();

      const b = tecla('0', campo('10', 0, 2)); // 0
      component.onlyNumbersFrom1To100(b, '10');
      expect(b.preventDefault).toHaveBeenCalled();

      const c = tecla('0', campo('10', 2)); // 100
      component.onlyNumbersFrom1To100(c, '10');
      expect(c.preventDefault).not.toHaveBeenCalled();

      const d = tecla('1', campo('100', 3)); // 1001
      component.onlyNumbersFrom1To100(d, '100');
      expect(d.preventDefault).toHaveBeenCalled();

      const e = tecla('a', campo('', 0));
      component.onlyNumbersFrom1To100(e, '');
      expect(e.preventDefault).toHaveBeenCalled();
    });

    it('deja pasar Ctrl+V para que se pueda pegar', () => {
      const ev = tecla('v', campo('10', 0, 2), { ctrlKey: true });
      component.onlyNumbersFrom1To100(ev, '10');
      expect(ev.preventDefault).not.toHaveBeenCalled();
    });

    it('al pegar acepta solo un resultado entero entre 1 y 100', () => {
      const casos: Array<[string, HTMLInputElement, string, boolean]> = [
        ['45', campo('10', 0, 2), '10', true], // 45
        [' 30 ', campo('', 0), '', true], // 30
        ['150', campo('10', 0, 2), '10', false],
        ['abc', campo('', 0), '', false],
        ['2.5', campo('', 0), '', false],
        ['5', campo('10', 2), '10', false], // 105
        ['0', campo('', 0), '', false],
      ];
      for (const [texto, input, actual, permitido] of casos) {
        const ev = pegado(texto, input);
        component.pegarPorcentaje(ev, actual);
        expect([texto, (ev.preventDefault as jest.Mock).mock.calls.length === 0]).toEqual([texto, permitido]);
      }
    });

    it('el formulario exige un entero de 1 a 100', () => {
      component.agregarFila();
      const control = component.filasFormArray.at(0).get('suficienciaPorcentaje')!;
      for (const [valor, valido] of [['150', false], ['0', false], ['2.5', false], ['20', true], [100, true]] as const) {
        control.setValue(valor as any);
        expect([valor, control.valid]).toEqual([valor, valido]);
      }
    });

    it('en SMLV no cambia: sigue sin aceptar Ctrl+V ni el cero inicial', () => {
      const pegar = tecla('v', campo('', 0), { ctrlKey: true });
      component.onlyPositiveIntegers(pegar, '');
      expect(pegar.preventDefault).toHaveBeenCalled();

      const cero = tecla('0', campo('', 0));
      component.onlyPositiveIntegers(cero, '');
      expect(cero.preventDefault).toHaveBeenCalled();

      const mil = tecla('0', campo('100', 3));
      component.onlyPositiveIntegers(mil, '100');
      expect(mil.preventDefault).not.toHaveBeenCalled();
    });
  });

  describe('guardarYContinuar y manejo de respuestas del MID', () => {
    function poblarFila(amparoId: number, suficiencia = '10', descripcion = 'Garantía de prueba') {
      component.agregarFila();
      const fila = component.filasFormArray.at(component.filasFormArray.length - 1);
      fila.patchValue({
        amparo: amparoId,
        suficienciaPorcentaje: suficiencia,
        descripcion,
      });
    }

    beforeEach(() => {
      component.amparos = [
        { Id: 1, Nombre: 'Buen manejo del anticipo' } as any,
        { Id: 2, Nombre: 'Cumplimiento del contrato' } as any,
      ];
    });

    it('guarda con éxito y emite nextStep cuando el MID responde 200/201 completo', async () => {
      poblarFila(1);
      mockPolizasService.postAmparos.mockReturnValue(of({
        Success: true,
        Status: 201,
        Message: 'Amparos creados',
        Data: [{ id: 50, amparo_id: 1 }],
      }));

      const nextSpy = jest.spyOn(component.nextStep, 'emit');
      await component.guardarYContinuar();

      expect(mockAlertService.showSuccessAlert).toHaveBeenCalledWith(
        'La información de garantías se ha guardado correctamente',
        'Datos guardados'
      );
      expect(nextSpy).toHaveBeenCalledTimes(1);
    });

    it('maneja respuesta 206 del MID mostrando los amparos fallidos y no emite nextStep', async () => {
      poblarFila(1);
      poblarFila(2);
      mockPolizasService.postAmparos.mockReturnValue(of({
        Success: true,
        Status: 206,
        Message: 'Algunos amparos no pudieron ser creados',
        Data: {
          creados: [{ id: 51, amparo_id: 1 }],
          errores: [
            {
              amparo: { amparo_id: 2 },
              error: 'Error de validación en CRUD',
            },
          ],
        },
      }));

      const nextSpy = jest.spyOn(component.nextStep, 'emit');
      await component.guardarYContinuar();

      expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(
        expect.stringContaining('Cumplimiento del contrato'),
        'Registro parcial de garantías'
      );
      // El amparo 1 creado debe actualizar su ID en la fila
      expect(component.filasFormArray.at(0).get('id')?.value).toBe(51);
      expect(nextSpy).not.toHaveBeenCalled();
    });

    it('maneja fallo HTTP mostrando mensaje de error y no emite nextStep', async () => {
      poblarFila(1);
      mockPolizasService.postAmparos.mockReturnValue(throwError(() => new Error('Error de conexión')));

      const nextSpy = jest.spyOn(component.nextStep, 'emit');
      await component.guardarYContinuar();

      expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(
        'Error de conexión',
        'Error al enviar amparo'
      );
      expect(nextSpy).not.toHaveBeenCalled();
    });

    it('al cargar amparos existentes conserva sus IDs y habilita suficiencia en SMLMV para CREC (6609)', async () => {
      mockPolizasService.getAmparos.mockReturnValueOnce(
        of({
          Success: true,
          Status: 200,
          Data: [
            { id: 10, amparo_id: 6606, tipo_valor_amparo_id: 2, suficiencia: 10, descripcion: 'p1' },
            {
              id: 11,
              amparo_id: environment.AMPARO_CREC_ID,
              tipo_valor_amparo_id: 1,
              suficiencia: 2,
              descripcion: 'crec',
            },
          ],
        })
      );

      fixture.detectChanges();
      await new Promise((r) => setTimeout(r));

      expect(component.filasFormArray.length).toBe(2);
      expect(component.filasFormArray.at(0).get('id')?.value).toBe(10);
      expect(component.filasFormArray.at(0).get('suficienciaPorcentaje')?.enabled).toBe(true);
      expect(component.filasFormArray.at(1).get('id')?.value).toBe(11);
      expect(component.filasFormArray.at(1).get('suficienciaSalarios')?.enabled).toBe(true);
      expect(component.filasFormArray.at(1).get('suficienciaPorcentaje')?.disabled).toBe(true);
    });

    it('al editar envía PUT individual por id de amparo, POST solo para nuevos sin id y DELETE para eliminados', async () => {
      mockPolizasService.getAmparos.mockReturnValueOnce(
        of({
          Success: true,
          Status: 200,
          Data: [
            { id: 10, amparo_id: 6606, tipo_valor_amparo_id: 2, suficiencia: 10, descripcion: 'p1' },
            { id: 12, amparo_id: 6607, tipo_valor_amparo_id: 2, suficiencia: 15, descripcion: 'a eliminar' },
          ],
        })
      );
      mockPolizasService.postAmparos.mockReturnValueOnce(
        of({
          Success: true,
          Status: 201,
          Data: [{ id: 13, amparo_id: environment.AMPARO_CREC_ID }],
        })
      );

      fixture.detectChanges();
      await new Promise((r) => setTimeout(r));

      // Modificar existente (id 10), eliminar existente (id 12) y agregar nuevo CREC (sin id)
      component.filasFormArray.at(0).patchValue({ descripcion: 'p1 editado' });
      component.eliminarFila(1);
      component.agregarFila();
      component.filasFormArray.at(1).patchValue({
        amparo: environment.AMPARO_CREC_ID,
        suficienciaSalarios: 2,
        descripcion: 'nuevo crec',
      });

      const nextSpy = jest.spyOn(component.nextStep, 'emit');
      await component.guardarYContinuar();

      expect(mockPolizasService.putAmparo).toHaveBeenCalledTimes(1);
      expect(mockPolizasService.putAmparo).toHaveBeenCalledWith(10, {
        id: 10,
        amparo_id: 6606,
        suficiencia: 10,
        descripcion: 'p1 editado',
        contrato_general_id: 100,
        tipo_valor_amparo_id: 2,
      });
      expect(mockPolizasService.deleteAmparo).toHaveBeenCalledTimes(1);
      expect(mockPolizasService.deleteAmparo).toHaveBeenCalledWith(12);
      expect(mockPolizasService.postAmparos).toHaveBeenCalledTimes(1);
      expect(mockPolizasService.postAmparos).toHaveBeenCalledWith([
        {
          amparo_id: environment.AMPARO_CREC_ID,
          suficiencia: 2,
          descripcion: 'nuevo crec',
          contrato_general_id: 100,
          tipo_valor_amparo_id: 1,
        },
      ]);
      expect(component.filasFormArray.at(1).get('id')?.value).toBe(13);
      expect(nextSpy).toHaveBeenCalledTimes(1);
    });

    describe('doble guardado (#450)', () => {
      it('un segundo disparo mientras guarda no manda otro POST y el botón queda bloqueado', async () => {
        poblarFila(1);
        const pendiente = new Subject<any>();
        mockPolizasService.postAmparos.mockReturnValue(pendiente.asObservable());

        const primero = component.guardarYContinuar();
        expect(component.guardando()).toBe(true);
        await component.guardarYContinuar(); // Enter otra vez o clic tras ocultarse el spinner
        expect(mockPolizasService.postAmparos).toHaveBeenCalledTimes(1);

        pendiente.next({ Success: true, Status: 201, Data: [{ id: 50, amparo_id: 1 }] });
        pendiente.complete();
        await primero;
        expect(component.guardando()).toBe(false);
      });

      it('si el guardado falla, desbloquea y se puede reintentar', async () => {
        poblarFila(1);
        mockPolizasService.postAmparos.mockReturnValueOnce(throwError(() => new Error('Error de conexión')));
        await component.guardarYContinuar();
        expect(component.guardando()).toBe(false);

        mockPolizasService.postAmparos.mockReturnValueOnce(
          of({ Success: true, Status: 201, Data: [{ id: 50, amparo_id: 1 }] })
        );
        await component.guardarYContinuar();
        expect(mockPolizasService.postAmparos).toHaveBeenCalledTimes(2);
      });
    });
  });
});
