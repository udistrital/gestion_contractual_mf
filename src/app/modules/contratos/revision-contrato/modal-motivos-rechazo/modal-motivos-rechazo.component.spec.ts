import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalMotivosRechazoComponent } from './modal-motivos-rechazo.component';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { environment } from 'src/environments/environment';
import { EVENTOS, ROLES, resolverTransicion } from 'src/app/utils/maquina-estados';

const { ESTADOS_INTERNOS: EI, ESTADOS_GENERALES: EG, UNIDADES_EJECUTORAS: UE } = environment;

const RECHAZO = resolverTransicion(UE.RECTORIA, EI.EN_REVISION_JEFE, EVENTOS.RECHAZAR, ROLES.JEFE_RECTORIA)!;
const DECLINAR = resolverTransicion(UE.RECTORIA, EI.BORRADOR, EVENTOS.DECLINAR, ROLES.ABOGADO_RECTORIA)!;

describe('ModalMotivosRechazoComponent', () => {
  let component: ModalMotivosRechazoComponent;
  let fixture: ComponentFixture<ModalMotivosRechazoComponent>;
  let showConfirmAlert: jest.Mock;
  let postEstadoContrato: jest.Mock;
  let close: jest.Mock;

  function crear(data: any) {
    TestBed.configureTestingModule({
      declarations: [ModalMotivosRechazoComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
        { provide: AlertService, useValue: { showConfirmAlert } },
        { provide: ContratoGeneralMidService, useValue: { postEstadoContrato } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(ModalMotivosRechazoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    showConfirmAlert = jest.fn().mockResolvedValue({ value: true, isConfirmed: true });
    postEstadoContrato = jest.fn().mockReturnValue(of({ Data: { estado: { id: 55 } } }));
    close = jest.fn();
    crear({ contrato_general_id: 31, usuario_id: 7, rol: ROLES.JEFE_RECTORIA, transicion: RECHAZO });
  });

  afterEach(() => document.querySelectorAll('.cdk-overlay-popover').forEach((e) => e.remove()));

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('dentro de un diálogo en la capa superior, la confirmación se agrega en ese mismo host', async () => {
    const host = document.createElement('div');
    host.classList.add('cdk-overlay-popover');
    document.body.appendChild(host);
    host.appendChild(fixture.nativeElement);

    component.formObservaciones.setValue({ observaciones: 'PRUEBA 397: falta el soporte' });
    component.preguntarConfirmacionRechazo();
    await fixture.whenStable();

    expect(showConfirmAlert).toHaveBeenCalledWith('¿Está seguro(a) de rechazar el contrato?', undefined, host);
  });

  it('sin capa superior (navegador sin popover), la confirmación va al body como antes', () => {
    component.formObservaciones.setValue({ observaciones: 'Motivo' });
    component.preguntarConfirmacionRechazo();
    expect(showConfirmAlert).toHaveBeenCalledWith('¿Está seguro(a) de rechazar el contrato?', undefined, undefined);
  });

  it('al aceptar, registra en el MID el estado de la transición recibida con el motivo y cierra el modal', async () => {
    component.formObservaciones.setValue({ observaciones: '  PRUEBA 397: falta el soporte  ' });
    component.preguntarConfirmacionRechazo();
    await fixture.whenStable();

    expect(postEstadoContrato).toHaveBeenCalledWith(31, {
      usuario_id: 7,
      usuario_rol: ROLES.JEFE_RECTORIA,
      estado_parametro_id: EG.POR_SUSCRIBIR,
      estado_interno_parametro_id: EI.RECHAZADO,
      motivo: 'PRUEBA 397: falta el soporte',
    });
    expect(close).toHaveBeenCalledWith({ rechazado: true });
  });

  it('al cancelar, no registra nada', async () => {
    showConfirmAlert.mockResolvedValue({ value: false, isConfirmed: false });
    component.formObservaciones.setValue({ observaciones: 'Motivo' });
    component.preguntarConfirmacionRechazo();
    await fixture.whenStable();
    expect(postEstadoContrato).not.toHaveBeenCalled();
  });

  it.each(['', '   '])('exige el motivo: con «%s» no pide confirmación ni registra', (motivo) => {
    component.formObservaciones.setValue({ observaciones: motivo });
    component.preguntarConfirmacionRechazo();
    expect(showConfirmAlert).not.toHaveBeenCalled();
    expect(postEstadoContrato).not.toHaveBeenCalled();
    expect(component.formObservaciones.get('observaciones')?.touched).toBe(true);
  });

  it('si el MID rechaza la transición, cierra con el motivo que envía', async () => {
    postEstadoContrato.mockReturnValue(
      throwError(() => ({ status: 409, details: { Message: 'El estado del contrato cambió' } }))
    );
    component.formObservaciones.setValue({ observaciones: 'Motivo' });
    component.preguntarConfirmacionRechazo();
    await fixture.whenStable();
    expect(close).toHaveBeenCalledWith({ rechazado: false, mensaje: 'El estado del contrato cambió' });
  });

  describe('para declinar', () => {
    const textos = { etiqueta: 'Motivo de la declinación', boton: 'Declinar', confirmacion: '¿Declinar?' };

    beforeEach(() => {
      TestBed.resetTestingModule();
      crear({
        contrato_general_id: 40,
        usuario_id: 9,
        rol: ROLES.ABOGADO_RECTORIA,
        transicion: DECLINAR,
        textos,
      });
    });

    it('usa sus textos y registra DECLINADO', async () => {
      expect(fixture.nativeElement.textContent).toContain('Motivo de la declinación');
      expect(fixture.nativeElement.textContent).toContain('Declinar');

      component.formObservaciones.setValue({ observaciones: 'Proveedor desistió' });
      component.preguntarConfirmacionRechazo();
      await fixture.whenStable();

      expect(showConfirmAlert).toHaveBeenCalledWith('¿Declinar?', undefined, undefined);
      expect(postEstadoContrato).toHaveBeenCalledWith(
        40,
        expect.objectContaining({
          estado_parametro_id: EG.DECLINADO,
          estado_interno_parametro_id: EI.DECLINADO,
          motivo: 'Proveedor desistió',
        })
      );
    });
  });
});
