import { Component, ElementRef, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatDialog } from '@angular/material/dialog';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralMidService, motivoDelMid } from 'src/app/services/contrato-general-mid.service';
import { CambioEstadoContrato } from 'src/app/types/types';
import { TransicionEstado } from 'src/app/utils/maquina-estados';

/** Textos del modal para usarlo en otra acción con motivo, como Declinar. */
export interface TextosModalMotivos {
  etiqueta: string;
  boton: string;
  confirmacion: string;
}

const TEXTOS_RECHAZO: TextosModalMotivos = {
  etiqueta: 'Motivos de rechazo',
  boton: 'Rechazar',
  confirmacion: '¿Está seguro(a) de rechazar el contrato?',
};

export interface DatosModalMotivos {
  contrato_general_id: number;
  usuario_id: number;
  rol: string;
  /** Transición de la máquina de estados que se registra (rechazar o declinar). */
  transicion: TransicionEstado;
  textos?: TextosModalMotivos;
}

/** `rechazado` se conserva por compatibilidad: indica que se registró el estado. */
export interface ResultadoModalMotivos {
  rechazado: boolean;
  mensaje?: string;
}

@Component({
    selector: 'app-modal-motivos-rechazo',
    templateUrl: './modal-motivos-rechazo.component.html',
    styleUrls: ['./modal-motivos-rechazo.component.css'],
    standalone: false
})
export class ModalMotivosRechazoComponent implements OnInit {
  formObservaciones!: FormGroup;
  textos: TextosModalMotivos = TEXTOS_RECHAZO;

  constructor(
    @Inject(MAT_DIALOG_DATA) public dataModal: DatosModalMotivos,
    public dialogRef: MatDialogRef<ModalMotivosRechazoComponent>,
    public dialog: MatDialog,
    private alertService: AlertService,
    private fb: FormBuilder,
    private contratoGeneralMidService: ContratoGeneralMidService,
    private elementRef: ElementRef<HTMLElement>
  ) {}

  ngOnInit() {
    this.textos = this.dataModal.textos ?? TEXTOS_RECHAZO;
    this.iniciarFormObservaciones();
  }

  iniciarFormObservaciones() {
    this.formObservaciones = this.fb.group({
      observaciones: ['', Validators.required],
    });
  }

  /** El motivo es obligatorio; un texto de solo espacios no cuenta. */
  private motivo(): string {
    return String(this.formObservaciones.get('observaciones')?.value ?? '').trim();
  }

  preguntarConfirmacionRechazo() {
    if (!this.motivo()) {
      this.formObservaciones.get('observaciones')?.setValue('');
      this.formObservaciones.markAllAsTouched();
      return;
    }
    // El CDK muestra el diálogo en la capa superior del navegador (popover), por encima de cualquier
    // z-index: la confirmación se agrega en el mismo host para que quede encima del modal y reciba el clic.
    const capaDelDialogo = this.elementRef.nativeElement.closest<HTMLElement>('.cdk-overlay-popover') ?? undefined;
    this.alertService
      .showConfirmAlert(this.textos.confirmacion, undefined, capaDelDialogo)
      .then((confirmado) => {
        if (!confirmado.value) {
          return;
        }
        this.rechazarContrato();
      });
  }

  // El estado sale de la transición recibida y se registra en el MID, que la valida.
  rechazarContrato() {
    const { transicion } = this.dataModal;
    const cambio: CambioEstadoContrato = {
      usuario_id: this.dataModal.usuario_id,
      usuario_rol: this.dataModal.rol,
      estado_parametro_id: transicion.estadoGeneral,
      estado_interno_parametro_id: transicion.destino,
      motivo: this.motivo(),
    };
    this.contratoGeneralMidService
      .postEstadoContrato(this.dataModal.contrato_general_id, cambio)
      .subscribe({
        next: (res: any) => {
          const resultado: ResultadoModalMotivos = { rechazado: Boolean(res?.Data?.estado?.id) };
          this.dialogRef.close(resultado);
        },
        error: (error: any) => {
          const resultado: ResultadoModalMotivos = {
            rechazado: false,
            mensaje: motivoDelMid(error, 'No fue posible registrar el estado del contrato'),
          };
          this.dialogRef.close(resultado);
        },
      });
  }
}
