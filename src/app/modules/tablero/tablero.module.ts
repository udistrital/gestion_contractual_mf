import { NgModule } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { ResumenEstadosComponent } from './resumen-estados/resumen-estados.component';
import { AlertasGestionComponent } from './alertas-gestion/alertas-gestion.component';
import { MapaCalorDependenciasComponent } from './mapa-calor-dependencias/mapa-calor-dependencias.component';
import { CargaAbogadosComponent } from './carga-abogados/carga-abogados.component';
import { PanelConsultaComponent } from './panel-consulta/panel-consulta.component';
import { InicioTableroComponent } from './inicio-tablero/inicio-tablero.component';
import { SemaforoGestionComponent } from './semaforo-gestion/semaforo-gestion.component';
import { ModalEtapasContratoComponent } from './modal-etapas-contrato/modal-etapas-contrato.component';

const componentes = [
  ResumenEstadosComponent,
  AlertasGestionComponent,
  MapaCalorDependenciasComponent,
  CargaAbogadosComponent,
  PanelConsultaComponent,
  InicioTableroComponent,
  SemaforoGestionComponent,
  ModalEtapasContratoComponent,
];

@NgModule({
  declarations: componentes,
  imports: [SharedModule],
  exports: componentes,
})
export class TableroModule {}

