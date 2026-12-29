import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ContratoGeneralCrudService } from './contrato-general-crud.service';
import { PolizasService } from './polizas.service';

export const MENSAJE_FALTAN_AMPAROS =
  'Este contrato requiere póliza: guarde al menos un amparo en el paso de Garantías antes de finalizar o enviarlo a aprobación.';

export const MENSAJE_AMPAROS_NO_CONSULTADOS =
  'No se pudieron consultar los amparos del contrato. Intente de nuevo más tarde.';

const TIPOS_CONTRATO_ORDEN = new Set([6537, 6538]); // Orden de Servicio y Orden de Compra

export function aplicaPoliza(contrato: {
  tipo_compromiso_id?: number | null;
  tipo_contrato_id?: number | null;
  aplica_poliza?: boolean | null;
}): boolean {
  const esOrden =
    Number(contrato.tipo_compromiso_id) === environment.ORDEN_ID ||
    TIPOS_CONTRATO_ORDEN.has(Number(contrato.tipo_contrato_id));
  if (esOrden) {
    return contrato.aplica_poliza === true;
  }
  return true;
}

@Injectable({
  providedIn: 'root',
})
export class AmparosRequeridosService {
  private readonly crud = inject(ContratoGeneralCrudService);
  private readonly polizas = inject(PolizasService);

  /** Mensaje para el usuario si el contrato no puede finalizarse ni enviarse; null si puede. */
  motivoBloqueo(contratoId: number): Observable<string | null> {
    return this.crud.get(contratoId).pipe(
      map((respuesta: any) => {
        const data = respuesta?.Data ?? respuesta;
        return Array.isArray(data) ? data[0] : data;
      }),
      switchMap((contrato: any) => {
        if (!contrato) return of(MENSAJE_AMPAROS_NO_CONSULTADOS);
        if (!aplicaPoliza(contrato)) return of(null);
        return this.polizas.getAmparosPorContrato(contratoId).pipe(
          map((amparos: any) => {
            const lista = Array.isArray(amparos?.Data) ? amparos.Data : [];
            return lista.some((a: { activo?: boolean }) => a?.activo !== false) ? null : MENSAJE_FALTAN_AMPAROS;
          })
        );
      }),
      catchError(() => of(MENSAJE_AMPAROS_NO_CONSULTADOS))
    );
  }
}
