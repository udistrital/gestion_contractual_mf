import { Injectable } from '@angular/core';
import { RequestManager } from "../managers/requestManager";
import { Observable } from "rxjs";
import { CambioEstadoContrato, DependenciaConSedesMidResponse, DependenciaContratoMidResponse, SedeContratoMidResponse } from "../types/types";
import { map } from "rxjs/operators";
import { EstadosSinAlerta } from "../managers/errorManager";

/**
 * Estados con los que la máquina de estados del MID rechaza un cambio (#428): rol no autorizado
 * (403), el estado del contrato no lo permite (409) o la unidad no tiene flujo (422). Quien llama
 * muestra el motivo, sin la alerta genérica. Los demás errores (los del CRUD, por ejemplo)
 * conservan la alerta genérica.
 */
const ESTADOS_VALIDACION_MID = [403, 409, 422];

/**
 * Motivo que envía el MID en un error de `postEstadoContrato`, o `porDefecto`. Incluye el 400
 * con el que el MID explica que no puede asignar el número (sin vigencia o sin prefijo).
 */
export function motivoDelMid(error: any, porDefecto: string): string {
  if (![400, ...ESTADOS_VALIDACION_MID].includes(error?.status)) return porDefecto;
  return error?.details?.Message || error?.error?.Message || porDefecto;
}

@Injectable({
  providedIn: 'root'
})
export class ContratoGeneralMidService {

  constructor(private requestManager: RequestManager) {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
  }

  get(id_contrato: any): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.get(`contratos-generales/${id_contrato}`);
  }

  postCargaMasivaEspecificaciones(data: any) {
    this.requestManager.setPath("GESTION_CONTRACTUAL_MID_SERVICE");
    return this.requestManager.post(`cargue-masivo/especificaciones-tecnicas`, data);
  }

  postConsecutivo(data: any): Observable<any> {
    this.requestManager.setPath("GESTION_CONTRACTUAL_MID_SERVICE");
    return this.requestManager.post(`contratos-generales/consecutivo`, data);
  }

  /**
   * Registra un estado. El MID lo valida con la máquina de estados y, al pasar a SUSCRITO,
   * asigna y devuelve el número de contrato.
   */
  postEstadoContrato(
    idContrato: number,
    cambio: CambioEstadoContrato,
    estadosSinAlerta: EstadosSinAlerta = ESTADOS_VALIDACION_MID
  ): Observable<any> {
    this.requestManager.setPath("GESTION_CONTRACTUAL_MID_SERVICE");
    return this.requestManager.post(
      `contratos-generales/estados?contrato_id=${idContrato}`,
      cambio,
      estadosSinAlerta
    );
  }

  getContratos(params: any): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    let queryParams = [];
    const filterParams = { ...params };
    delete filterParams.limit;
    delete filterParams.offset;
    delete filterParams.fechaCreacion;

    // Construimos la parte del queryFilter
    let queryFilterParts = [];

    // Manejamos los filtros regulares
    if (Object.keys(filterParams).length > 0) {
      const flatParams = this.flattenObject(filterParams);
      queryFilterParts.push(
        Object.entries(flatParams)
          .map(([key, value]) => `"${key}":${JSON.stringify(value)}`)
          .join(',')
      );
    }

    // Manejamos el filtro de fechas
    if (params.fechaCreacion) {
      queryFilterParts.push(
        `"fechaCreacion":${JSON.stringify(params.fechaCreacion)}`
      );
    }

    // Si hay algún filtro, lo añadimos a queryParams
    if (queryFilterParts.length > 0) {
      queryParams.push(
        `queryFilter=${encodeURIComponent(queryFilterParts.join(','))}`
      );
    }

    // Cada id llega como id y su nombre en un campo aparte (estados.estado_parametro, tipo_contrato...):
    // la máquina de estados necesita el id y la tabla muestra el nombre.
    queryParams.push('ids=true');

    // Añadimos limit y offset
    if (params.limit !== undefined) {
      queryParams.push(`limit=${params.limit}`);
    }
    if (params.offset !== undefined) {
      queryParams.push(`offset=${params.offset}`);
    }

    const url = `contratos-generales${queryParams.length ? '?' + queryParams.join('&') : ''}`;
    return this.requestManager.get(url);
  }

  private flattenObject(obj: any, prefix: string = ''): any {
    let items: any = {};
    for (let key in obj) {
      if (obj.hasOwnProperty(key)) {
        const newKey = prefix ? `${prefix}.${key}` : key;
        if (typeof obj[key] === 'object' && obj[key] !== null) {
          Object.assign(items, this.flattenObject(obj[key], newKey));
        } else {
          items[newKey] = obj[key];
        }
      }
    }
    return items;
  }

  getSedes(): Observable<SedeContratoMidResponse[]> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.get('espacios-fisicos/sedes')
      .pipe(
        map((response: any) => {
          if (response && response.Data) {
            return response.Data;
          }
          return [];
        })
      );
  }

  /** Todas las dependencias activas, ordenadas por nombre. */
  getDependencias(): Observable<DependenciaContratoMidResponse[]> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager
      .get('espacios-fisicos/dependencias')
      .pipe(map((response: any) => (Array.isArray(response?.Data) ? response.Data : [])));
  }

  /** Nombre de la dependencia (y sus sedes), para mostrar la dependencia guardada. */
  getDependencia(dependenciaId: number): Observable<DependenciaConSedesMidResponse> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager
      .get(`espacios-fisicos/dependencias/${dependenciaId}`)
      .pipe(map((response: any) => response?.Data as DependenciaConSedesMidResponse));
  }

  getDependenciasBySede(sedeId: number): Observable<DependenciaContratoMidResponse[]> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.get(`espacios-fisicos/dependencias-sede/${sedeId}`)
      .pipe(
        map((response: any) => {
          if (response && response.Data) {
            return response.Data;
          }
          return [];
        })
      );
  }

  getEstados(idContrato: number): Observable<any> {
    this.requestManager.setPath('GESTION_CONTRACTUAL_MID_SERVICE');
    return this.requestManager.get(
      `estados?queryFilter="contrato_general_id":${idContrato}&sortBy=fecha_creacion&orderBy=DESC`
    );
  }
}
