import {
  Component,
  OnInit,
  ViewChild,
  AfterViewInit,
  OnChanges,
  ViewChildren,
  QueryList,
  inject,
  model,
  effect,
  ChangeDetectorRef,
} from '@angular/core';
import { PasoContratistasComponent } from './paso-contratistas/paso-contratistas.component';
import { PasoInfoGeneralComponent } from './paso-info-general/paso-info-general.component';
import { PasoObligacionesComponent } from './paso-obligaciones/paso-obligaciones.component';
import { PasoInfoPresupuestalComponent } from './paso-info-presupuestal/paso-info-presupuestal.component';
import { MatStep, MatStepper } from '@angular/material/stepper';
import { MatDialog } from '@angular/material/dialog';
import { STEPPER_GLOBAL_OPTIONS, StepperSelectionEvent } from '@angular/cdk/stepper';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, firstValueFrom } from 'rxjs';
import { finalize, map } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import { BreakpointObserver } from '@angular/cdk/layout';
import { ApiResponse, ContratoGeneral } from 'src/app/types/types';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { AlertService } from 'src/app/services/alert.service';
import { AmparosRequeridosService } from 'src/app/services/amparos-requeridos.service';
import {
  ValidacionResponsablesContrato,
  ValidacionResponsablesService,
} from 'src/app/services/validacion-responsables.service';
import { ModalValidacionResponsablesComponent } from '../consulta-contrato/modal-validacion-responsables/modal-validacion-responsables.component';

export type TipoEstadoPaso = 'actual' | 'verde' | 'amarillo' | 'gris';

export interface PasoDinamico {
  id: string;
  titulo: string;
  index: number;
  numeroFormateado: string;
}

@Component({
  selector: 'app-registro-contrato',
  templateUrl: './registro-contrato.component.html',
  styleUrls: ['./registro-contrato.component.css'],
  providers: [
    {
      provide: STEPPER_GLOBAL_OPTIONS,
      useValue: { showError: false },
    },
  ],
  standalone: false,
})
export class RegistroContratoComponent implements OnInit, AfterViewInit {
  @ViewChildren(MatStep) steps!: QueryList<MatStep>;
  @ViewChild('stepper') stepper!: MatStepper;

  @ViewChild(PasoContratistasComponent)
  pasoContratistas!: PasoContratistasComponent;

  @ViewChild(PasoInfoGeneralComponent)
  pasoInfoGeneral!: PasoInfoGeneralComponent;

  @ViewChild(PasoObligacionesComponent)
  pasoObligaciones!: PasoObligacionesComponent;

  @ViewChild(PasoInfoPresupuestalComponent)
  pasoInfoPresupuestal!: PasoInfoPresupuestalComponent;

  orientation: 'horizontal' | 'vertical' = 'horizontal';

  isLinear = false;
  selectedIndex = 0;
  showEspecificacionesTecnicas = false;
  showAplicaPoliza = false;
  tipoCompromisoSeleccionado = '';

  // Estados de persistencia y avance
  pasosGuardados = new Set<string>();
  pasosConAlerta = new Set<string>();
  pasosVisitados = new Set<string>();

  stepsCompleted: BehaviorSubject<boolean[]> = new BehaviorSubject<boolean[]>(
    new Array(6).fill(false)
  );

  pasoInfoGeneralValido = false;
  pasoInfoPresupuestalValido = false;
  pasoSupervisoresValido = false;
  pasoContratistasValido = false;

  private readonly contratoGeneralCrudService = inject(ContratoGeneralCrudService);
  private readonly alertService = inject(AlertService);
  private readonly amparosRequeridos = inject(AmparosRequeridosService);
  private readonly dialog = inject(MatDialog);
  private readonly validacionResponsablesService = inject(ValidacionResponsablesService);
  private finalizando = false;
  validacionResponsables: ValidacionResponsablesContrato | null = null;
  private alertaEdicionMostradaParaId = 0;
  private readonly cdRef = inject(ChangeDetectorRef);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private breakpointObserver = inject(BreakpointObserver);

  contratoGeneralId = model<number>(0);
  editMode = model<boolean>(false);
  viewMode = model<boolean>(false);
  contratoGeneral: ContratoGeneral | undefined = undefined;
  contratoNoEncontrado: boolean = false;

  contratistaPrevalidado: any = null;
  bloquearContratista: boolean = false;
  unidadEjecutoraInicial: any = null;
  unidadEjecutoraSeleccionada: number | null = null;
  private contratoCargadoId: number = 0;
  private cargandoContrato: boolean = false;

  constructor() {
    this.recuperarEstadoNavegacion();
    effect(() => {
      const id = this.contratoGeneralId();
      if (id && id > 0) {
        this.cargarContratoGeneral();
      }
    });
  }

  ngOnInit() {
    this.recuperarEstadoNavegacion();
    this.manejarResponsiveStepper();
    if (this.contratoGeneralId() && !this.contratoGeneral) {
      this.cargarContratoGeneral();
    }
    this.verificarPasosGuardadosIniciales();
  }

  private recuperarEstadoNavegacion(): void {
    const state = history.state;
    if (state) {
      if (state.contratistaPrevalidado) {
        this.contratistaPrevalidado = state.contratistaPrevalidado;
        this.bloquearContratista = state.bloquearContratista ?? true;
      }
      if (state.unidadEjecutoraId || state.unidadEjecutora) {
        this.unidadEjecutoraInicial = {
          id: state.unidadEjecutoraId,
          codigo: state.unidadEjecutora,
          nombre: state.unidadEjecutoraNombre,
        };
      }
    }
  }

  get tituloVista(): string {
    if (this.contratoNoEncontrado) {
      return 'Contrato no encontrado';
    }
    if (this.viewMode()) {
      return 'Detalle del Contrato';
    }
    if (!this.editMode()) {
      return 'Registrar Contrato';
    }
    const num =
      this.contratoGeneral?.numero_contrato ||
      this.contratoGeneral?.consecutivo_elaboracion ||
      (this.contratoGeneralId() ? `${this.contratoGeneralId()}` : '');
    return num ? `Edición del contrato ${num}` : 'Edición de Contrato';
  }

  /**
   * Genera de forma reactiva la lista de pasos correlativos (01, 02, 03...).
   * Los números y títulos se adaptan dinámicamente cuando aparecen
   * Especificaciones Técnicas y/o Garantías.
   */
  get pasosDinamicos(): PasoDinamico[] {
    const lista: Array<{ id: string; titulo: string }> = [
      { id: 'general', titulo: 'General y Presupuestal' },
      { id: 'responsables', titulo: 'Solicitante y Supervisor' },
      { id: 'estructura', titulo: 'Estructura y Necesidad' },
    ];

    if (this.showEspecificacionesTecnicas) {
      lista.push({
        id: 'especificaciones',
        titulo: 'Especificaciones Técnicas',
      });
    }

    if (this.showAplicaPoliza) {
      lista.push({
        id: 'garantias',
        titulo: 'Garantías y Mecanismos de Cobertura del Riesgo',
      });
    }

    lista.push({ id: 'clausulas', titulo: 'Clausulado y Parágrafos' });

    return lista.map((p, idx) => ({
      ...p,
      index: idx,
      numeroFormateado: (idx + 1).toString().padStart(2, '0'),
    }));
  }

  /**
   * Determina el estado exacto del paso conforme a la regla de 4 estados:
   * 1. 'actual' (ROJO): Paso actual en edición.
   * 2. 'verde' (VERDE): Únicamente cuando el paso ha sido guardado con éxito.
   * 3. 'amarillo' (AMARILLO): Alerta de que faltan campos o no se ha guardado el paso.
   * 4. 'gris' (GRIS): Paso sin campos llenos / no iniciado.
   */
  getEstadoPaso(paso: PasoDinamico): TipoEstadoPaso {
    if (this.selectedIndex === paso.index) {
      return 'actual';
    }

    if (this.pasosGuardados.has(paso.id)) {
      return 'verde';
    }

    if (this.pasosConAlerta.has(paso.id) || this.pasosVisitados.has(paso.id)) {
      return 'amarillo';
    }

    return 'gris';
  }

  getSublabelPaso(paso: PasoDinamico): string {
    const estado = this.getEstadoPaso(paso);
    switch (estado) {
      case 'actual':
        return `PASO ${paso.numeroFormateado} ACTIVO`;
      case 'verde':
        return `PASO ${paso.numeroFormateado} GUARDADO`;
      case 'amarillo':
        return `PASO ${paso.numeroFormateado} PENDIENTE`;
      case 'gris':
      default:
        return `PASO ${paso.numeroFormateado}`;
    }
  }

  marcarPasoGuardado(pasoId: string) {
    this.pasosGuardados.add(pasoId);
    this.pasosConAlerta.delete(pasoId);
  }

  desmarcarPasoGuardado(pasoId: string) {
    this.pasosGuardados.delete(pasoId);
    if (this.pasosVisitados.has(pasoId)) {
      this.pasosConAlerta.add(pasoId);
    }
  }

  marcarPasoConAlerta(pasoId: string) {
    if (!this.pasosGuardados.has(pasoId)) {
      this.pasosConAlerta.add(pasoId);
    }
  }

  get esPasoClausulasActivo(): boolean {
    return this.pasosDinamicos[this.selectedIndex]?.id === 'clausulas';
  }

  onObligacionesGuardadas() {
    this.marcarPasoGuardado('estructura');
    this.cargarContratoGeneral({ forzar: true });
  }

  onPresupuestalGuardado() {
    this.marcarPasoGuardado('general');
    this.cargarContratoGeneral({ forzar: true });
    if (this.editMode() && !this.viewMode() && this.contratoGeneralId() > 0) {
      this.verificarResponsablesEnEdicion(this.contratoGeneralId(), false);
    }
  }

  onSupervisoresGuardados() {
    this.marcarPasoGuardado('responsables');
    if (this.editMode() && !this.viewMode() && this.contratoGeneralId() > 0) {
      this.verificarResponsablesEnEdicion(this.contratoGeneralId(), false);
    }
  }

  onPasoEstructuraCompleted(isCompleted: boolean) {
    this.stepCompleted(2, isCompleted);
    if (isCompleted) {
      this.marcarPasoGuardado('estructura');
    }
  }

  onPasoEspecificacionesCompleted(isCompleted: boolean) {
    this.stepCompleted(3, isCompleted);
    if (isCompleted) {
      this.marcarPasoGuardado('especificaciones');
    }
  }

  onPasoGarantiasCompleted(isCompleted: boolean) {
    this.stepCompleted(4, isCompleted);
    if (isCompleted) {
      this.marcarPasoGuardado('garantias');
    }
  }

  onPasoClausulasCompleted(isCompleted: boolean) {
    this.stepCompleted(5, isCompleted);
    if (isCompleted) {
      this.marcarPasoGuardado('clausulas');
    } else {
      this.desmarcarPasoGuardado('clausulas');
    }
  }

  async finalizarRegistroContrato() {
    if (this.finalizando) return;
    this.finalizando = true;
    try {
      const contratoId = Number(this.contratoGeneral?.id);
      if (!this.viewMode() && contratoId > 0) {
        const motivo = await firstValueFrom(this.amparosRequeridos.motivoBloqueo(contratoId));
        if (motivo) {
          this.alertService.showErrorAlert(motivo, 'No se puede finalizar');
          return;
        }
      }
      this.marcarPasoGuardado('clausulas');
      this.router.navigate(['/gestion-contractual/contratos/consultar']);
    } finally {
      this.finalizando = false;
    }
  }

  /**
   * Navegación libre hacia cualquier sección del formulario
   */
  irAlPaso(index: number) {
    if (this.stepper && index >= 0 && index < this.pasosDinamicos.length) {
      this.stepper.selectedIndex = index;
      this.selectedIndex = index;
    }
  }

  onStepSelectionChange(event: StepperSelectionEvent) {
    const prevIndex = event.previouslySelectedIndex;
    const currIndex = event.selectedIndex;
    this.selectedIndex = currIndex;

    // Al salir de un paso previo, si no fue guardado con éxito, se marca en amarillo (alerta)
    if (
      prevIndex !== undefined &&
      prevIndex >= 0 &&
      prevIndex < this.pasosDinamicos.length
    ) {
      const prevPaso = this.pasosDinamicos[prevIndex];
      if (prevPaso) {
        this.pasosVisitados.add(prevPaso.id);
        if (!this.pasosGuardados.has(prevPaso.id)) {
          this.pasosConAlerta.add(prevPaso.id);
        }
      }
    }

    // Al entrar al paso de Cláusulas, refrescar contratoGeneral para reflejar objeto, actividades y valor guardados en pasos previos.
    const currPaso = this.pasosDinamicos[currIndex];
    if (currPaso?.id === 'clausulas' && this.contratoGeneralId() > 0) {
      this.cargarContratoGeneral({ forzar: true });
    }
  }

  goToNextStep() {
    if (this.stepper) {
      const nextIndex = this.selectedIndex + 1;
      if (nextIndex < this.pasosDinamicos.length) {
        this.irAlPaso(nextIndex);
      }
    }
  }

  goToPreviousStep() {
    if (this.selectedIndex > 0) {
      this.irAlPaso(this.selectedIndex - 1);
    } else {
      this.router.navigate(['/gestion-contractual/contratos/consultar']);
    }
  }

  /** Por defecto no repite un contrato ya cargado; con `forzar` lo vuelve a pedir tras guardar. */
  cargarContratoGeneral({ forzar = false }: { forzar?: boolean } = {}) {
    const id = this.contratoGeneralId();
    if (!id || this.cargandoContrato || (!forzar && this.contratoCargadoId === id)) return;

    this.contratoCargadoId = id;
    this.cargandoContrato = true;

    this.contratoGeneralCrudService
      .get(id)
      .pipe(
        finalize(() => {
          this.cargandoContrato = false;
        })
      )
      .subscribe({
        next: (response: any) => {
          const data = response?.Data ?? response?.Body ?? response;
          const contrato: ContratoGeneral = Array.isArray(data) ? data[0] : data;

          if (contrato && (contrato.id || (contrato as any).Id)) {
            this.contratoGeneral = contrato;
            this.unidadEjecutoraSeleccionada =
              Number(contrato.unidad_ejecutora_id) || this.unidadEjecutoraSeleccionada;
            if (this.contratoGeneral.id) {
              this.marcarPasoGuardado('general');
            }
            if (this.contratoGeneral.objeto || this.contratoGeneral.actividades) {
              this.marcarPasoGuardado('estructura');
            }
            if (this.contratoGeneral.contratista) {
              this.marcarPasoGuardado('responsables');
            }
            if (this.contratoGeneral.tipo_compromiso_id) {
              this.onTipoCompromisoChange(
                this.contratoGeneral.tipo_compromiso_id.toString()
              );
            }
            if (
              this.contratoGeneral.aplica_poliza !== undefined &&
              this.contratoGeneral.aplica_poliza !== null
            ) {
              this.onAplicaPolizaChange(
                this.contratoGeneral.aplica_poliza ? '1' : '0'
              );
            }
            this.contratoNoEncontrado = false;
            this.verificarPasosGuardadosIniciales();
            if (this.editMode() && !this.viewMode() && this.contratoGeneral.id) {
              this.verificarResponsablesEnEdicion(Number(this.contratoGeneral.id), true);
            }
            this.cdRef.detectChanges();
          } else {
            this.manejarContratoNoEncontrado();
          }
        },
        error: (err) => {
          console.error('Error al cargar contrato general:', err);
          const es404 = err?.status === 404 || err?.Status === 404 || err?.Status === '404';
          if (es404) {
            this.manejarContratoNoEncontrado();
          } else {
            this.alertService.showErrorAlert('Error al cargar el contrato general');
          }
        },
      });
  }

  private manejarContratoNoEncontrado(): void {
    this.contratoNoEncontrado = true;
    this.contratoGeneral = undefined;
    this.contratoCargadoId = 0;
    this.contratoGeneralId.set(0);
    this.editMode.set(false);
    this.alertService.showErrorAlert(
      'No se encontró el contrato general especificado',
      'Contrato no encontrado'
    );
    this.router.navigate(['/gestion-contractual/contratos/consultar']);
  }

  private verificarPasosGuardadosIniciales() {
    if (this.contratoGeneral) {
      if (this.contratoGeneral.id) {
        this.marcarPasoGuardado('general');
      }
      if (this.contratoGeneral.contratista) {
        this.marcarPasoGuardado('responsables');
      }
      if (this.contratoGeneral.objeto || this.contratoGeneral.actividades) {
        this.marcarPasoGuardado('estructura');
      }
    }
  }

  onUnidadEjecutoraChange(unidadId: number | null) {
    this.unidadEjecutoraSeleccionada = unidadId;
  }

  onContratoGuardado(contratoId: number) {
    this.contratoGeneralId.set(contratoId);
    this.pasarUrlAEdicion(contratoId);
    this.marcarPasoGuardado('general');
    this.cargarContratoGeneral({ forzar: true });
  }

  /**
   * Tras crear el contrato en `/registrar`, la dirección pasa a `/editar/{id}` sin navegar:
   * el componente sigue vivo (no se pierde lo escrito en los otros pasos) y la entrada de
   * `/registrar` se reemplaza en el historial. Así, al recargar se abre el mismo contrato
   * en lugar de un formulario vacío que, al guardarse, crearía otro.
   * Con single-spa, `replaceState` no dispara la navegación del router: single-spa-angular
   * ignora el popstate que single-spa emite por este cambio.
   */
  private pasarUrlAEdicion(contratoId: number): void {
    const ruta = this.location.path().split(/[?#]/)[0];
    if (!contratoId || !/\/registrar$/.test(ruta)) return;
    this.location.replaceState(ruta.replace(/\/registrar$/, `/editar/${contratoId}`), '', history.state);
  }

  onPasoInfoGeneralCompleted(isCompleted: boolean) {
    this.pasoInfoGeneralValido = isCompleted;
    this.verificarPaso1Completo();
  }

  onPasoInfoPresupuestalCompleted(isCompleted: boolean) {
    this.pasoInfoPresupuestalValido = isCompleted;
    this.verificarPaso1Completo();
  }

  private verificarPaso1Completo() {
    const isStep1Valid =
      this.pasoInfoGeneralValido && this.pasoInfoPresupuestalValido;
    this.stepCompleted(0, isStep1Valid);
    if (isStep1Valid && this.contratoGeneralId() > 0) {
      this.marcarPasoGuardado('general');
    }
  }

  onPasoSupervisoresCompleted(isCompleted: boolean) {
    this.pasoSupervisoresValido = isCompleted;
    this.verificarPaso2Completo();
  }

  onPasoContratistasCompleted(isCompleted: boolean) {
    this.pasoContratistasValido = isCompleted;
    this.verificarPaso2Completo();
  }

  private verificarPaso2Completo() {
    const isStep2Valid =
      this.pasoSupervisoresValido && this.pasoContratistasValido;
    this.stepCompleted(1, isStep2Valid);
    if (isStep2Valid) {
      this.marcarPasoGuardado('responsables');
      this.cdRef.detectChanges();
    }
  }

  onTipoCompromisoChange(tipoCompromisoId: string) {
    this.tipoCompromisoSeleccionado = tipoCompromisoId
      ? tipoCompromisoId.toString()
      : '';
    const esOrden =
      this.tipoCompromisoSeleccionado === environment.ORDEN_ID.toString();

    this.showEspecificacionesTecnicas = esOrden;

    if (!this.showEspecificacionesTecnicas) {
      const currentSteps = this.stepsCompleted.value;
      currentSteps[3] = true;
      this.stepsCompleted.next(currentSteps);
    }

    if (esOrden) {
      const aplicaEnVista =
        this.viewMode() && this.contratoGeneral?.aplica_poliza === true;
      this.onAplicaPolizaChange(aplicaEnVista ? '1' : '0');
    } else if (this.tipoCompromisoSeleccionado) {
      this.showAplicaPoliza = true;
    } else {
      this.showAplicaPoliza = false;
    }
  }

  onAplicaPolizaChange(aplicaPoliza: string) {
    const esOrden =
      !this.tipoCompromisoSeleccionado ||
      this.tipoCompromisoSeleccionado === environment.ORDEN_ID.toString();

    this.showAplicaPoliza = esOrden ? aplicaPoliza === '1' : true; // 1 = Si, 0 = No
    if (!this.showAplicaPoliza) {
      const currentSteps = this.stepsCompleted.value;
      currentSteps[4] = true;
      this.stepsCompleted.next(currentSteps);
    }
  }

  ngAfterViewInit() {
    this.steps.toArray().forEach((step, index) => {
      step.label = `Paso ${index + 1}`;
    });
    this.stepper.selectionChange.subscribe((event) => {
      this.onStepSelectionChange(event);
    });
  }

  stepCompleted(stepIndex: number, isCompleted: boolean) {
    const currentSteps = this.stepsCompleted.value;
    currentSteps[stepIndex] = isCompleted;
    this.stepsCompleted.next(currentSteps);

    // Mapeo dinámico a pasoId según su índice
    if (stepIndex === 2 && isCompleted) {
      this.marcarPasoGuardado('estructura');
    } else if (stepIndex === 3 && isCompleted) {
      this.marcarPasoGuardado('especificaciones');
    } else if (stepIndex === 4 && isCompleted) {
      this.marcarPasoGuardado('garantias');
    } else if (stepIndex === 5 && isCompleted) {
      this.marcarPasoGuardado('clausulas');
    }
  }

  canProceedToStep(stepIndex: number): Observable<boolean> {
    return this.stepsCompleted.pipe(
      map((steps) => steps.slice(0, stepIndex).every((step) => step))
    );
  }

  get haySupervisorVencido(): boolean {
    return Boolean(this.validacionResponsables?.supervisores?.some((s) => s.vencido));
  }

  private verificarResponsablesEnEdicion(contratoId: number, permitirModal: boolean): void {
    const numeroContrato =
      this.contratoGeneral?.numero_contrato ||
      this.contratoGeneral?.consecutivo_elaboracion ||
      `ID #${contratoId}`;
    this.validacionResponsablesService
      .validarContrato(contratoId, { numeroContrato })
      .subscribe({
        next: (resultado) => {
          if (resultado.yaFirmadoPorOrdenador || (!resultado.hayCambios && !resultado.hayVencidos)) {
            this.validacionResponsables = null;
            this.cdRef.detectChanges();
            return;
          }
          this.validacionResponsables = resultado;
          this.cdRef.detectChanges();
          if (permitirModal && this.alertaEdicionMostradaParaId !== contratoId) {
            this.alertaEdicionMostradaParaId = contratoId;
            this.dialog.open(ModalValidacionResponsablesComponent, {
              width: '720px',
              maxWidth: '94vw',
              data: {
                modo: 'edicion',
                contratoId,
                numeroContrato,
                validacion: resultado,
              },
            });
          }
        },
        error: () => {
          this.validacionResponsables = null;
          this.cdRef.detectChanges();
        },
      });
  }

  manejarResponsiveStepper() {
    this.breakpointObserver
      .observe(['(max-width: 992px)'])
      .subscribe((result) => {
        this.orientation = result.matches ? 'vertical' : 'horizontal';
      });
  }
}
