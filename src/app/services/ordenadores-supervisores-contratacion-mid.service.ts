import { Injectable } from '@angular/core';
import { RequestManager } from '../managers/requestManager';
import {Observable, tap} from 'rxjs';
import {SupervisorResponse} from "../types/types";
import {map} from "rxjs/operators";
import { environment as env } from 'src/environments/environment';

@Injectable({
  providedIn: 'root'
})
export class OrdenadoresSupervisoresContratacionMidService {

  constructor(private requestManager: RequestManager) {
    // Configura la ruta base al microservicio MID
    this.requestManager.setPath('ORDENADORES_SUPERVISORES_CONTRATACION_MID_SERVICE');
  }

  getSupervisores(): Observable<any> {
    this.requestManager.setPath('ORDENADORES_SUPERVISORES_CONTRATACION_MID_SERVICE');
    return this.requestManager.get(``);
  }

  getOrdenadores(rol: number): Observable<any> {
    this.requestManager.setPath('ORDENADORES_SUPERVISORES_CONTRATACION_MID_SERVICE');
    return this.requestManager.get(`ordenador?rol=${rol}`);
  }

  getRolOrdenadores(): Observable<any> {
    this.requestManager.setPath('ORDENADORES_SUPERVISORES_CONTRATACION_MID_SERVICE');
    return this.requestManager.get(`rol-ordenador`);
  }

  getOrdenadorActuales(rol: number): Observable<any> {
    this.requestManager.setPath('ORDENADORES_SUPERVISORES_CONTRATACION_MID_SERVICE');
    return this.requestManager.get(`rol-ordenador/actual?rol=${rol}`);
  }

  /** Ordenador por su llave (la que se guarda en ordenador_argo_id), aunque ya no esté vigente. */
  getOrdenadorPorId(id: number): Observable<any> {
    this.requestManager.setPath('ORDENADORES_SUPERVISORES_CONTRATACION_MID_SERVICE');
    return this.requestManager.get(`ordenadores/${id}`);
  }

  getSupervisoresDependencia(dependenciaId: string): Observable<SupervisorResponse> {
    this.requestManager.setPath('ORDENADORES_SUPERVISORES_CONTRATACION_MID_SERVICE');
    const fecha = env.production ? fechaHoy() : '2023-10-01'; // Fecha fija para desarrollo, fecha de hoy para producción
    return this.requestManager
      // Supervisor vigente hoy (antes iba una fecha fija, 2023-10-01)
      .get(`supervisores/dependencia?dependenciaId=${dependenciaId}&fecha=${fecha}`)
      .pipe(
        tap(response => console.log('Respuesta original:', response)),
        map((response: any) => {
          const data = response.Body || response;
          console.log('Datos procesados:', data);
          return data;
        })
      );
  }
}

/** Fecha local de hoy en aaaa-mm-dd, como la espera ordenador_supervisor_mid. */
export function fechaHoy(hoy: Date = new Date()): string {
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return `${hoy.getFullYear()}-${mes}-${dia}`;
}
