import {
  ChangeDetectorRef,
  Component,
  output,
  OnInit,
  OnChanges,
  ChangeDetectionStrategy,
  input,
  inject,
  effect,
  signal,
} from '@angular/core';
import {FormBuilder, Validators, FormArray, AbstractControl, FormGroup} from '@angular/forms';
import { distinctUntilChanged, filter, finalize } from 'rxjs/operators';
import {
  ApiResponse,
  ContratoGeneral,
  DependenciaContratoMidResponse,
  ParametroResponse,
  SupervisorResponse, SupervisorToSave,
} from 'src/app/types/types';
import { environment } from 'src/environments/environment';
import { ParametrosService } from 'src/app/services/parametros.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { AlertService } from 'src/app/services/alert.service';
import {
  OrdenadoresSupervisoresContratacionMidService
} from "src/app/services/ordenadores-supervisores-contratacion-mid.service";
import {
  clasificarVigencia,
  formatearFechaVigencia,
} from 'src/app/services/validacion-responsables.service';
import {firstValueFrom} from "rxjs";

export const MENSAJE_SUPERVISOR_REPETIDO =
  'No se puede asignar la misma persona como supervisor 1 y supervisor 2. Seleccione otro supervisor o remueva el duplicado.';

@Component({
    selector: 'app-paso-supervisores',
    templateUrl: './paso-supervisores.component.html',
    styleUrls: ['./paso-supervisores.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class PasoSupervisoresComponent implements OnInit {
  /** #450: true mientras guarda; bloquea el botón y evita un segundo envío (Enter ×2, servicio lento). */
  guardando = signal<boolean>(false);
  nextStep = output<void>();
  stepCompleted = output<boolean>();
  supervisoresGuardados = output<void>();
  contratoGeneral = input<ContratoGeneral>();
  viewMode = input<boolean>(false);

  supervisoresIds: number[] = [];
  // Documento del supervisor que llega del MID de ordenadores y supervisores.
  supervisorLegacy = [{ documento: '' }];
  supervisorFechasFin: (string | null)[] = [null];
  supervisorCambios: Array<{
    nombre: string;
    cargo: string;
    documento: string;
    digitoVerificacion: string;
    cargoId: string;
    fechaFin: string | null;
  } | null> = [null];
  // El formulario no pide sede: se listan todas las dependencias activas del MID. Al cargar un contrato, el nombre de la
  // dependencia guardada sale de GET espacios-fisicos/dependencias/{id}; si el MID falla,
  // se ofrece con su Id para que se vea sin borrarla.
  dependencias: DependenciaContratoMidResponse[] = [];
  dependenciaGuardadaSolicitante: DependenciaContratoMidResponse | null = null;
  dependenciasGuardadasSupervisor: (DependenciaContratoMidResponse | null)[] = [];
  solicitanteSaved = false;
  cargandoDatosGuardados = false;
  private contratoCargadoId: number = 0;

  form: FormGroup;
  
  private readonly alertService = inject(AlertService);
  private readonly _formBuilder = inject(FormBuilder);
  private readonly contratoGeneralMidService = inject(ContratoGeneralMidService);
  private readonly contratoGeneralCrudService = inject(ContratoGeneralCrudService);
  private readonly ordenadoresSupervisoresMidService = inject(OrdenadoresSupervisoresContratacionMidService);
  private readonly cdRef = inject(ChangeDetectorRef);
  private readonly parametrosService = inject(ParametrosService);

  /** Opciones de "Tipo y Alcance del Control" (Parámetros, tipo 119). */
  tiposControl: ParametroResponse[] = [];

  constructor() {
    this.form = this._formBuilder.group({
      solicitante: this._formBuilder.group({
        dependencia: [null, Validators.required],
      }),
      supervisores: this._formBuilder.array([this.crearSupervisorFormGroup()]),
    });
    effect(() => {
      if (this.contratoGeneral()) {
        this.loadSavedData();
      }
    })
  }

  ngOnInit(): void {
    this.cargarDependencias();
    this.cargarTiposControl();
    this.setupFormListeners();
    this.aplicarModoVisualizacion();
  }

  private cargarTiposControl(): void {
    this.parametrosService
      .getParametrosPorTipo([environment.TIPO_CONTROL_ID])
      .then((parametros) => {
        this.tiposControl = parametros[environment.TIPO_CONTROL_ID] ?? [];
        this.cdRef.detectChanges();
      })
      .catch(() => console.log('No se pudieron cargar los tipos de control.'));
  }

  /** En modo visualización el formulario queda en solo lectura. */
  private aplicarModoVisualizacion(): void {
    if (this.viewMode()) {
      this.form.disable({ emitEvent: false });
    }
  }

  private loadSavedData(): void {
    const contratoId = this.contratoGeneral()?.id;
    if (!contratoId || this.contratoCargadoId === contratoId || this.cargandoDatosGuardados) return;

    this.contratoCargadoId = contratoId;
    this.cargandoDatosGuardados = true;

    // El solicitante viene en el contrato que carga el registro (input contratoGeneral):
    // no se vuelve a consultar el CRUD.
    const depSolicitante = Number(this.contratoGeneral()?.dependencia_solicitante_id);
    if (depSolicitante) {
      this.solicitanteSaved = true;
      this.dependenciaGuardadaSolicitante = dependenciaGuardada(depSolicitante);
      this.form.get('solicitante')?.patchValue({ dependencia: depSolicitante });
      this.cargarNombreDependencia(depSolicitante, 'solicitante');
      this.cdRef.markForCheck();
      this.aplicarModoVisualizacion();
    }

    // Cargar supervisores
    this.contratoGeneralCrudService
      .getSupervisores({
        query: `contrato_general_id.id:${contratoId},activo:true`,
        sortby: 'id',
        order: 'asc',
        limit: 0,
      })
      .subscribe({
        next: (response: ApiResponse<SupervisorToSave[]>) => {
          const supervisores =
            response?.Data || (Array.isArray(response) ? response : []);
          if (supervisores && supervisores.length > 0) {
            this.supervisoresIds = supervisores.map(
              (sup) => sup?.id as number
            );
            if (
              supervisores.length > 1 &&
              this.getSupervisoresFormArray().length < 2
            ) {
              this.agregarSupervisor();
            }

            supervisores.forEach((supervisor, index) => {
              const supervisorForm = this.getSupervisoresFormArray().at(index);
              if (!supervisorForm) return;

              this.supervisorLegacy[index] = { documento: String(supervisor.documento ?? '') };

              const depId = Number(supervisor.dependencia_id);

              if (depId) {
                this.dependenciasGuardadasSupervisor[index] = dependenciaGuardada(depId, supervisor.dependencia_legado);
                this.cargarSupervisor(String(depId), index, true);
                this.cargarNombreDependencia(depId, 'supervisor', index);
              }

              supervisorForm.patchValue({
                dependencia: depId || null,
                codigoVerificacion: supervisor.digito_verificacion,
                // Se guarda una sola vez en el contrato (ContratoGeneral.TipoControlId).
                tipoControl: this.contratoGeneral()?.tipo_control_id ?? null,
              });
            });

            this.checkStepCompleted();
            this.cdRef.detectChanges();
            this.aplicarModoVisualizacion();
            if (this.viewMode()) {
              this.stepCompleted.emit(supervisores.length > 0);
            }
          } else {
            this.checkStepCompleted();
          }
          this.cargandoDatosGuardados = false;
        },
        error: () => {
          console.log('No se pudo cargar el supervisor.');
          this.cargandoDatosGuardados = false;
        },
      });
  }

  guardarSolicitante() {
    if (!this.contratoGeneral()) {
      this.alertService.showAlert('No se ha guardado el contrato general');
      return;
    }

    if (this.form.get('solicitante')?.invalid) {
      this.form.get('solicitante')?.markAllAsTouched();
      return;
    }

    // El solicitante se guarda en contrato_general (PUT parcial).
    const contratoId = this.contratoGeneral()?.id as number;
    this.contratoGeneralCrudService
      .put(contratoId, {
        dependencia_solicitante_id: Number(
          this.form.get('solicitante.dependencia')?.value
        ),
      })
      .subscribe({
        next: () => {
          const actualizado = this.solicitanteSaved;
          this.solicitanteSaved = true;
          this.checkStepCompleted();
          this.cdRef.detectChanges();
          if (actualizado) {
            this.alertService.showSuccessAlert(
              'La información del solicitante se ha guardado correctamente'
            );
          }
        },
        error: () => {
          this.alertService.showErrorAlert(
            'Ocurrió un error al guardar la información del solicitante'
          );
        },
      });
  }

  async guardarSupervisores() {
    if (this.guardando()) return;
    if (!this.contratoGeneral()) {
      this.alertService.showErrorAlert(
        'No se ha encontrado información del contrato'
      );
      return;
    }

    if (this.form.get('supervisores')?.invalid) {
      this.form.get('supervisores')?.markAllAsTouched();
      this.alertService.showErrorAlert(
        'Por favor, complete todos los campos requeridos de los supervisores'
      );
      return;
    }

    if (!this.validarSupervisoresUnicos()) {
      return;
    }

    this.guardando.set(true);
    try {
      const supervisoresArray = this.getSupervisoresFormArray();
      const supervisoresPromises = [];

      for (let i = 0; i < supervisoresArray.length; i++) {
        const supervisorGroup = supervisoresArray.at(i);

        // Las columnas numéricas del CRUD se envían como enteros (null si no hay valor).
        const entero = (valor: unknown): number | null =>
          valor === null || valor === undefined || valor === '' ? null : Number(valor);
        const documento = entero(this.supervisorLegacy[i]?.documento);
        // cargo_id y el documento no vienen del formulario: sin valor no se envían,
        // porque un null en el PUT borra lo guardado.
        const supervisorData: SupervisorToSave = {
          // Las columnas de legado (sede, dependencia y cargo) no se escriben.
          ...(documento === null ? {} : { supervisor_id: documento, documento }), // TODO: Validar Supervisor ID
          digito_verificacion: entero(supervisorGroup.get('codigoVerificacion')?.value),
          dependencia_id: entero(supervisorGroup.get('dependencia')?.value),
          contrato_general_id: { id: this.contratoGeneral()?.id as number },
        };

        // Si ya existe un ID para este supervisor, actualizamos
        const supervisorId = this.supervisoresIds[i];
        let promise;

        if (supervisorId) {
          promise = firstValueFrom(
            this.contratoGeneralCrudService.putSupervisor(
              supervisorId,
              supervisorData
            )
          );
        } else {
          promise = firstValueFrom(
            this.contratoGeneralCrudService.postSupervisor(supervisorData)
          );
        }

        supervisoresPromises.push(promise);
      }

      const results = await Promise.all(supervisoresPromises);

      // Actualizar los IDs de los supervisores guardados
      this.supervisoresIds = results.map((result) => result?.Data?.id);

      // "Tipo y Alcance del Control" se guarda en el contrato (uno para el contrato).
      const tipoControl = supervisoresArray.at(0)?.get('tipoControl')?.value;
      if (tipoControl) {
        await firstValueFrom(
          this.contratoGeneralCrudService.put(
            this.contratoGeneral()?.id as number,
            { tipo_control_id: Number(tipoControl) }
          )
        );
      }

      this.checkStepCompleted();
      this.supervisoresGuardados.emit();

      this.alertService.showSuccessAlert(
        'La información de los supervisores se ha guardado correctamente'
      );

    } catch (error) {
      console.error('Error saving supervisors:', error);
      this.alertService.showErrorAlert(
        'Ocurrió un error al guardar la información de los supervisores'
      );
    } finally {
      this.guardando.set(false);
      this.cdRef.detectChanges();
    }
  }

  async guardarYContinuar() {
    if (!this.solicitanteSaved) {
      this.alertService.showAlert(
        'Por favor, guarde la información del solicitante antes de continuar',
        'Información incompleta'
      );
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    if (!this.validarSupervisoresUnicos()) {
      return;
    }

    this.nextStep.emit();
  }

  // Métodos existentes mantenidos
  getDependenciasSolicitante(): DependenciaContratoMidResponse[] {
    return conGuardada(this.dependencias, this.dependenciaGuardadaSolicitante, this.form.get('solicitante.dependencia')?.value);
  }

  getDependenciasSupervisor(index: number): DependenciaContratoMidResponse[] {
    const supervisor = this.getSupervisoresFormArray().at(index);
    return conGuardada(this.dependencias, this.dependenciasGuardadasSupervisor[index], supervisor?.get('dependencia')?.value);
  }

  /** Nombre de la dependencia guardada, desde el MID. Si falla queda la opción con su Id. */
  private cargarNombreDependencia(dependenciaId: number, tipo: 'solicitante' | 'supervisor', index = 0): void {
    this.contratoGeneralMidService.getDependencia(dependenciaId).subscribe({
      next: (dependencia) => {
        if (!dependencia?.nombre) return;
        if (tipo === 'solicitante') {
          this.dependenciaGuardadaSolicitante = dependenciaGuardada(dependenciaId, dependencia.nombre);
        } else if (this.dependenciasGuardadasSupervisor[index]?.nombre === dependenciaGuardada(dependenciaId).nombre) {
          // Al supervisor solo le falta el nombre si no traía dependencia_legado.
          this.dependenciasGuardadasSupervisor[index] = dependenciaGuardada(dependenciaId, dependencia.nombre);
        }
        this.cdRef.detectChanges();
      },
      error: () => console.warn(`No se pudo consultar la dependencia ${dependenciaId} en el MID.`),
    });
  }

  private crearSupervisorFormGroup() {
    return this._formBuilder.group({
      dependencia: [null, Validators.required],
      nombre: [{value: '', disabled: true}, Validators.required],
      cargo: [{value: '', disabled: true}, Validators.required],
      tipoControl: [null, Validators.required],
      codigoVerificacion: [{value: '', disabled: true}, Validators.required],
    });
  }

  private setupFormListeners(): void {
    this.setupSupervisorListeners(0);
  }

  private setupSupervisorListeners(index: number): void {
    const supervisor = this.getSupervisoresFormArray().at(index);

    supervisor.get('dependencia')?.valueChanges.pipe(
      distinctUntilChanged(),
      filter((dependenciaId) => dependenciaId !== null && dependenciaId !== undefined)
    ).subscribe((dependenciaId) => {
      if (this.cargandoDatosGuardados) return;
      this.cargarSupervisor(String(dependenciaId), index);
    });
  }

  private cargarSupervisor(dependenciaId: string, index: number, enCargaGuardada = false): void {
    if (!dependenciaId) return;

    const supervisor = this.getSupervisoresFormArray().at(index);

    this.ordenadoresSupervisoresMidService.getSupervisoresDependencia(dependenciaId)
      .pipe(
        finalize(() => {
          this.cdRef.detectChanges();
        })
      )
      .subscribe({
        next: (response: SupervisorResponse) => {
          if (response.Success && response.Data && response.Data.length > 0) {
            const supervisorData = response.Data[0];

            if (!enCargaGuardada && this.esMismaPersonaQueOtro(index, supervisorData.documento, dependenciaId)) {
              this.limpiarCamposSupervisor(supervisor, index);
              supervisor.get('dependencia')?.setValue(null, { emitEvent: false });
              this.alertService.showErrorAlert(MENSAJE_SUPERVISOR_REPETIDO, 'Supervisor repetido');
              this.cdRef.detectChanges();
              return;
            }

            const docGuardado = String(this.supervisorLegacy[index]?.documento ?? '').trim();
            const docVigente = String(supervisorData.documento ?? '').trim();

            if (enCargaGuardada && docGuardado && docVigente && docGuardado !== docVigente) {
              // No alterar el documento guardado de forma silenciosa (#456): informar cambio y permitir actualizar.
              this.supervisorFechasFin[index] = null;
              this.supervisorCambios[index] = {
                nombre: supervisorData.nombre,
                cargo: supervisorData.cargo,
                documento: docVigente,
                digitoVerificacion: String(supervisorData.digito_verificacion ?? ''),
                cargoId: String(supervisorData.cargo_id ?? ''),
                fechaFin: supervisorData.fecha_fin || null,
              };
              supervisor.patchValue({
                nombre: `Documento registrado: ${docGuardado}`,
                cargo: supervisor.get('cargo')?.value || 'Supervisor registrado',
              }, { emitEvent: false });
              this.cdRef.detectChanges();
              return;
            }

            this.supervisorCambios[index] = null;
            this.supervisorFechasFin[index] = supervisorData.fecha_fin || null;
            this.supervisorLegacy[index] = { documento: docVigente };
            supervisor.patchValue({
              nombre: supervisorData.nombre,
              cargo: supervisorData.cargo,
              codigoVerificacion: supervisorData.digito_verificacion,
              cargoId: supervisorData.cargo_id,
              documento: supervisorData.documento
            }, { emitEvent: false });
          } else {
            // Limpiar campos si no hay respuesta
            this.limpiarCamposSupervisor(supervisor, index);
            this.alertService.showAlert(
              'No se encontró información del supervisor para la dependencia seleccionada',
              'Sin datos'
            );
          }
          this.cdRef.detectChanges();
        },
        error: (error) => {
          console.error('Error al cargar supervisor:', error);
          this.alertService.showErrorAlert(
            'Ocurrió un error al cargar la información del supervisor',
            'Error'
          );
          this.limpiarCamposSupervisor(supervisor, index);
          this.cdRef.detectChanges();
        }
      });
  }

  formatearFechaFin(fecha: string | null | undefined): string {
    return formatearFechaVigencia(fecha);
  }

  esFechaVencida(fecha: string | null | undefined): boolean {
    return clasificarVigencia(fecha) === 'vencido';
  }

  actualizarSupervisorVigente(index: number): void {
    const cambio = this.supervisorCambios[index];
    if (!cambio || this.viewMode()) return;
    const supervisor = this.getSupervisoresFormArray().at(index);
    if (!supervisor) return;
    if (this.esMismaPersonaQueOtro(index, cambio.documento, supervisor.get('dependencia')?.value)) {
      this.alertService.showErrorAlert(MENSAJE_SUPERVISOR_REPETIDO, 'Supervisor repetido');
      return;
    }
    this.supervisorLegacy[index] = { documento: cambio.documento };
    this.supervisorFechasFin[index] = cambio.fechaFin;
    this.supervisorCambios[index] = null;
    supervisor.patchValue({
      nombre: cambio.nombre,
      cargo: cambio.cargo,
      codigoVerificacion: cambio.digitoVerificacion,
      cargoId: cambio.cargoId,
      documento: cambio.documento,
    }, { emitEvent: false });
    this.cdRef.detectChanges();
  }

  private limpiarCamposSupervisor(supervisorGroup: AbstractControl, index: number) {
    supervisorGroup.patchValue({
      nombre: '',
      cargo: '',
      codigoVerificacion: '',
      cargoId: '',
      documento: ''
    }, { emitEvent: false });

    this.supervisorLegacy[index] = { documento: '' };
    this.supervisorFechasFin[index] = null;
    this.supervisorCambios[index] = null;
  }

  private documentoSupervisor(index: number): string {
    return String(this.supervisorLegacy[index]?.documento ?? '').trim();
  }

  private dependenciaSupervisor(index: number): number | null {
    const dep = Number(this.getSupervisoresFormArray().at(index)?.get('dependencia')?.value);
    return Number.isInteger(dep) && dep > 0 ? dep : null;
  }

  private esMismaPersonaQueOtro(index: number, documento: unknown, dependenciaId?: unknown): boolean {
    const doc = String(documento ?? '').trim();
    const dep = Number(dependenciaId);
    const total = this.getSupervisoresFormArray().length;
    for (let j = 0; j < total; j++) {
      if (j === index) continue;
      const docOtro = this.documentoSupervisor(j);
      if (doc && docOtro && doc === docOtro) return true;
      if ((!doc || !docOtro) && Number.isInteger(dep) && dep > 0 && dep === this.dependenciaSupervisor(j)) {
        return true;
      }
    }
    return false;
  }

  /** Muestra el aviso y devuelve false si hay supervisores repetidos. */
  readonly validarSupervisoresUnicos = (): boolean => {
    if (!this.supervisoresRepetidos()) return true;
    this.alertService.showErrorAlert(MENSAJE_SUPERVISOR_REPETIDO, 'Supervisor repetido');
    return false;
  };

  supervisoresRepetidos(): boolean {
    const total = this.getSupervisoresFormArray().length;
    for (let i = 0; i < total; i++) {
      const docI = this.documentoSupervisor(i);
      const depI = this.dependenciaSupervisor(i);
      for (let j = i + 1; j < total; j++) {
        const docJ = this.documentoSupervisor(j);
        if (docI && docJ) {
          if (docI === docJ) return true;
        } else {
          const depJ = this.dependenciaSupervisor(j);
          if (depI !== null && depJ !== null && depI === depJ) return true;
        }
      }
    }
    return false;
  }

  /** Todas las dependencias activas (MID, Oikos); el selector tiene búsqueda. */
  private cargarDependencias(): void {
    this.contratoGeneralMidService
      .getDependencias()
      .pipe(
        finalize(() => {
          this.cdRef.detectChanges();
        })
      )
      .subscribe({
        next: (dependencias) => {
          this.dependencias = dependencias;
        },
        error: (error) => {
          console.error('Error al cargar dependencias:', error);
          this.alertService.showErrorAlert(
            'Ocurrió un error al cargar las dependencias, por favor intenta más tarde.',
            'Error al cargar dependencias'
          );
        },
      });
  }

  getSupervisoresFormArray() {
    return this.form.get('supervisores') as FormArray;
  }

  agregarSupervisor() {
    if (this.getSupervisoresFormArray().length >= 2) {
      this.alertService.showAlert(
        'Solo se permite un máximo de 2 supervisores por contrato',
        'Límite alcanzado'
      );
      return;
    }
    const supervisorGroup = this.crearSupervisorFormGroup();
    this.getSupervisoresFormArray().push(supervisorGroup);
    this.supervisorLegacy.push({ documento: '' });
    this.supervisorFechasFin.push(null);
    this.supervisorCambios.push(null);
    const newIndex = this.getSupervisoresFormArray().length - 1;
    this.setupSupervisorListeners(newIndex);
  }

  eliminarSupervisor(index: number) {
    if (this.getSupervisoresFormArray().length > 1) {
      this.getSupervisoresFormArray().removeAt(index);
      this.supervisorLegacy.splice(index, 1);
      this.supervisorFechasFin.splice(index, 1);
      this.supervisorCambios.splice(index, 1);
      this.dependenciasGuardadasSupervisor.splice(index, 1);
      this.cdRef.detectChanges();
    }
  }

  private checkStepCompleted(): void {
    const isCompleted = this.solicitanteSaved && this.supervisoresIds.length > 0;
    this.stepCompleted.emit(isCompleted);
  }

  async onInView(inView: boolean) {
    if (inView) {
      // this.loadSavedData();
    } else {
      console.log('Step Info General - out of view');
    }
  }
}

/** La dependencia guardada sigue entre las opciones aunque la lista no la traiga (inactiva o sin MID). */
function conGuardada(
  lista: DependenciaContratoMidResponse[],
  guardada: DependenciaContratoMidResponse | null | undefined,
  valor: unknown
): DependenciaContratoMidResponse[] {
  if (!guardada || Number(valor) !== guardada.id || lista.some((d) => d.id === guardada.id)) return lista;
  return [...lista, guardada];
}

/** Opción de la dependencia guardada; sin nombre se muestra el Id. */
function dependenciaGuardada(id: number, nombre?: string | null): DependenciaContratoMidResponse {
  return { id, nombre: nombre || `Dependencia guardada (Id ${id})` };
}
