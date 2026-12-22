import { Injectable, Optional } from '@angular/core';
import { RequestManager } from '../managers/requestManager';
import { Observable, forkJoin, map } from 'rxjs';
import { GestorDocumentalService } from './gestor-documental.service';
import { environment } from '../../environments/environment';
import { ApiResponse, AmparoPolizaDto, ConsultaCrud } from '../types/types';
import { rutaConsulta } from './contrato-general-crud.service';
import { RECURSOS_CRUD } from '../core/constants/recursos-crud';
import { EstadosSinAlerta } from '../managers/errorManager';

/**
 * Consume pólizas y amparos a través de gestion_contractual_mid (endpoints
 * `polizas`, `amparos-polizas` y `amparos-contratos`). El MID reenvía a
 * gestion_contractual_crud con las mismas rutas, query, body y respuesta.
 * Actualización #360: antes `polizas` y `amparos-polizas` se consumían
 * directo en gestion_contractual_crud (#352).
 */
@Injectable({
  providedIn: 'root',
})
export class PolizasService {
  constructor(
    private requestManager: RequestManager,
    @Optional() private gestorDocumentalService?: GestorDocumentalService
  ) {}

  // --- amparos-polizas (gestion_contractual_mid) ---

  getAmparosPorContrato(contratoGeneralId: number): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    const query = encodeURIComponent(
      JSON.stringify({ contrato_general_id: contratoGeneralId, activo: true })
    );
    return this.requestManager.get(
      `amparos-polizas?query=${query}&limit=0&sortBy=id&orderBy=ASC`
    );
  }

  postAmparos(amparos: any[]): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.post('amparos-polizas', amparos);
  }

  /**
   * `estadosSinAlerta: 'todos'` lo usa el registro de póliza, que informa el error del MID
   * (p. ej. el 409 de una póliza con el acta en curso, #447); por defecto, como siempre.
   */
  putAmparo(id: number, amparo: any, estadosSinAlerta: EstadosSinAlerta = []): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.put(`amparos-polizas/${id}`, amparo, estadosSinAlerta);
  }

  deleteAmparo(id: number): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.delete('amparos-polizas', id);
  }

  // --- polizas (gestion_contractual_mid) ---

  getPolizaPorContrato(contratoGeneralId: number): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    const query = encodeURIComponent(
      JSON.stringify({ contrato_general_id: contratoGeneralId, activo: true })
    );
    return this.requestManager.get(`polizas?query=${query}&limit=1`);
  }
  
  /** amparo_poliza del CRUD; el filtro lo arma quien consume. */
  getAmparos(consulta: ConsultaCrud): Observable<ApiResponse<AmparoPolizaDto[]>> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_CRUD_SERVICE');
    return this.requestManager.get(rutaConsulta(RECURSOS_CRUD.amparoPoliza, consulta));
  }

  /**
   * Crea la póliza en el MID (#447: con usuario_id y usuario_rol). Los errores los maneja
   * quien llama, para mostrar el mensaje del MID (p. ej. contrato fuera de 6817).
   */
  postPoliza(poliza: any): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.post('polizas', poliza, 'todos');
  }

  /** Actualiza la póliza (#447: en REGISTRADA responde acta_desactualizada). */
  putPoliza(id: number, poliza: any): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.put(`polizas/${id}`, poliza, 'todos');
  }

  /**
   * Contratos de la vigencia a los que se puede registrar póliza (#447): los de Rectoría
   * solo si su estado actual es MINUTA_APROBADA (6817); los de otras unidades (IDEXUD),
   * como hoy. Dos consultas en total, no una por contrato.
   */
  getContratosParaPoliza(
    vigenciaId: number
  ): Observable<{ id: number; unidadEjecutoraId: number | null }[]> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_CRUD_SERVICE');
    const contratos$ = this.requestManager.get<any>(
      rutaConsulta(RECURSOS_CRUD.contratoGeneral, {
        query: `vigencia_id:${vigenciaId},activo:true`,
        fields: 'Id,UnidadEjecutoraId',
        limit: 0,
      })
    );
    this.requestManager.setPath('GESTION_CONTRACTUAL_CRUD_SERVICE');
    const enMinutaAprobada$ = this.requestManager.get<any>(
      rutaConsulta(RECURSOS_CRUD.estadoContrato, {
        query: `estado_interno_parametro_id:${environment.ESTADOS_INTERNOS.MINUTA_APROBADA},actual:true,activo:true`,
        limit: 0,
      })
    );
    return forkJoin({ contratos: contratos$, estados: enMinutaAprobada$ }).pipe(
      map(({ contratos, estados }) => {
        const filas = (respuesta: any): any[] =>
          (Array.isArray(respuesta?.Data) ? respuesta.Data : []).filter(
            (fila: any) => fila && Object.keys(fila).length > 0
          );
        const aprobados = new Set(
          filas(estados).map((e) => Number(e.contrato_general_id?.id ?? e.contrato_general_id))
        );
        return filas(contratos)
          .map((c) => ({
            id: Number(c.Id ?? c.id),
            unidadEjecutoraId:
              c.UnidadEjecutoraId ?? c.unidad_ejecutora_id ?? null,
          }))
          .filter(
            (c) =>
              Number(c.unidadEjecutoraId) !== environment.UNIDADES_EJECUTORAS.RECTORIA ||
              aprobados.has(c.id)
          )
          .sort((a, b) => a.id - b.id);
      })
    );
  }

  // --- amparos-contratos (gestion_contractual_mid) ---

  getAmparosContratoMid(id: string | number | null): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.get(`amparos-contratos/${id}`);
  }

  // --- acta de aprobación de póliza (minuta_contractual_mid) ---

  /**
   * PDF (base64) del acta de la póliza `polizaId` con sus amparos ya registrados. El
   * contrato puede tener varias pólizas: sin `poliza_id` la minuta no sabe cuál usar (#447).
   */
  getActaAprobacionPoliza(contratoGeneralId: number, polizaId: number): Observable<any> {
    this.requestManager.setPath('MINUTA_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.get(
      `acta-poliza/contratos/${contratoGeneralId}?poliza_id=${polizaId}`
    );
  }

  /**
   * PDF (base64) de borrador del acta, con las filas de amparos tal como están
   * en pantalla (aún sin registrar).
   */
  getBorradorActaAprobacion(
    contratoGeneralId: number,
    polizaId: number,
    amparos: {
      id: number;
      valor: number;
      fecha_inicio: string | null;
      fecha_fin: string | null;
    }[]
  ): Observable<any> {
    this.requestManager.setPath('MINUTA_CONTRACTUAL_MID_SERVICE');
    // Los errores los muestra quien llama, sin la alerta genérica.
    return this.requestManager.post(
      `acta-poliza/contratos/borrador?contrato_id=${contratoGeneralId}&poliza_id=${polizaId}`,
      { amparos },
      'todos'
    );
  }

  // --- acta guardada (documentos-contratos en CRUD + gestor documental) ---

  /** Acta de aprobación más reciente registrada para la póliza. */
  getActaGuardada(polizaId: number): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_CRUD_SERVICE');
    const tipoDocumento = environment.TIPO_DOCUMENTO_ID_PARAMETROS.ACTA_APROBACION_POLIZA;
    return this.requestManager.get(
      rutaConsulta(RECURSOS_CRUD.documentoContrato, {
        query: `entidad_tipo:poliza,entidad_id:${polizaId},tipo_documento_id:${tipoDocumento},activo:true`,
        sortby: 'fecha_creacion,id',
        order: 'desc',
        limit: 1,
      })
    );
  }

  /** Contenido (base64) de un documento del gestor documental. */
  getDocumentoGestor(documentoEnlace: string): Observable<any> {
    if (!this.gestorDocumentalService) {
      throw new Error('GestorDocumentalService no disponible');
    }
    return this.gestorDocumentalService.getDocumento(documentoEnlace);
  }

  /** Sube el PDF (base64) al gestor documental. */
  subirActa(contratoGeneralId: number, base64: string): Observable<any> {
    if (!this.gestorDocumentalService) {
      throw new Error('GestorDocumentalService no disponible');
    }
    const data = [
      {
        IdTipoDocumento:
          environment.TIPO_DOCUMENTO_ID_GESTOR_DOCUMENTAL.POLIZAS,
        nombre: `ACTA APROBACION POLIZA ${contratoGeneralId}`,
        descripcion: `Acta de aprobación de póliza, contrato general id ${contratoGeneralId}`,
        metadatos: {},
        file: base64,
      },
    ];
    return this.gestorDocumentalService.postAny('document/upload', data);
  }

  /**
   * Sube al gestor documental el acta firmada que carga el usuario (#447). Los errores los
   * maneja quien llama: si la carga falla, no se llama al MID.
   */
  subirActaFirmada(
    contratoGeneralId: number,
    polizaId: number,
    base64: string,
    firmas: 'abogado' | 'abogado y jefe'
  ): Observable<any> {
    if (!this.gestorDocumentalService) {
      throw new Error('GestorDocumentalService no disponible');
    }
    const data = [
      {
        IdTipoDocumento: environment.TIPO_DOCUMENTO_ID_GESTOR_DOCUMENTAL.POLIZAS,
        nombre: `ACTA APROBACION POLIZA ${polizaId} FIRMADA`,
        descripcion: `Acta de aprobación de la póliza ${polizaId} (contrato general id ${contratoGeneralId}) firmada por ${firmas}`,
        metadatos: {},
        file: base64,
      },
    ];
    return this.gestorDocumentalService.postAny('document/upload', data, 'todos');
  }

  /**
   * Registra en la póliza el documento ya subido al gestor documental. Solo para unidades
   * sin el flujo del acta (IDEXUD); en Rectoría lo registra el MID con registrar-acta.
   */
  registrarDocumentoActa(
    polizaId: number,
    documentoId: number,
    documentoEnlace: string
  ): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_CRUD_SERVICE');
    return this.requestManager.post(`${RECURSOS_CRUD.documentoContrato}/`, {
      entidad_tipo: 'poliza',
      entidad_id: polizaId,
      tipo_documento_id:
        environment.TIPO_DOCUMENTO_ID_PARAMETROS.ACTA_APROBACION_POLIZA,
      documento_id: documentoId,
      documento_enlace: documentoEnlace,
    });
  }
}
