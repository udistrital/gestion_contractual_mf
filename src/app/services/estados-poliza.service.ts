import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { RequestManager } from '../managers/requestManager';
import { ApiResponse } from '../types/types';
import {
  CambioEstadoPoliza,
  ConsultaEstadosPoliza,
  ResultadoEventoPoliza,
} from '../types/estados-poliza.models';

@Injectable({
  providedIn: 'root',
})
export class EstadosPolizaService {
  constructor(private requestManager: RequestManager) {}

  consultar(polizaId: number): Observable<ApiResponse<ConsultaEstadosPoliza>> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.get<ApiResponse<ConsultaEstadosPoliza>>(
      `polizas/estados?poliza_id=${polizaId}`
    );
  }

  /** Sin alerta genérica: quien llama muestra `Message` y `Data` del MID. */
  registrarEvento(
    polizaId: number,
    cambio: CambioEstadoPoliza
  ): Observable<ApiResponse<ResultadoEventoPoliza>> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.post(
      `polizas/estados?poliza_id=${polizaId}`,
      cambio,
      'todos'
    ) as unknown as Observable<ApiResponse<ResultadoEventoPoliza>>;
  }
}

/**
 * Status y cuerpo de un error del RequestManager: `post`/`put` lo entregan como
 * ErrorResponse (`details` es el cuerpo) y `get` como HttpErrorResponse (`error`).
 */
export function leerErrorHttp(error: any): { status: number; cuerpo: any; mensaje: string } {
  const cuerpo = error?.details ?? error?.error ?? null;
  const mensaje =
    (typeof cuerpo?.Message === 'string' && cuerpo.Message) ||
    (Array.isArray(cuerpo?.message) ? cuerpo.message.join('. ') : cuerpo?.message) ||
    error?.message ||
    'Ocurrió un error inesperado';
  return { status: Number(error?.status ?? 0), cuerpo, mensaje };
}
