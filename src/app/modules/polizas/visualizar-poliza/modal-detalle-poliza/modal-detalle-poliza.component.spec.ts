import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';

import { ModalDetallePolizaComponent } from './modal-detalle-poliza.component';
import {
  PolizasService,
  TIPO_DOCUMENTO_ACTA_SIN_CONFIGURAR,
} from 'src/app/services/polizas.service';
import { AlertService } from 'src/app/services/alert.service';
import * as visorPdf from 'src/app/utils/visor-pdf';
import {
  commonPolizasTestImports,
  commonPolizasTestSchemas,
} from 'src/app/testing/angular-testbed.helpers';

describe('ModalDetallePolizaComponent', () => {
  let component: ModalDetallePolizaComponent;
  let fixture: ComponentFixture<ModalDetallePolizaComponent>;
  let polizasService: jest.Mocked<Partial<PolizasService>>;

  beforeEach(async () => {
    polizasService = {
      getPolizaPorContrato: jest.fn().mockReturnValue(
        of({ Data: [{ id: 1, numero_poliza: 'P-001' }] })
      ),
      getAmparosContratoMid: jest.fn().mockReturnValue(
        of({ Data: [{ id: 1, amparo: 'Cumplimiento' }] })
      ),
    };

    await TestBed.configureTestingModule({
      declarations: [ModalDetallePolizaComponent],
      imports: [...commonPolizasTestImports],
      schemas: [...commonPolizasTestSchemas],
      providers: [
        { provide: PolizasService, useValue: polizasService },
        { provide: MAT_DIALOG_DATA, useValue: { contratoId: '5' } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalDetallePolizaComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('carga poliza y amparos vía forkJoin y limpia isLoading', () => {
    fixture.detectChanges();

    expect(polizasService.getPolizaPorContrato).toHaveBeenCalledWith(5);
    expect(polizasService.getAmparosContratoMid).toHaveBeenCalledWith(5);
    expect(component.poliza).toEqual({ id: 1, numero_poliza: 'P-001' });
    expect(component.amparos).toEqual([{ id: 1, amparo: 'Cumplimiento' }]);
    expect(component.isLoading).toBe(false);
  });

  it('poliza queda null si Data está vacío', () => {
    (polizasService.getPolizaPorContrato as jest.Mock).mockReturnValue(of({ Data: [] }));

    fixture.detectChanges();

    expect(component.poliza).toBeNull();
  });

  it('error en getPolizaPorContrato cae a poliza:null sin romper el modal', () => {
    (polizasService.getPolizaPorContrato as jest.Mock).mockReturnValue(
      throwError(() => new Error('crud caído'))
    );

    fixture.detectChanges();

    expect(component.poliza).toBeNull();
    expect(component.amparos).toEqual([{ id: 1, amparo: 'Cumplimiento' }]);
    expect(component.isLoading).toBe(false);
  });

  it('error en getAmparosContratoMid cae a amparos:[] sin romper el modal', () => {
    (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
      throwError(() => new Error('mid caído'))
    );

    fixture.detectChanges();

    expect(component.amparos).toEqual([]);
    expect(component.poliza).toEqual({ id: 1, numero_poliza: 'P-001' });
    expect(component.isLoading).toBe(false);
  });

  describe('botón "Ver acta de aprobación" (#447)', () => {
    const consulta = (flujo: boolean) => ({
      poliza_id: 1,
      contrato_general_id: 5,
      unidad_ejecutora_id: flujo ? 1 : 2,
      flujo,
      estado: null,
      historial: [],
      acta: null,
      acciones: [],
    });

    it('no aparece antes de consultar el estado', () => {
      expect(component.mostrarActaSinFlujo).toBe(false);
    });

    it('IDEXUD (flujo false): aparece, como antes', () => {
      component.onConsultaActa(consulta(false));
      expect(component.mostrarActaSinFlujo).toBe(true);
    });

    it('Rectoría (flujo true): no aparece; el acta se ve en la sección del flujo', () => {
      component.onConsultaActa(consulta(true));
      expect(component.mostrarActaSinFlujo).toBe(false);
    });

    it('si la consulta del estado falla, aparece igual: IDEXUD no pierde el acta', () => {
      component.onConsultaActa(null);
      expect(component.mostrarActaSinFlujo).toBe(true);
    });
  });

  describe('verActaAprobacion', () => {
    let alertService: AlertService;
    let ventana: { close: jest.Mock };

    beforeEach(() => {
      component.poliza = { id: 1, numero_poliza: 'P-001' };
      alertService = TestBed.inject(AlertService);
      jest.spyOn(alertService, 'showErrorAlert').mockImplementation(() => undefined as any);
      ventana = { close: jest.fn() };
      jest.spyOn(visorPdf, 'abrirVentanaPdf').mockReturnValue(ventana as any);
      jest.spyOn(visorPdf, 'mostrarPdfEnVentana').mockImplementation(() => undefined);
      polizasService.getActaGuardada = jest
        .fn()
        .mockReturnValue(of({ Data: [{ documento_enlace: 'uid-10' }] }));
      polizasService.getDocumentoGestor = jest.fn().mockReturnValue(of({ file: 'JVBER' }));
    });

    afterEach(() => jest.restoreAllMocks());

    it('sin tipo de documento del acta muestra el error y no abre ventana ni consulta el CRUD', () => {
      polizasService.tipoDocumentoActa = jest.fn().mockReturnValue(null);

      component.verActaAprobacion();

      expect(alertService.showErrorAlert).toHaveBeenCalledWith(TIPO_DOCUMENTO_ACTA_SIN_CONFIGURAR);
      expect(visorPdf.abrirVentanaPdf).not.toHaveBeenCalled();
      expect(polizasService.getActaGuardada).not.toHaveBeenCalled();
    });

    it('con tipo de documento del acta la consulta y la muestra', () => {
      polizasService.tipoDocumentoActa = jest.fn().mockReturnValue(4321);

      component.verActaAprobacion();

      expect(polizasService.getActaGuardada).toHaveBeenCalledWith(1);
      expect(visorPdf.mostrarPdfEnVentana).toHaveBeenCalledWith(ventana, 'JVBER');
      expect(alertService.showErrorAlert).not.toHaveBeenCalled();
    });
  });
});
