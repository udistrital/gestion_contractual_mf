import { Component, Inject, OnInit, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import {
  ValidacionResponsablesContrato,
  ValidacionResponsablesService,
} from 'src/app/services/validacion-responsables.service';

export type ModoValidacionResponsables =
  | 'edicion'
  | 'clausulas'
  | 'envio_revision'
  | 'aprobacion';

export interface ModalValidacionResponsablesData {
  modo: ModoValidacionResponsables;
  contratoId: number;
  numeroContrato?: string;
  validacion?: ValidacionResponsablesContrato;
  estadoInternoActual?: number | null;
  historialEstados?: number[];
}

export interface ModalValidacionResponsablesResultado {
  confirmado: boolean;
}

@Component({
  selector: 'app-modal-validacion-responsables',
  templateUrl: './modal-validacion-responsables.component.html',
  styleUrls: ['./modal-validacion-responsables.component.css'],
  standalone: false,
})
export class ModalValidacionResponsablesComponent implements OnInit {
  private readonly validacionService = inject(ValidacionResponsablesService);

  cargando = false;
  validacion: ValidacionResponsablesContrato | null = null;
  errorCarga = false;

  constructor(
    public dialogRef: MatDialogRef<ModalValidacionResponsablesComponent>,
    @Inject(MAT_DIALOG_DATA) public data: ModalValidacionResponsablesData
  ) {}

  ngOnInit(): void {
    if (this.data.validacion) {
      this.validacion = this.data.validacion;
      return;
    }
    this.cargarValidacion();
  }

  private cargarValidacion(): void {
    this.cargando = true;
    this.errorCarga = false;
    this.validacionService
      .validarContrato(this.data.contratoId, {
        numeroContrato: this.data.numeroContrato,
        estadoInternoActual: this.data.estadoInternoActual,
        historialEstados: this.data.historialEstados,
      })
      .subscribe({
        next: (resultado) => {
          this.validacion = resultado;
          this.errorCarga = resultado.errorConsulta;
          this.cargando = false;
        },
        error: () => {
          this.errorCarga = true;
          this.cargando = false;
        },
      });
  }

  get titulo(): string {
    if (this.data.modo === 'edicion') {
      return 'Cambios o vencimiento detectados en responsables';
    }
    return 'Verificación de vigencia de Ordenador y Supervisores';
  }

  get subtitulo(): string {
    const ref = this.data.numeroContrato || `ID #${this.data.contratoId}`;
    switch (this.data.modo) {
      case 'edicion':
        return `Contrato ${ref} · Revise la vigencia antes de editar`;
      case 'clausulas':
        return `Contrato ${ref} · Antes de guardar el clausulado`;
      case 'envio_revision':
        return `Contrato ${ref} · Antes de enviar a revisión`;
      case 'aprobacion':
        return `Contrato ${ref} · Antes de aprobar el contrato`;
    }
  }

  get textoConfirmar(): string {
    switch (this.data.modo) {
      case 'edicion':
        return 'Entendido, continuar editando';
      case 'clausulas':
        return 'Aceptar y guardar';
      case 'envio_revision':
        return 'Aceptar y continuar';
      case 'aprobacion':
        return 'Aceptar y aprobar';
    }
  }

  get mostrarCancelar(): boolean {
    return this.data.modo !== 'edicion';
  }

  get tieneAlerta(): boolean {
    return Boolean(this.validacion?.hayCambios || this.validacion?.hayVencidos);
  }

  cancelar(): void {
    this.dialogRef.close({ confirmado: false } as ModalValidacionResponsablesResultado);
  }

  confirmar(): void {
    if (this.cargando) return;
    this.dialogRef.close({ confirmado: true } as ModalValidacionResponsablesResultado);
  }
}
