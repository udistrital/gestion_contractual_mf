import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
} from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AlertService } from 'src/app/services/alert.service';
import {
  EstadosPolizaService,
  leerErrorHttp,
} from 'src/app/services/estados-poliza.service';
import { PolizasService } from 'src/app/services/polizas.service';
import { UserService } from 'src/app/services/user.service';
import {
  AccionPoliza,
  ConsultaEstadosPoliza,
  DocumentoActaPoliza,
  etiquetaAccionPoliza,
  MAXIMO_MOTIVO_POLIZA,
  nombreEstadoPoliza,
  nombreRolPoliza,
} from 'src/app/types/estados-poliza.models';
import { abrirVentanaPdf, mostrarPdfEnVentana } from 'src/app/utils/visor-pdf';
import { conPuntoFinal } from 'src/app/utils/textos';
import { ErrorSesionPoliza, usuarioDeSesion } from '../sesion-poliza';
import {
  descargarPdf,
  huellaArchivo,
  leerPdfBase64,
  validarArchivoPdf,
} from './archivo-pdf';

/** Acta ya subida al gestor documental que el MID aún no registró (para reintentar). */
interface ActaSubida {
  clave: string;
  documento: DocumentoActaPoliza;
}

/**
 * Estado, historial, acta vigente y acciones del acta de aprobación de la póliza (#447).
 * Solo muestra las acciones que responde el MID; después de cada acción, y ante un 409,
 * vuelve a consultar el estado.
 */
@Component({
  selector: 'app-acta-poliza',
  templateUrl: './acta-poliza.component.html',
  styleUrls: ['./acta-poliza.component.css'],
  standalone: false,
})
export class ActaPolizaComponent implements OnChanges {
  @Input() polizaId: number | null = null;
  /** Número de la póliza, para que el usuario sepa de cuál es el acta que descarga y carga. */
  @Input() numeroPoliza: string | null = null;
  @Input() contratoId: number | string | null = null;
  /** Cambia cuando el contenedor sabe que el estado pudo cambiar (p. ej. tras editar). */
  @Input() version = 0;
  @Output() consultaCargada = new EventEmitter<ConsultaEstadosPoliza | null>();

  readonly maximoMotivo = MAXIMO_MOTIVO_POLIZA;
  readonly nombreEstado = nombreEstadoPoliza;
  readonly nombreRol = nombreRolPoliza;
  readonly etiqueta = etiquetaAccionPoliza;

  consulta: ConsultaEstadosPoliza | null = null;
  cargando = false;
  errorConsulta: string | null = null;
  /** Bloquea el doble clic: una acción a la vez. */
  ejecutando = false;
  consultandoActa = false;
  /** Acción con formulario abierto (documento o motivo). */
  accionAbierta: AccionPoliza | null = null;
  archivo: File | null = null;
  errorArchivo: string | null = null;
  motivo = new FormControl('', [
    Validators.required,
    Validators.maxLength(MAXIMO_MOTIVO_POLIZA),
  ]);
  private actaSubida: ActaSubida | null = null;

  constructor(
    private estadosPoliza: EstadosPolizaService,
    private polizasService: PolizasService,
    private userService: UserService,
    private alertService: AlertService,
    private elementRef: ElementRef<HTMLElement>
  ) {}

  /**
   * Dentro de un MatDialog (detalle de la póliza) las alertas se muestran en la capa del
   * diálogo; en el body quedarían debajo y no se podrían usar.
   */
  private get capa(): HTMLElement | undefined {
    return this.elementRef.nativeElement.closest<HTMLElement>('.cdk-overlay-popover') ?? undefined;
  }

  /** Cómo se nombra la póliza en pantalla: por su número, o por su id si no lo tiene. */
  get nombrePoliza(): string {
    return this.numeroPoliza?.trim()
      ? `N.º ${this.numeroPoliza.trim()}`
      : `(id ${this.polizaId})`;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['polizaId'] || changes['version']) {
      this.cerrarFormulario();
      void this.cargar();
    }
  }

  get historialReciente() {
    return [...(this.consulta?.historial ?? [])].reverse();
  }

  async cargar(): Promise<void> {
    if (!this.polizaId) {
      this.consulta = null;
      this.consultaCargada.emit(null);
      return;
    }
    this.cargando = true;
    this.errorConsulta = null;
    try {
      const respuesta = await firstValueFrom(this.estadosPoliza.consultar(this.polizaId));
      this.consulta = respuesta?.Data ?? null;
    } catch (error) {
      this.consulta = null;
      this.errorConsulta = `No fue posible consultar el estado de la póliza: ${leerErrorHttp(error).mensaje}`;
    } finally {
      this.cargando = false;
    }
    if (this.accionAbierta && !this.sigueDisponible(this.accionAbierta)) {
      this.cerrarFormulario();
    }
    this.consultaCargada.emit(this.consulta);
  }

  /** Abre el formulario de la acción o, si no pide nada, la ejecuta con confirmación. */
  async elegir(accion: AccionPoliza): Promise<void> {
    if (this.ejecutando) return;
    if (accion.requiere_documento || accion.requiere_motivo) {
      if (this.accionAbierta !== accion) {
        this.cerrarFormulario();
        this.accionAbierta = accion;
      }
      return;
    }
    const confirmacion = await this.alertService.showConfirmAlert(
      `¿Confirma "${this.etiqueta(accion)}"? La póliza pasará a "${this.nombreEstado(accion.siguiente ?? accion.destino)}".`,
      'Atención',
      this.capa
    );
    if (confirmacion?.isConfirmed) {
      await this.ejecutar(accion);
    }
  }

  cerrarFormulario(): void {
    this.accionAbierta = null;
    this.archivo = null;
    this.errorArchivo = null;
    this.motivo.reset('');
  }

  seleccionarArchivo(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0] ?? null;
    this.errorArchivo = validarArchivoPdf(archivo);
    this.archivo = this.errorArchivo ? null : archivo;
    if (this.errorArchivo) input.value = '';
  }

  /** Confirma y envía la acción del formulario abierto. */
  async enviarFormulario(): Promise<void> {
    const accion = this.accionAbierta;
    if (!accion || this.ejecutando) return;
    if (accion.requiere_documento) {
      this.errorArchivo = validarArchivoPdf(this.archivo);
      if (this.errorArchivo) return;
    }
    if (accion.requiere_motivo) {
      this.motivo.setValue((this.motivo.value ?? '').trim());
      this.motivo.markAsTouched();
      if (this.motivo.invalid) return;
    }
    const confirmacion = await this.alertService.showConfirmAlert(
      accion.requiere_documento
        ? `Se cargará "${this.archivo?.name}" como acta firmada de la póliza ${this.nombrePoliza} y la póliza pasará a "${this.nombreEstado(accion.siguiente ?? accion.destino)}".`
        : `La póliza pasará a "${this.nombreEstado(accion.destino)}" con el motivo indicado.`,
      `¿${this.etiqueta(accion)}?`,
      this.capa
    );
    if (confirmacion?.isConfirmed) {
      await this.ejecutar(accion);
    }
  }

  /**
   * Orden: usuario de la sesión → (si aplica) PDF al gestor documental → evento en el MID.
   * Si el gestor falla, no se llama al MID. Si el MID falla, se conserva la referencia del
   * documento subido para reintentar sin subirlo otra vez.
   */
  async ejecutar(accion: AccionPoliza): Promise<void> {
    if (this.ejecutando || !this.polizaId) return;
    this.ejecutando = true;
    try {
      const usuarioId = await usuarioDeSesion(this.userService);
      const documento = accion.requiere_documento
        ? await this.subirActa(accion)
        : undefined;
      if (accion.requiere_documento && !documento) return;

      const respuesta = await firstValueFrom(
        this.estadosPoliza.registrarEvento(this.polizaId, {
          evento: accion.evento,
          usuario_id: usuarioId,
          usuario_rol: accion.rol,
          ...(accion.requiere_motivo && { motivo: (this.motivo.value ?? '').trim() }),
          ...(documento && { documento }),
        })
      );
      this.actaSubida = null;
      this.cerrarFormulario();
      await this.alertService.showSuccessAlert(
        `La póliza quedó en "${this.nombreEstado(respuesta?.Data?.estado?.codigo)}".`,
        'Operación exitosa',
        this.capa
      );
    } catch (error) {
      this.informarError(error);
    } finally {
      this.ejecutando = false;
      await this.cargar();
    }
  }

  /** Acta vigente en el visor del navegador. */
  verActaVigente(): void {
    const acta = this.consulta?.acta;
    if (!acta?.documento_enlace) return;
    const ventana = abrirVentanaPdf('Acta de aprobación de póliza');
    if (!ventana) {
      this.alertService.showErrorAlert(
        'El navegador bloqueó la ventana emergente. Permítala e intente de nuevo.',
        'Error',
        this.capa
      );
      return;
    }
    this.consultandoActa = true;
    this.polizasService.getDocumentoGestor(acta.documento_enlace).subscribe({
      next: (doc: any) => {
        this.consultandoActa = false;
        if (!doc?.file) {
          ventana.close();
          this.alertService.showErrorAlert('No fue posible obtener el acta del gestor documental.', 'Error', this.capa);
          return;
        }
        mostrarPdfEnVentana(ventana, doc.file);
      },
      error: () => {
        this.consultandoActa = false;
        ventana.close();
        this.alertService.showErrorAlert('Error al consultar el acta en el gestor documental.', 'Error', this.capa);
      },
    });
  }

  /**
   * PDF que se firma por fuera: el abogado genera el acta con los datos registrados; el
   * jefe descarga la vigente (firmada por el abogado) para agregar su firma.
   */
  async descargarParaFirmar(accion: AccionPoliza): Promise<void> {
    if (this.consultandoActa) return;
    this.consultandoActa = true;
    try {
      let base64: string | null = null;
      if (accion.evento === 'registrar-acta') {
        const acta: any = await firstValueFrom(
          this.polizasService.getActaAprobacionPoliza(
            Number(this.contratoId),
            Number(this.polizaId)
          )
        );
        // Los errores de la minuta llegan en el cuerpo (Status) o como error HTTP.
        base64 = acta?.Success && acta?.Data ? acta.Data : null;
        if (!base64) throw new Error(acta?.Message || 'error desconocido');
      } else {
        const enlace = this.consulta?.acta?.documento_enlace;
        if (!enlace) throw new Error('La póliza no tiene un acta vigente');
        const doc: any = await firstValueFrom(this.polizasService.getDocumentoGestor(enlace));
        base64 = doc?.file ?? null;
        if (!base64) throw new Error('No fue posible obtener el acta del gestor documental');
      }
      descargarPdf(base64, `acta-aprobacion-poliza-${this.polizaId}.pdf`);
    } catch (error) {
      this.alertService.showErrorAlert(
        `No se descargó el acta de la póliza ${this.nombrePoliza}: ${conPuntoFinal(leerErrorHttp(error).mensaje)}`,
        'Error',
        this.capa
      );
    } finally {
      this.consultandoActa = false;
    }
  }

  private async subirActa(accion: AccionPoliza): Promise<DocumentoActaPoliza | null> {
    const archivo = this.archivo;
    const error = validarArchivoPdf(archivo);
    if (error || !archivo) {
      this.errorArchivo = error;
      return null;
    }
    const clave = `${accion.evento}|${accion.actor}|${huellaArchivo(archivo)}`;
    if (this.actaSubida?.clave === clave) {
      return this.actaSubida.documento;
    }

    let base64: string;
    try {
      base64 = await leerPdfBase64(archivo);
    } catch (e) {
      this.errorArchivo = (e as Error).message;
      return null;
    }

    let subida: any;
    try {
      subida = await firstValueFrom(
        this.polizasService.subirActaFirmada(
          Number(this.contratoId),
          this.polizaId as number,
          base64,
          accion.actor === 'jefe' ? 'abogado y jefe' : 'abogado'
        )
      );
    } catch {
      subida = null;
    }
    if (subida?.Status !== '200' || !subida?.res?.Id || !subida?.res?.Enlace) {
      this.alertService.showErrorAlert(
        'No se pudo guardar el acta en el gestor documental. No se registró ningún cambio en la póliza; intente de nuevo.',
        'Error',
        this.capa
      );
      return null;
    }
    this.actaSubida = {
      clave,
      documento: { documento_id: Number(subida.res.Id), documento_enlace: String(subida.res.Enlace) },
    };
    return this.actaSubida.documento;
  }

  private informarError(error: unknown): void {
    if (error instanceof ErrorSesionPoliza) {
      this.alertService.showErrorAlert(error.message, 'Error', this.capa);
      return;
    }
    const { status, cuerpo, mensaje } = leerErrorHttp(error);
    if (status === 502 && cuerpo?.Data?.pendiente === 'EN_REVISION_SUPERVISOR') {
      this.alertService.showAlert(
        'La aprobación del jefe quedó registrada, pero la póliza no pasó a revisión del supervisor. ' +
          'Use "Reintentar aprobación" para completarla.',
        'Aprobación incompleta',
        this.capa
      );
      return;
    }
    if (status === 409) {
      this.alertService.showAlert(
        `${conPuntoFinal(mensaje)} Se actualizó el estado de la póliza.`,
        'La póliza cambió',
        this.capa
      );
      return;
    }
    const reintento = this.actaSubida
      ? ' El acta ya quedó en el gestor documental: al reintentar no se vuelve a subir.'
      : '';
    this.alertService.showErrorAlert(`${conPuntoFinal(mensaje)}${reintento}`, 'Error', this.capa);
  }

  private sigueDisponible(accion: AccionPoliza): boolean {
    return (this.consulta?.acciones ?? []).some(
      (a) =>
        a.evento === accion.evento &&
        a.actor === accion.actor &&
        a.requiere_documento === accion.requiere_documento
    );
  }
}
