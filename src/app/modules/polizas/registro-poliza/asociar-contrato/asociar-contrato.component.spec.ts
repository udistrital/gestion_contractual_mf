import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AsociarContratoComponent } from './asociar-contrato.component';
import { PolizasService } from 'src/app/services/polizas.service';
import { VigenciaService } from 'src/app/services/vigencia.service';
import { environment } from 'src/environments/environment';
import {
  commonPolizasTestImports,
  commonPolizasTestSchemas,
  mockMatSnackBar,
} from 'src/app/testing/angular-testbed.helpers';

describe('AsociarContratoComponent', () => {
  let component: AsociarContratoComponent;
  let fixture: ComponentFixture<AsociarContratoComponent>;
  let polizasService: jest.Mocked<Partial<PolizasService>>;
  let vigenciaService: jest.Mocked<Partial<VigenciaService>>;
  let snackBar: ReturnType<typeof mockMatSnackBar>;
  const RECTORIA = environment.UNIDADES_EJECUTORAS.RECTORIA;
  const IDEXUD = environment.UNIDADES_EJECUTORAS.IDEXUD;

  beforeEach(async () => {
    polizasService = {
      getContratosParaPoliza: jest.fn().mockReturnValue(
        of([
          { id: 1, unidadEjecutoraId: RECTORIA },
          { id: 2, unidadEjecutoraId: IDEXUD },
          { id: 3, unidadEjecutoraId: RECTORIA },
        ])
      ),
    };
    vigenciaService = { vigenciaId: jest.fn().mockReturnValue(of(2026)) };
    snackBar = mockMatSnackBar();

    await TestBed.configureTestingModule({
      declarations: [AsociarContratoComponent],
      imports: [...commonPolizasTestImports],
      schemas: [...commonPolizasTestSchemas],
      providers: [
        { provide: PolizasService, useValue: polizasService },
        { provide: VigenciaService, useValue: vigenciaService },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AsociarContratoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('loadContratos por vigencia', () => {
    it('puebla consecutivo con los contratos de la vigencia elegida', () => {
      component.form.get('vigencia')?.setValue('2026');

      expect(vigenciaService.vigenciaId).toHaveBeenCalledWith('2026');
      expect(polizasService.getContratosParaPoliza).toHaveBeenCalledWith(2026);
      expect(component.consecutivo).toEqual([
        { value: '1', viewValue: '1' },
        { value: '2', viewValue: '2' },
        { value: '3', viewValue: '3' },
      ]);
      expect(component.hasError).toBe(false);
    });

    it('error al cargar contratos marca hasError y muestra snackbar', () => {
      (polizasService.getContratosParaPoliza as jest.Mock).mockReturnValue(
        throwError(() => ({ message: 'no hay contratos' }))
      );

      component.form.get('vigencia')?.setValue('2025');

      expect(component.hasError).toBe(true);
      expect(component.consecutivo).toEqual([]);
      expect(snackBar.open).toHaveBeenCalledWith(
        'no hay contratos',
        'Cerrar',
        expect.anything()
      );
    });

    it('limpiar la vigencia limpia consecutivo y resetea el control', () => {
      component.form.get('vigencia')?.setValue('2026');
      component.form.get('vigencia')?.setValue('');

      expect(component.consecutivo).toEqual([]);
      expect(component.form.get('consecutivo')?.value).toBe('');
    });
  });

  describe('flujo del acta por unidad (#447)', () => {
    beforeEach(() => component.form.get('vigencia')?.setValue('2026'));

    const consulta = (codigo: string | null, flujo = true) =>
      ({
        poliza_id: 9,
        contrato_general_id: 1,
        unidad_ejecutora_id: RECTORIA,
        flujo,
        estado: codigo ? { codigo } : null,
        historial: [],
        acta: null,
        acciones: [],
      }) as any;

    it('avisa cuando no hay contratos para registrar póliza en la vigencia', () => {
      (polizasService.getContratosParaPoliza as jest.Mock).mockReturnValue(of([]));
      component.form.get('vigencia')?.setValue('2024');

      expect(component.consecutivo).toEqual([]);
      expect(snackBar.open).toHaveBeenCalledWith(
        expect.stringContaining('Minuta aprobada'),
        'Cerrar',
        expect.anything()
      );
    });

    it('Rectoría: con póliza, edita según el estado del acta', () => {
      component.form.get('consecutivo')?.setValue('1');
      expect(component.unidadEjecutoraId).toBe(RECTORIA);
      expect(component.conFlujoActa).toBe(true);
      expect(component.polizaEditable).toBe(true);

      component.onPolizaGuardada(9);
      expect(component.polizaEditable).toBe(false);

      const casos: [string, boolean, boolean][] = [
        ['POR_REGISTRAR_ACTA', true, true],
        ['ACTA_REGISTRADA', true, false],
        ['RECHAZADA', true, true],
        ['EN_REVISION_JEFE', false, false],
        ['ACTA_APROBADA_JEFE', false, false],
        ['EN_REVISION_SUPERVISOR', false, false],
        ['ACTA_APROBADA_SUPERVISOR', false, false],
      ];
      for (const [codigo, poliza, amparos] of casos) {
        component.onConsultaActa(consulta(codigo));
        expect([codigo, component.polizaEditable, component.amparosEditables]).toEqual([
          codigo,
          poliza,
          amparos,
        ]);
      }
      expect(component.estadoPoliza).toBe('ACTA_APROBADA_SUPERVISOR');
    });

    it('Rectoría: póliza sin estado (contrato fuera de 6817) es de solo lectura', () => {
      component.form.get('consecutivo')?.setValue('3');
      component.onPolizaGuardada(9);
      component.onConsultaActa(consulta(null));

      expect(component.polizaEditable).toBe(false);
      expect(component.amparosEditables).toBe(false);
    });

    it('IDEXUD conserva el comportamiento de hoy: siempre editable y sin acta', () => {
      component.form.get('consecutivo')?.setValue('2');
      component.onPolizaGuardada(9);

      expect(component.conFlujoActa).toBe(false);
      expect(component.polizaEditable).toBe(true);
      expect(component.amparosEditables).toBe(true);
      expect(component.estadoPoliza).toBeNull();
    });

    it('guardar póliza o amparos sube la versión para volver a consultar el estado', () => {
      const antes = component.versionActa;
      component.onPolizaGuardada(9);
      component.onCambioPoliza();

      expect(component.versionActa).toBe(antes + 2);
    });
  });

  describe('selección de consecutivo', () => {
    it('setea selectedContratoId y resetea polizaId al elegir un consecutivo', () => {
      component.polizaId = 7;

      component.form.get('consecutivo')?.setValue('123');

      expect(component.selectedContratoId).toBe('123');
      expect(component.polizaId).toBeNull();
      expect(component.hasError).toBe(false);
    });

    it('limpiar el consecutivo deja selectedContratoId en null', () => {
      component.form.get('consecutivo')?.setValue('123');
      component.form.get('consecutivo')?.setValue('');

      expect(component.selectedContratoId).toBeNull();
    });
  });

  it('onPolizaGuardada setea el polizaId recibido', () => {
    component.onPolizaGuardada(55);

    expect(component.polizaId).toBe(55);
  });

  it('ngOnDestroy hace unsubscribe de todas las subscripciones', () => {
    const spies = (component as any).subscriptions.map((sub: { unsubscribe: () => void }) =>
      jest.spyOn(sub, 'unsubscribe')
    );

    component.ngOnDestroy();

    spies.forEach((spy: jest.SpyInstance) => expect(spy).toHaveBeenCalled());
  });
});
