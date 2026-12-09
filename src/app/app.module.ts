import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { ParametrosService } from './services/parametros.service';
import { RequestManager } from './managers/requestManager';
import { provideHttpClient, withInterceptors} from '@angular/common/http';
import { FileService } from './services/file.service';
import { UbicacionService } from './services/ubicacion.service';
import { GestorDocumentalService } from './services/gestor-documental.service';
import { OrdenadoresSupervisoresContratacionMidService } from './services/ordenadores-supervisores-contratacion-mid.service';
import { PolizasModule } from './modules/polizas/polizas.module';
import { SpinnerIntercerptor } from './core/intercerptors/spinner.interceptor';
import { provideFechaDdMmAaaa } from './shared/fechas/fecha-dd-mm-aaaa.adapter';
import { RegistroActasModule } from './modules/registro-actas/registro-actas.module';
import { ContratosModule } from './modules/contratos/contratos.module';
import { SharedModule } from './shared/shared.module';
import { TableroModule } from './modules/tablero/tablero.module';

@NgModule({
  declarations: [AppComponent],
  imports: [
    AppRoutingModule,
    SharedModule,
    BrowserModule,
    ContratosModule,
    RegistroActasModule,
    PolizasModule,
    TableroModule
  ],
  providers: [
    ParametrosService,
    UbicacionService,
    RequestManager,
    FileService,
    GestorDocumentalService,
    OrdenadoresSupervisoresContratacionMidService,
    provideHttpClient(withInterceptors([SpinnerIntercerptor])),
    // Fechas dd/mm/aaaa: el adaptador nativo leía mes/día (#418)
    ...provideFechaDdMmAaaa(),
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}
