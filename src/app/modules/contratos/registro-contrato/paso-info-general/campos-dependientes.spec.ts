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
import { ParametrosService } from 'src/app/services/parametros.service';
import { PolizasService } from 'src/app/services/polizas.service';
import { RolService } from 'src/app/services/rol.service';
import { UserService } from 'src/app/services/user.service';
import { VigenciaService } from 'src/app/services/vigencia.service';
import { ParametroResponse } from 'src/app/types/types';
import { environment } from 'src/environments/environment';
import { PasoInfoGeneralComponent } from './paso-info-general.component';

/**
 * #450: el tipo de contrato depende del compromiso y la tipología del tipo de contrato.
 * Si el usuario cambia el campo del que dependen, el valor anterior se limpia (antes quedaba
 * oculto y el paso seguía válido). Al abrir un contrato en edición se conservan los valores
 * guardados aunque las opciones lleguen después.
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

const CONTRATO_ID = 6535;
const CONVENIO_ID = 6536;
const OBRA_ID = 6547;
const CONSULTORIA_ID = 6548; // sin tipologías
const ORDEN_SERVICIO_ID = 6537; // sin tipologías
const OBRA_PUBLICA_ID = 6587;
const MANTENIMIENTO_ID = 6588;
const SUMINISTRO_ID = 6546;
const SUMINISTRO_BIENES_ID = 6570;
const SUMINISTRO_SERVICIOS_ID = 6571;
const ORDEN_COMPRA_ID = 6538;

const p = (Id: number, Nombre: string, padre: number) =>
  ({ Id, Nombre, Activo: true, ParametroPadreId: { Id: padre } }) as unknown as ParametroResponse;

const CATALOGO: Record<number, ParametroResponse[]> = {
  [environment.TIPO_CONTRATO_ID]: [
    p(ORDEN_COMPRA_ID, 'Orden de Compra', environment.ORDEN_ID),
    p(ORDEN_SERVICIO_ID, 'Orden de Servicio', environment.ORDEN_ID),
    p(OBRA_ID, 'Contrato de Obra', CONTRATO_ID),
    p(CONSULTORIA_ID, 'Contrato de Consultoría', CONTRATO_ID),
    p(SUMINISTRO_ID, 'Contrato de Suministro', CONTRATO_ID),
  ],
  [environment.TIPOLOGIA_ESPECIFICA_ID]: [
    p(SUMINISTRO_SERVICIOS_ID, 'Suministro de servicios', SUMINISTRO_ID),
    p(OBRA_PUBLICA_ID, 'Obra pública', OBRA_ID),
    p(SUMINISTRO_BIENES_ID, 'Suministro de bienes', SUMINISTRO_ID),
    p(MANTENIMIENTO_ID, 'Mantenimiento', OBRA_ID),
    p(OBRA_PUBLICA_ID, 'Obra pública', OBRA_ID),
  ],
};
const TIPOLOGIAS_DE_CONTRATO = [OBRA_PUBLICA_ID, MANTENIMIENTO_ID, SUMINISTRO_SERVICIOS_ID, SUMINISTRO_BIENES_ID];

const esperar = () => new Promise((resuelto) => setTimeout(resuelto));

describe('Paso 1: campos dependientes (#450)', () => {
  let fixture: ComponentFixture<PasoInfoGeneralComponent>;
  let component: PasoInfoGeneralComponent;
  /** Hasta que se active, el catálogo no trae opciones (llegan tarde). */
  let catalogoListo: boolean;
  let cargaCatalogo: Promise<Record<number, ParametroResponse[]>>;

  beforeEach(() => {
    cargaCatalogo = Promise.resolve({});
  });

  const valor = (campo: string) => component.formInfoGeneral.get(campo)?.value;
  const elegir = (campo: string, id: number) => {
    component.formInfoGeneral.get(campo)?.setValue(id);
    fixture.detectChanges();
  };

  async function crear(contrato?: Record<string, unknown>, soloLectura = false) {
    TestBed.configureTestingModule({
      declarations: [PasoInfoGeneralComponent, SearchableSelectComponent, EditorSustitutoComponent],
      imports: [ReactiveFormsModule, MaterialModule, NgxMatSelectSearchModule, NoopAnimationsModule],
      providers: [
        { provide: AlertService, useValue: { showAlert: jest.fn(), showErrorAlert: jest.fn(), showSuccessAlert: jest.fn() } },
        { provide: RolService, useValue: { getRol: () => ['ABOGADO_CONTRATACION_RECTOR'] } },
        {
          provide: ParametrosService,
          useValue: {
            getParametrosPorTipo: jest.fn(() => cargaCatalogo),
            getParametroPorPadreIdyTipoId: jest.fn((padre: number, tipo: number) =>
              catalogoListo ? (CATALOGO[tipo] ?? []).filter((x) => x.ParametroPadreId?.Id === padre) : []
            ),
          },
        },
        { provide: ContratoGeneralCrudService, useValue: { post: jest.fn(), put: jest.fn() } },
        { provide: ContratoGeneralMidService, useValue: { postConsecutivo: jest.fn() } },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(1) } },
        { provide: VigenciaService, useValue: { vigenciaActualId: jest.fn().mockReturnValue(of(7087)) } },
        { provide: PolizasService, useValue: { getAmparos: jest.fn(), deleteAmparo: jest.fn() } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PasoInfoGeneralComponent);
    component = fixture.componentInstance;
    if (contrato) fixture.componentRef.setInput('contratoGeneral', contrato);
    if (soloLectura) fixture.componentRef.setInput('viewMode', true);
    fixture.detectChanges();
    await fixture.whenStable();
    await esperar();
    fixture.detectChanges();
  }

  describe('cambio hecho por el usuario', () => {
    beforeEach(async () => {
      catalogoListo = true;
      await crear();
      elegir('tipoCompromisoId', CONTRATO_ID);
      elegir('tipoContratoId', OBRA_ID);
      elegir('tipologiaEspecificaId', OBRA_PUBLICA_ID);
    });

    it('al cambiar el tipo de contrato se limpia la tipología', () => {
      elegir('tipoContratoId', CONSULTORIA_ID);
      expect(valor('tipoContratoId')).toBe(CONSULTORIA_ID);
      expect(valor('tipologiaEspecificaId')).toBeNull();
      expect(component.formInfoGeneral.get('tipologiaEspecificaId')?.hasError('required')).toBe(true);
      expect(component.formInfoGeneral.valid).toBe(false);
    });

    it('al cambiar el compromiso a Orden se limpian el tipo de contrato y la tipología', () => {
      elegir('tipoCompromisoId', environment.ORDEN_ID);
      expect(valor('tipoContratoId')).toBeNull();
      expect(valor('tipologiaEspecificaId')).toBeNull();
      elegir('tipoContratoId', ORDEN_SERVICIO_ID);
      expect(valor('tipologiaEspecificaId')).toBeNull();
      expect(component.formInfoGeneral.get('tipologiaEspecificaId')?.hasError('required')).toBe(true);
    });

    it('al cambiar el compromiso a Convenio (sin tipos de contrato) se limpia el tipo de contrato', () => {
      elegir('tipoCompromisoId', CONVENIO_ID);
      expect(component.tiposContratos).toEqual([]);
      expect(valor('tipoContratoId')).toBeNull();
      expect(valor('tipologiaEspecificaId')).toBeNull();
      expect(component.formInfoGeneral.get('tipoContratoId')?.hasError('required')).toBe(true);
    });

    it('volver a asignar el mismo tipo de contrato no limpia la tipología', () => {
      elegir('tipoContratoId', OBRA_ID);
      expect(valor('tipologiaEspecificaId')).toBe(OBRA_PUBLICA_ID);
    });
  });

  describe('carga de un contrato en edición', () => {
    const guardado = {
      id: 77,
      unidad_ejecutora_id: environment.UNIDADES_EJECUTORAS.RECTORIA,
      vigencia_id: 7087,
      tipo_compromiso_id: CONTRATO_ID,
      tipo_contrato_id: OBRA_ID,
      tipologia_especifica_id: OBRA_PUBLICA_ID,
      modalidad_seleccion_id: 6585,
      regimen_contratacion_id: 6593,
      plazo_ejecucion: 1,
      unidad_ejecucion_id: 180,
    };

    it('conserva el tipo de contrato y la tipología aunque las opciones lleguen tarde', async () => {
      catalogoListo = false;
      await crear(guardado);
      expect(valor('tipoCompromisoId')).toBe(CONTRATO_ID);
      expect(valor('tipoContratoId')).toBe(OBRA_ID);
      expect(valor('tipologiaEspecificaId')).toBe(OBRA_PUBLICA_ID);

      // Llegan las opciones y se recargan los catálogos dependientes.
      catalogoListo = true;
      component.CargartipoContratoIds(CONTRATO_ID);
      component.CargartipologiaEspecificaId(OBRA_ID);
      fixture.detectChanges();
      await esperar();
      fixture.detectChanges();
      expect(valor('tipoContratoId')).toBe(OBRA_ID);
      expect(valor('tipologiaEspecificaId')).toBe(OBRA_PUBLICA_ID);
    });

    it('conserva los valores si el contrato se vuelve a cargar (tras guardar)', async () => {
      catalogoListo = true;
      await crear(guardado);
      fixture.componentRef.setInput('contratoGeneral', { ...guardado });
      fixture.detectChanges();
      await esperar();
      expect(valor('tipoContratoId')).toBe(OBRA_ID);
      expect(valor('tipologiaEspecificaId')).toBe(OBRA_PUBLICA_ID);
    });

    it('después de cargar, un cambio del usuario sí limpia la tipología', async () => {
      catalogoListo = true;
      await crear(guardado);
      expect(valor('tipologiaEspecificaId')).toBe(OBRA_PUBLICA_ID);
      elegir('tipoContratoId', CONSULTORIA_ID);
      expect(valor('tipologiaEspecificaId')).toBeNull();
    });
  });

  describe('tipologías de una Orden', () => {
    const ids = () => component.tipologiasEspecificas.map((t) => t.Id);

    describe('registro nuevo', () => {
      beforeEach(async () => {
        catalogoListo = true;
        await crear();
      });

      it.each([
        ['Orden de Servicio', ORDEN_SERVICIO_ID],
        ['Orden de Compra', ORDEN_COMPRA_ID],
      ])('con %s ofrece las tipologías de todos los tipos de Contrato, sin repetidas y en orden', (_n, tipo) => {
        elegir('tipoCompromisoId', environment.ORDEN_ID);
        expect(ids()).toEqual([]);
        elegir('tipoContratoId', tipo);
        expect(ids()).toEqual(TIPOLOGIAS_DE_CONTRATO);
      });

      it('un tipo de Contrato solo ofrece sus tipologías', () => {
        elegir('tipoCompromisoId', CONTRATO_ID);
        expect(ids()).toEqual([]);
        elegir('tipoContratoId', OBRA_ID);
        expect(ids()).toEqual([OBRA_PUBLICA_ID, MANTENIMIENTO_ID]);
        elegir('tipoContratoId', CONSULTORIA_ID);
        expect(ids()).toEqual([]);
      });

      it('Convenio no ofrece tipologías', () => {
        elegir('tipoCompromisoId', CONVENIO_ID);
        expect(ids()).toEqual([]);
        expect(valor('tipologiaEspecificaId')).toBeNull();
      });

      it('al pasar de Orden a Contrato y de vuelta se limpia la tipología', () => {
        elegir('tipoCompromisoId', environment.ORDEN_ID);
        elegir('tipoContratoId', ORDEN_SERVICIO_ID);
        elegir('tipologiaEspecificaId', SUMINISTRO_BIENES_ID);

        elegir('tipoCompromisoId', CONTRATO_ID);
        expect(valor('tipoContratoId')).toBeNull();
        expect(valor('tipologiaEspecificaId')).toBeNull();
        expect(ids()).toEqual([]);
        elegir('tipoContratoId', SUMINISTRO_ID);
        expect(ids()).toEqual([SUMINISTRO_SERVICIOS_ID, SUMINISTRO_BIENES_ID]);
        elegir('tipologiaEspecificaId', SUMINISTRO_SERVICIOS_ID);

        elegir('tipoCompromisoId', environment.ORDEN_ID);
        expect(valor('tipologiaEspecificaId')).toBeNull();
        expect(ids()).toEqual([]);
      });

      it('si el catálogo llega después de elegir el tipo, la lista se llena', async () => {
        TestBed.resetTestingModule();
        catalogoListo = false;
        let entregar!: (d: Record<number, ParametroResponse[]>) => void;
        cargaCatalogo = new Promise((resuelto) => (entregar = resuelto));
        await crear();
        elegir('tipoCompromisoId', environment.ORDEN_ID);
        elegir('tipoContratoId', ORDEN_SERVICIO_ID);
        expect(ids()).toEqual([]);

        catalogoListo = true;
        entregar({});
        await esperar();
        fixture.detectChanges();
        expect(ids()).toEqual(TIPOLOGIAS_DE_CONTRATO);
        expect(valor('tipoContratoId')).toBe(ORDEN_SERVICIO_ID);
      });
    });

    describe('Orden guardada', () => {
      const orden = {
        id: 78,
        unidad_ejecutora_id: environment.UNIDADES_EJECUTORAS.RECTORIA,
        vigencia_id: 7087,
        tipo_compromiso_id: environment.ORDEN_ID,
        tipo_contrato_id: ORDEN_COMPRA_ID,
        tipologia_especifica_id: SUMINISTRO_BIENES_ID,
        aplica_poliza: false,
        modalidad_seleccion_id: 6585,
        regimen_contratacion_id: 6593,
        plazo_ejecucion: 1,
        unidad_ejecucion_id: 180,
      };

      it.each([
        ['edición', false],
        ['consulta', true],
      ])('en %s conserva la tipología y la muestra entre las opciones', async (_n, soloLectura) => {
        catalogoListo = true;
        await crear(orden, soloLectura);
        expect(valor('tipoCompromisoId')).toBe(environment.ORDEN_ID);
        expect(valor('tipoContratoId')).toBe(ORDEN_COMPRA_ID);
        expect(valor('tipologiaEspecificaId')).toBe(SUMINISTRO_BIENES_ID);
        expect(ids()).toEqual(TIPOLOGIAS_DE_CONTRATO);
      });

      it('si el catálogo llega después del contrato, conserva la tipología y llena la lista', async () => {
        catalogoListo = false;
        let entregar!: (d: Record<number, ParametroResponse[]>) => void;
        cargaCatalogo = new Promise((resuelto) => (entregar = resuelto));
        await crear(orden);
        catalogoListo = true;
        entregar({});
        await esperar();
        fixture.detectChanges();
        await esperar();
        fixture.detectChanges();
        expect(valor('tipologiaEspecificaId')).toBe(SUMINISTRO_BIENES_ID);
        expect(ids()).toEqual(TIPOLOGIAS_DE_CONTRATO);
      });
    });
  });
});
