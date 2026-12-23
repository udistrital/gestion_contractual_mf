import { AbstractControl } from '@angular/forms';

/**
 * Al recargarse el contrato (por ejemplo, después de guardar otro paso), un paso no vuelve a
 * llenar su formulario si el usuario tiene cambios sin guardar (`dirty`) y el contrato es el
 * mismo que ya mostraba, o es el que se acaba de crear (antes no había contrato).
 * Otro contrato siempre se carga. Después de cargar o de guardar, el formulario queda sin
 * cambios (`markAsPristine`), así que la siguiente recarga trae lo guardado.
 */
export function conservarCambiosSinGuardar(
  form: AbstractControl,
  contratoMostrado: number | null | undefined,
  contratoNuevo: number | null | undefined
): boolean {
  if (!form.dirty) return false;
  return !contratoMostrado || contratoMostrado === contratoNuevo;
}
