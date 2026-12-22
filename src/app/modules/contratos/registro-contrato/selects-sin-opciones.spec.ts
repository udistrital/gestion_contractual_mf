import { Component, NO_ERRORS_SCHEMA, forwardRef } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { NgxMatSelectSearchModule } from 'ngx-mat-select-search';
import { SearchableSelectComponent } from 'src/app/core/components/searchable-select/searchable-select.component';
import { MaterialModule } from 'src/app/shared/modules/material.module';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { OrdenadoresSupervisoresContratacionMidService } from 'src/app/services/ordenadores-supervisores-contratacion-mid.service';
import { ParametrosService } from 'src/app/services/parametros.service';
import { PolizasService } from 'src/app/services/polizas.service';
import { RolService } from 'src/app/services/rol.service';
import { UserService } from 'src/app/services/user.service';
import { VigenciaService } from 'src/app/services/vigencia.service';
import { environment } from 'src/environments/environment';
import { PasoInfoGeneralComponent } from './paso-info-general/paso-info-general.component';
import { PasoInfoPresupuestalComponent } from './paso-info-presupuestal/paso-info-presupuestal.component';

/**
 * #450 (R07): un select obligatorio sin opciones (Orden de Servicio sin tipologías, ordenador
 * vacío por un 502) no debe dejar continuar. Se monta el searchable-select real; el editor
 * enriquecido (Quill) se sustituye porque Jest no carga sus módulos ES.
 */
@Component({
  selector: 'app-editor-enriquecido',
  template: '',
  standalone: false,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => EditorSustitutoComponent), multi: true }],
})
class EditorSustitutoComponent implements ControlValueAccessor {
  writeValue(): void {}
  registerOnChange(): void {}
  registerOnTouched(): void {}
}

const MODULOS = [ReactiveFormsModule, MaterialModule, NgxMatSelectSearchModule, NoopAnimationsModule];
const esperar = () => new Promise((resuelto) => setTimeout(resuelto));

function boton(fixture: ComponentFixture<unknown>, texto: string): HTMLButtonElement {
  const botones = Array.from(
    (fixture.nativeElement as HTMLElement).querySelectorAll('button')
  ) as HTMLButtonElement[];
  const encontrado = botones.find((b) => b.textContent?.includes(texto));
  if (!encontrado) throw new Error(`No se encontró el botón "${texto}"`);
  return encontrado;
}

describe('Selects obligatorios sin opciones (#450)', () => {
  describe('paso 1: Orden de Servicio sin tipologías', () => {
    let fixture: ComponentFixture<PasoInfoGeneralComponent>;
    let component: PasoInfoGeneralComponent;
    let mid: Record<string, jest.Mock>;
    let crud: Record<string, jest.Mock>;

    beforeEach(async () => {
      mid = {
        postConsecutivo: jest.fn().mockReturnValue(of({ Success: true, Status: 200, Data: '27' })),
        postEstadoContrato: jest.fn(),
      };
      crud = { post: jest.fn(), put: jest.fn(), postEstadoContrato: jest.fn() };
      TestBed.configureTestingModule({
        declarations: [PasoInfoGeneralComponent, SearchableSelectComponent, EditorSustitutoComponent],
        imports: MODULOS,
        providers: [
          { provide: AlertService, useValue: { showAlert: jest.fn(), showErrorAlert: jest.fn(), showSuccessAlert: jest.fn() } },
          { provide: RolService, useValue: { getRol: () => ['ABOGADO_CONTRATACION_RECTOR'] } },
          {
            provide: ParametrosService,
            useValue: {
              getParametrosPorTipo: jest.fn().mockResolvedValue({}),
              // Ninguna tipología para el tipo de contrato elegido, como hoy con Orden de Servicio.
              getParametroPorPadreIdyTipoId: jest.fn().mockReturnValue([]),
            },
          },
          { provide: ContratoGeneralCrudService, useValue: crud },
          { provide: ContratoGeneralMidService, useValue: mid },
          { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(1) } },
          { provide: VigenciaService, useValue: { vigenciaActualId: jest.fn().mockReturnValue(of(7087)) } },
          { provide: PolizasService, useValue: { getAmparos: jest.fn(), deleteAmparo: jest.fn() } },
        ],
        schemas: [NO_ERRORS_SCHEMA],
      });
      fixture = TestBed.createComponent(PasoInfoGeneralComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      await fixture.whenStable();
      await esperar();
      fixture.detectChanges();

      component.formInfoGeneral.patchValue({
        unidadEjecutoraId: environment.UNIDADES_EJECUTORAS.RECTORIA,
        vigenciaId: 7087,
        tipoCompromisoId: environment.ORDEN_ID,
      });
      fixture.detectChanges();
      component.formInfoGeneral.patchValue({
        tipoContratoId: 6537,
        aplicaPoliza: '0',
        modalidadSeleccionId: 6585,
        regimenContratacionId: 6593,
        plazoEjecucion: 1,
        unidadEjecucionId: 180,
      });
      fixture.detectChanges();
      await esperar();
      fixture.detectChanges();
    });

    it('la tipología vacía sigue habilitada y deja el formulario inválido', () => {
      const tipologia = component.formInfoGeneral.get('tipologiaEspecificaId');
      expect(component.tipologiasEspecificas).toEqual([]);
      expect(tipologia?.enabled).toBe(true);
      expect(tipologia?.hasError('required')).toBe(true);
      expect(component.formInfoGeneral.valid).toBe(false);
    });

    it('"Guardar Datos Básicos" queda deshabilitado y guardar no pide consecutivo', async () => {
      expect(boton(fixture, 'Guardar Datos Básicos').disabled).toBe(true);
      component.guardarYContinuar();
      await esperar();
      expect(mid['postConsecutivo']).not.toHaveBeenCalled();
      expect(crud['post']).not.toHaveBeenCalled();
    });

    it('muestra que no hay opciones disponibles', () => {
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('No hay opciones disponibles');
    });

    it('con una tipología elegida el paso vuelve a ser válido', () => {
      component.formInfoGeneral.patchValue({ tipologiaEspecificaId: 6570 });
      fixture.detectChanges();
      expect(component.formInfoGeneral.valid).toBe(true);
      expect(boton(fixture, 'Guardar Datos Básicos').disabled).toBe(false);
    });
  });

  describe('paso presupuestal: ordenador vacío', () => {
    let fixture: ComponentFixture<PasoInfoPresupuestalComponent>;
    let component: PasoInfoPresupuestalComponent;
    let crud: Record<string, jest.Mock>;

    beforeEach(async () => {
      crud = {
        getOrdenadores: jest.fn().mockReturnValue(of({ Data: [] })),
        postOrdenador: jest.fn(),
        putOrdenador: jest.fn(),
        put: jest.fn(),
        patch: jest.fn(),
      };
      TestBed.configureTestingModule({
        declarations: [PasoInfoPresupuestalComponent, SearchableSelectComponent, EditorSustitutoComponent],
        imports: MODULOS,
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
            useValue: { showErrorAlert: jest.fn().mockResolvedValue(true), showSuccessAlert: jest.fn().mockResolvedValue(true) },
          },
          {
            // Sin ordenadores, como cuando ordenador_supervisor_mid responde 502.
            provide: OrdenadoresSupervisoresContratacionMidService,
            useValue: {
              getRolOrdenadores: jest.fn().mockReturnValue(of({ Status: 200, Data: [] })),
              getOrdenadorActuales: jest
                .fn()
                .mockReturnValue(of({ Status: 200, Data: [{ nombre_ordenador: 'Ordenador de prueba' }] })),
            },
          },
          { provide: ContratoGeneralCrudService, useValue: crud },
        ],
        schemas: [NO_ERRORS_SCHEMA],
      });
      fixture = TestBed.createComponent(PasoInfoPresupuestalComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      await fixture.whenStable();
      await esperar();
      fixture.detectChanges();

      component.form.patchValue({
        tipoMoneda: 6634,
        valorContrato: '1000',
        tipoGasto: 6643,
        origenRecurso: 6647,
        origenPresupuesto: 6657,
        temaGasto: 6667,
        formaPago: '<p>Pago de prueba</p>',
      });
      fixture.detectChanges();
      await esperar();
      fixture.detectChanges();
    });

    it('el cargo del ordenador vacío sigue habilitado y deja el formulario inválido', () => {
      const ordenador = component.form.get('ordenadorGasto');
      expect(component.ordenadores).toEqual([]);
      expect(ordenador?.enabled).toBe(true);
      expect(ordenador?.hasError('required')).toBe(true);
      expect(component.form.valid).toBe(false);
    });

    it('"Guardar y Continuar" queda deshabilitado y guardar no toca el CRUD', async () => {
      expect(boton(fixture, 'Guardar y Continuar').disabled).toBe(true);
      await component.guardarYContinuar();
      expect(crud['getOrdenadores']).not.toHaveBeenCalled();
      expect(crud['postOrdenador']).not.toHaveBeenCalled();
      expect(crud['put']).not.toHaveBeenCalled();
    });

    it('con un ordenador elegido el paso vuelve a ser válido', () => {
      component.form.patchValue({ ordenadorGasto: 3 });
      fixture.detectChanges();
      expect(component.form.valid).toBe(true);
    });
  });
});
