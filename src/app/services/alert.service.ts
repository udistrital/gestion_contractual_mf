import { Injectable } from '@angular/core';
// @ts-ignore
import Swal, { SweetAlertResult } from 'sweetalert2';

@Injectable({
  providedIn: 'root',
})
export class AlertService {
  constructor() {}

  /**
   * Opciones para mostrar la alerta dentro de `target` (ver showConfirmAlert). Sin target,
   * la alerta va al body, como siempre.
   */
  private enCapa(target?: HTMLElement) {
    return target
      ? { target, didOpen: () => Swal.getContainer()?.style.setProperty('pointer-events', 'auto') }
      : {};
  }

  showAlert(text: string, title: string = "", target?: HTMLElement) {
    Swal.fire({
      ...this.enCapa(target),
      icon: 'info',
      title: title,
      text: text,
      confirmButtonText: 'Aceptar',
      customClass: {
        confirmButton: 'alertaConfirmarBoton',
        cancelButton: 'alertaCancelarBoton',
        icon: 'alertaIconoWarn',
      },
    });
  }

  showSuccessAlert(
    text: string,
    title: string = 'Operación exitosa',
    target?: HTMLElement
  ): Promise<SweetAlertResult> {
    return Swal.fire({
      ...this.enCapa(target),
      icon: 'success',
      title: title,
      text: text,
      confirmButtonText: 'Aceptar',
      customClass: {
        confirmButton: 'alertaConfirmarBoton',
        cancelButton: 'alertaCancelarBoton',
        icon: 'alertaIconoSuccess',
      },
    });
  }

  showSuccessChoiceAlert(
    text: string,
    title: string = 'Operación exitosa',
    confirmButtonText: string = 'Terminar edición',
    cancelButtonText: string = 'Seguir editando'
  ): Promise<SweetAlertResult> {
    return Swal.fire({
      icon: 'success',
      title,
      text,
      showCancelButton: true,
      confirmButtonText,
      cancelButtonText,
      reverseButtons: true,
      customClass: {
        confirmButton: 'alertaConfirmarBoton',
        cancelButton: 'alertaCancelarBoton',
        icon: 'alertaIconoSuccess',
      },
    });
  }

  showErrorAlert(text: string, title: string = 'Error', target?: HTMLElement) {
    Swal.fire({
      ...this.enCapa(target),
      icon: 'error',
      title: title,
      text: text,
      confirmButtonText: 'Aceptar',
      customClass: {
        confirmButton: 'alertaConfirmarBoton',
        cancelButton: 'alertaCancelarBoton',
      },
    });
  }

  /**
   * `target`: elemento donde se agrega la alerta. Desde un MatDialog se pasa el host del overlay, que el CDK
   * muestra en la capa superior del navegador (popover); en el body la alerta quedaría debajo del diálogo.
   * Ese host desactiva pointer-events y la alerta lo heredaría: al abrir, se reactivan en su contenedor.
   */
  showConfirmAlert(text: string, title: string = 'Atención', target?: HTMLElement): Promise<SweetAlertResult> {
    return Swal.fire({
      ...this.enCapa(target),
      title: title,
      text: text,
      icon: 'warning',
      showCancelButton: true,
      cancelButtonText: 'Cancelar',
      confirmButtonText: 'Aceptar',
      customClass: {
        confirmButton: 'alertaConfirmarBoton',
        cancelButton: 'alertaCancelarBoton',
        icon: 'alertaIconoConfirmacion',
      },
    });
  }

  showAlertHTML(text: string, title: string = 'Atención') {
    Swal.fire({
      title: title,
      html: text,
      icon: 'warning',
      confirmButtonText: 'Aceptar',
      customClass: {
        confirmButton: 'alertaConfirmarBoton',
        cancelButton: 'alertaCancelarBoton',
        icon: 'alertaIconoConfirmacion',
      },
    });
  }
}
