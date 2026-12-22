import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { PolizasService } from '../../../../services/polizas.service';
import { Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import { fechaLocal } from '../../../../utils/fechas';
import { UserService } from '../../../../services/user.service';
import { leerErrorHttp } from '../../../../services/estados-poliza.service';
import { CodigoEstadoPoliza } from '../../../../types/estados-poliza.models';
import {
  ErrorSesionPoliza,
  rolRegistroDeSesion,
  usuarioDeSesion,
} from '../../sesion-poliza';

@Component({
  selector: 'app-datos-basicos',
  templateUrl: './datos-basicos.component.html',
  styleUrls: ['./datos-basicos.component.css'],
  standalone: false,
})
export class DatosBasicosComponent implements OnDestroy {
  @Input() set contratoId(value: string | null) {
    this._contratoId = value;
    this.polizaId = null;
    this.polizaForm.reset();
    if (value) {
      this.cargarPoliza(+value);
    }
  }
  get contratoId(): string | null {
    return this._contratoId;
  }
  private _contratoId: string | null = null;

  /** Unidad ejecutora del contrato: decide el rol de abogado que se envía (#447). */
  @Input() unidadEjecutoraId: number | null = null;

  /** Estado del acta (#447); en REGISTRADA se avisa que habrá que cargar el acta de nuevo. */
  @Input() estado: CodigoEstadoPoliza | null = null;

  /** Fuera de POR_REGISTRAR_ACTA, REGISTRADA y RECHAZADA la póliza es de solo lectura. */
  @Input() set editable(valor: boolean) {
    this._editable = valor;
    if (valor) {
      this.polizaForm.enable({ emitEvent: false });
    } else {
      this.polizaForm.disable({ emitEvent: false });
    }
  }
  get editable(): boolean {
    return this._editable;
  }
  private _editable = true;

  /** Bloquea el doble clic mientras se guarda. */
  guardando = false;

  /** Emite el id de la póliza guardada, para que amparo-contrato la vincule. */
  @Output() polizaGuardada = new EventEmitter<number>();
  /** Número guardado de la póliza, para identificarla en el acta (#447). */
  @Output() numeroPolizaGuardado = new EventEmitter<string | null>();

  polizaForm: FormGroup = this.createForm();
  polizaId: number | null = null;
  isLoading = false;
  private subscription = new Subscription();

  // TODO(#352): reemplazar por el catálogo real de aseguradoras cuando se
  // entregue el endpoint (ver docs/integracion-polizas-352.md).
  entidadesAseguradoras: any[] = [
    { name: 'Seguros del Estado', id: 1 },
    { name: 'Seguros Bolívar', id: 2 },
    { name: 'La Previsora Seguros', id: 3 },
    { name: 'Aseguradora Solidaria de Colombia', id: 4 },
  ];

  constructor(
    private fb: FormBuilder,
    private polizasService: PolizasService,
    private userService: UserService
  ) {}

  private createForm(): FormGroup {
    return this.fb.group({
      numero_poliza: ['', Validators.required],
      fecha_inicio: [null, Validators.required],
      fecha_fin: [null, Validators.required],
      fecha_expedicion: [null, Validators.required],
      fecha_aprobacion: [null, Validators.required],
      entidad_aseguradora_id: ['', Validators.required],
      descripcion: ['', Validators.required],
    });
  }

  private cargarPoliza(contratoGeneralId: number) {
    this.isLoading = true;
    this.subscription.add(
      this.polizasService.getPolizaPorContrato(contratoGeneralId).subscribe({
        next: (response: any) => {
          this.isLoading = false;
          const poliza = response?.Data?.[0];
          if (poliza) {
            const polizaId: number = poliza.id;
            this.polizaId = polizaId;
            this.polizaForm.patchValue({
              numero_poliza: poliza.numero_poliza,
              fecha_inicio: fechaLocal(poliza.fecha_inicio),
              fecha_fin: fechaLocal(poliza.fecha_fin),
              fecha_expedicion: fechaLocal(poliza.fecha_expedicion),
              fecha_aprobacion: fechaLocal(poliza.fecha_aprobacion),
              entidad_aseguradora_id: poliza.entidad_aseguradora_id,
              descripcion: poliza.descripcion,
            });
            this.numeroPolizaGuardado.emit(poliza.numero_poliza ?? null);
            this.polizaGuardada.emit(polizaId);
          }
        },
        error: () => {
          this.isLoading = false;
        },
      })
    );
  }

  async onSubmit() {
    if (this.guardando || !this.editable || !this.polizaForm.valid || !this.contratoId) {
      return;
    }
    this.guardando = true;
    try {
      await this.guardar();
    } finally {
      this.guardando = false;
    }
  }

  private async guardar() {
    let usuarioId: number;
    let usuarioRol: string;
    try {
      usuarioId = await usuarioDeSesion(this.userService);
      usuarioRol = await rolRegistroDeSesion(this.userService, this.unidadEjecutoraId);
    } catch (error) {
      const texto =
        error instanceof ErrorSesionPoliza ? error.message : 'No fue posible leer la sesión';
      Swal.fire({ icon: 'error', title: 'Error', text: texto });
      return;
    }

    if (this.polizaId && this.estado === 'REGISTRADA') {
      const confirmacion = await Swal.fire({
        icon: 'warning',
        title: '¿Actualizar la póliza?',
        text:
          'La póliza ya tiene el acta firmada cargada. Al actualizarla, el acta quedará ' +
          'desactualizada: la póliza vuelve a "Por registrar acta" y deberá generar, firmar ' +
          'y cargar el acta de nuevo.',
        showCancelButton: true,
        confirmButtonText: 'Actualizar',
        cancelButtonText: 'Cancelar',
      });
      if (!confirmacion.isConfirmed) return;
    }

    const formValue = this.polizaForm.value;
    const body = {
      contrato_general_id: Number(this.contratoId),
      numero_poliza: formValue.numero_poliza,
      fecha_inicio: this.toIsoDate(formValue.fecha_inicio),
      fecha_fin: this.toIsoDate(formValue.fecha_fin),
      fecha_expedicion: this.toIsoDate(formValue.fecha_expedicion),
      // La fecha de aprobación la digita el abogado (#447, punto 7).
      fecha_aprobacion: this.toIsoDate(formValue.fecha_aprobacion),
      entidad_aseguradora_id: formValue.entidad_aseguradora_id,
      descripcion: formValue.descripcion,
      usuario_id: usuarioId,
      usuario_rol: usuarioRol,
    };

    const request$ = this.polizaId
      ? this.polizasService.putPoliza(this.polizaId, body)
      : this.polizasService.postPoliza(body);

    try {
      const response: any = await firstValueFrom(request$);
      this.polizaId = response?.Data?.id ?? this.polizaId;
      const actaDesactualizada = response?.Data?.acta_desactualizada === true;
      Swal.fire({
        icon: actaDesactualizada ? 'warning' : 'success',
        title: actaDesactualizada ? 'Póliza actualizada' : 'Éxito',
        text: actaDesactualizada
          ? 'Póliza actualizada. El acta quedó desactualizada: genere, firme y cargue el acta de nuevo.'
          : 'Póliza guardada exitosamente',
      });
      if (this.polizaId) {
        this.numeroPolizaGuardado.emit(response?.Data?.numero_poliza ?? body.numero_poliza ?? null);
        this.polizaGuardada.emit(this.polizaId);
      }
    } catch (error: any) {
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Error al guardar la póliza: ' + leerErrorHttp(error).mensaje,
      });
      if (this.polizaId) {
        // El estado pudo cambiar (p. ej. 409): se vuelve a consultar.
        this.polizaGuardada.emit(this.polizaId);
      }
    }
  }

  private toIsoDate(value: Date | string | null): string | null {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    return date.toISOString();
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
  }
}
