import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { RequestManager } from '../managers/requestManager';
import { ApiResponse } from '../types/types';
import {
  CambioEstadoPoliza,
  ConsultaEstadosPoliza,
  ResultadoEventoPoliza,
} from '../types/estados-poliza.models';

/**
 * Estados del acta de aprobación de póliza en gestion_contractual_mid (#447):
 * `GET` y `POST /polizas/estados?poliza_id=`.
 */
@Injectable({
  providedIn: 'root',
})
export class EstadosPolizaService {
  constructor(private requestManager: RequestManager) {}

  /** Estado actual, historial, acta vigente y acciones del usuario de la sesión. */
  consultar(polizaId: number): Observable<ApiResponse<ConsultaEstadosPoliza>> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.get<ApiResponse<ConsultaEstadosPoliza>>(
      `polizas/estados?poliza_id=${polizaId}`
    );
  }

  /**
   * Registra un evento. Los errores los maneja quien llama (sin la alerta genérica),
   * porque el MID explica en `Message` y `Data` qué pasó (p. ej. el 502 de aprobar con
   * `pendiente`).
   */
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
