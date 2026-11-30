import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalMotivosRechazoComponent } from './modal-motivos-rechazo.component';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { environment } from 'src/environments/environment';

describe('ModalMotivosRechazoComponent', () => {
  let component: ModalMotivosRechazoComponent;
  let fixture: ComponentFixture<ModalMotivosRechazoComponent>;
  let showConfirmAlert: jest.Mock;
  let postEstadoContrato: jest.Mock;
  let close: jest.Mock;
  let dataModal: Record<string, any>;

  beforeEach(() => {
    showConfirmAlert = jest.fn().mockResolvedValue({ value: true, isConfirmed: true });
    postEstadoContrato = jest.fn().mockReturnValue(of({ Data: { id: 55 } }));
    close = jest.fn();
    dataModal = {
      contrato_general_id: 31,
      usuario_id: 7,
      rol: 'JEFE_CONTRATACION_RECTOR',
      transicion: {
        destino: environment.ESTADOS_INTERNOS.RECHAZADO,
        estadoGeneral: environment.ESTADOS_GENERALES.POR_SUSCRIBIR,
      },
    };
    TestBed.configureTestingModule({
      declarations: [ModalMotivosRechazoComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: dataModal },
        { provide: MatDialogRef, useValue: { close } },
        { provide: AlertService, useValue: { showConfirmAlert } },
        { provide: ContratoGeneralCrudService, useValue: { postEstadoContrato } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(ModalMotivosRechazoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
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
    component.formObservaciones.setValue({ observaciones: 'PRUEBA 397: falta el soporte' });
    component.preguntarConfirmacionRechazo();
    expect(showConfirmAlert).toHaveBeenCalledWith('¿Está seguro(a) de rechazar el contrato?', undefined, undefined);
  });

  it('al aceptar, registra el rechazo con el motivo y cierra el modal', async () => {
    component.formObservaciones.setValue({ observaciones: 'PRUEBA 397: falta el soporte' });
    component.preguntarConfirmacionRechazo();
    await fixture.whenStable();

    expect(postEstadoContrato).toHaveBeenCalledWith(
      expect.objectContaining({
        contrato_general_id: { id: 31 },
        motivo: 'PRUEBA 397: falta el soporte',
        estado_interno_parametro_id: environment.ESTADOS_INTERNOS.RECHAZADO,
        estado_parametro_id: environment.ESTADOS_GENERALES.POR_SUSCRIBIR,
      })
    );
    expect(close).toHaveBeenCalledWith({ rechazado: true });
  });

  it('al cancelar, no registra nada', async () => {
    showConfirmAlert.mockResolvedValue({ value: false, isConfirmed: false });
    component.formObservaciones.setValue({ observaciones: 'PRUEBA 397: falta el soporte' });
    component.preguntarConfirmacionRechazo();
    await fixture.whenStable();
    expect(postEstadoContrato).not.toHaveBeenCalled();
  });

  it('sin motivo, o con solo espacios, no pide confirmación ni registra nada', () => {
    ['', '   '].forEach((observaciones) => {
      component.formObservaciones.setValue({ observaciones });
      component.preguntarConfirmacionRechazo();
    });
    expect(showConfirmAlert).not.toHaveBeenCalled();
    expect(postEstadoContrato).not.toHaveBeenCalled();
    expect(component.formObservaciones.get('observaciones')?.touched).toBe(true);
  });

  it('al declinar usa sus textos y registra el destino de la transición', async () => {
    dataModal['textos'] = { confirmacion: '¿Está seguro(a) de declinar el contrato?' };
    dataModal['transicion'] = {
      destino: environment.ESTADOS_INTERNOS.DECLINADO,
      estadoGeneral: environment.ESTADOS_GENERALES.DECLINADO,
    };
    component.formObservaciones.setValue({ observaciones: 'Desistimiento del proveedor' });

    component.preguntarConfirmacionRechazo();
    await fixture.whenStable();

    expect(showConfirmAlert).toHaveBeenCalledWith(
      '¿Está seguro(a) de declinar el contrato?',
      undefined,
      undefined
    );
    expect(postEstadoContrato).toHaveBeenCalledWith(
      expect.objectContaining({
        estado_interno_parametro_id: environment.ESTADOS_INTERNOS.DECLINADO,
        estado_parametro_id: environment.ESTADOS_GENERALES.DECLINADO,
      })
    );
  });
});
