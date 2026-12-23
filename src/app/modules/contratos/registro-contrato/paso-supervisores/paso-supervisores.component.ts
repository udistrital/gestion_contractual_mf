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
import {firstValueFrom} from "rxjs";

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
  contratoGeneral = input<ContratoGeneral>();
  viewMode = input<boolean>(false);

  /**
   * Cada fila del formulario guarda sus propios datos (controles sin validación): `id` del
   * registro en supervisor_contrato, `documento` del supervisor (llega del MID de ordenadores
   * y supervisores) y `dependenciaGuardadaId`, la dependencia con la que se guardó. Nada se
   * toma por posición: eliminar una fila se lleva sus datos (#447).
   */
  /** Ids de registros guardados cuyas filas se eliminaron: se desactivan al guardar. */
  supervisoresPorDesactivar: number[] = [];
  // El formulario no pide sede: se listan todas las dependencias activas del MID. Al cargar un contrato, el nombre de la
  // dependencia guardada sale de GET espacios-fisicos/dependencias/{id}; si el MID falla,
  // se ofrece con su Id para que se vea sin borrarla.
  dependencias: DependenciaContratoMidResponse[] = [];
  dependenciaGuardadaSolicitante: DependenciaContratoMidResponse | null = null;
  /** Opción de la dependencia guardada de cada fila (por fila, no por posición). */
  private readonly dependenciasGuardadasSupervisor = new WeakMap<AbstractControl, DependenciaContratoMidResponse>();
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

  /** Ids guardados de las filas del formulario, en orden. */
  get supervisoresIds(): number[] {
    return this.getSupervisoresFormArray().controls
      .map((fila) => Number(fila.get('id')?.value))
      .filter((id) => id > 0);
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
            if (
              supervisores.length > 1 &&
              this.getSupervisoresFormArray().length < 2
            ) {
              this.agregarSupervisor();
            }

            supervisores.forEach((supervisor, index) => {
              const supervisorForm = this.getSupervisoresFormArray().at(index);
              if (!supervisorForm) return;

              const depId = Number(supervisor.dependencia_id);
              supervisorForm.patchValue({
                id: supervisor.id ?? null,
                documento: String(supervisor.documento ?? ''),
                dependenciaGuardadaId: depId || null,
              }, { emitEvent: false });

              if (depId) {
                this.dependenciasGuardadasSupervisor.set(supervisorForm, dependenciaGuardada(depId, supervisor.dependencia_legado));
                this.cargarSupervisor(String(depId), supervisorForm, true);
                this.cargarNombreDependencia(depId, 'supervisor', supervisorForm);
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
    this.guardando.set(true);
    try {
      await this.guardarSupervisoresSinBloqueo();
    } finally {
      this.guardando.set(false);
      this.cdRef.detectChanges();
    }
  }

  private async guardarSupervisoresSinBloqueo() {
    if (!this.contratoGeneral()) {
      this.alertService.showErrorAlert(
        'No se ha encontrado información del contrato'
      );
      return;
    }

    const supervisoresArray = this.getSupervisoresFormArray();
    if (supervisoresArray.length === 0) {
      this.alertService.showErrorAlert('El contrato debe tener al menos un supervisor');
      return;
    }

    if (this.form.get('supervisores')?.invalid) {
      this.form.get('supervisores')?.markAllAsTouched();
      this.alertService.showErrorAlert(
        'Por favor, complete todos los campos requeridos de los supervisores'
      );
      return;
    }

    // Una fila nueva o a la que se le cambió la dependencia necesita el documento de la
    // persona; sin él se guardaría el registro con los datos de otra.
    const sinDocumento = supervisoresArray.controls.findIndex(
      (fila) => !String(fila.get('documento')?.value ?? '').trim() && this.cambioLaPersona(fila)
    );
    if (sinDocumento >= 0) {
      this.alertService.showErrorAlert(
        `No se tiene el documento del supervisor ${sinDocumento + 1}. Seleccione de nuevo su dependencia.`
      );
      return;
    }

    // 1) Se actualizan o crean las filas en orden y de una en una: el supervisor 1 se crea
    // antes que el 2, así el principal (activo con menor id) es el primero de la lista (#447).
    // Cada id se guarda en su fila apenas se crea: el reintento la actualiza, no la duplica.
    // 2) Después se desactivan las filas eliminadas, para no dejar el contrato sin supervisor.
    let filaEnCurso = 0;
    try {
      for (let i = 0; i < supervisoresArray.length; i++) {
        filaEnCurso = i;
        const fila = supervisoresArray.at(i);
        const supervisorData = this.datosSupervisor(fila);
        const supervisorId = Number(fila.get('id')?.value);
        if (supervisorId) {
          await firstValueFrom(
            this.contratoGeneralCrudService.putSupervisor(supervisorId, supervisorData)
          );
        } else {
          const creado = await firstValueFrom(
            this.contratoGeneralCrudService.postSupervisor(supervisorData)
          );
          const id = Number(creado?.Data?.id);
          if (!id) throw new Error(`El CRUD no devolvió el id del supervisor ${i + 1}`);
          fila.patchValue({ id }, { emitEvent: false });
        }
        fila.patchValue({ dependenciaGuardadaId: supervisorData.dependencia_id }, { emitEvent: false });
      }
    } catch (error) {
      console.error('Error saving supervisors:', error);
      const guardados = filaEnCurso > 0
        ? ` Los supervisores anteriores al ${filaEnCurso + 1} quedaron guardados; al intentar de nuevo se actualizan, no se duplican.`
        : '';
      this.alertService.showErrorAlert(`Ocurrió un error al guardar el supervisor ${filaEnCurso + 1}.${guardados}`);
      this.cdRef.detectChanges();
      return;
    }

    // Borrado lógico (DELETE del CRUD pone activo = false). Los que fallan quedan pendientes
    // y se reintentan al volver a guardar.
    const fallidos: number[] = [];
    for (const id of [...this.supervisoresPorDesactivar]) {
      try {
        await firstValueFrom(this.contratoGeneralCrudService.deleteSupervisor(id));
        this.supervisoresPorDesactivar = this.supervisoresPorDesactivar.filter((pendiente) => pendiente !== id);
      } catch (error) {
        console.error(`Error al desactivar el supervisor ${id}:`, error);
        fallidos.push(id);
      }
    }
    if (fallidos.length > 0) {
      this.checkStepCompleted();
      this.alertService.showErrorAlert(
        `Los supervisores del formulario quedaron guardados, pero no se pudo desactivar ${
          fallidos.length === 1 ? 'el supervisor eliminado' : 'los supervisores eliminados'
        } (registro ${fallidos.join(', ')}), que sigue activo en el contrato. Guarde de nuevo para reintentar.`
      );
      this.cdRef.detectChanges();
      return;
    }

    try {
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

      this.alertService.showSuccessAlert(
        'La información de los supervisores se ha guardado correctamente'
      );
    } catch (error) {
      console.error('Error saving supervisors:', error);
      this.alertService.showErrorAlert('Ocurrió un error al guardar el tipo y alcance del control');
    } finally {
      this.cdRef.detectChanges();
    }
  }

  /** Cuerpo del supervisor de una fila, solo con los datos de esa fila. */
  private datosSupervisor(fila: AbstractControl): SupervisorToSave {
    // Las columnas numéricas del CRUD se envían como enteros (null si no hay valor).
    const entero = (valor: unknown): number | null =>
      valor === null || valor === undefined || String(valor).trim() === '' ? null : Number(valor);
    const documento = entero(fila.get('documento')?.value);
    // cargo_id y el documento no vienen del formulario: sin valor no se envían, porque un null
    // en el PUT borra lo guardado (solo pasa con un registro anterior sin documento).
    return {
      // Las columnas de legado (sede, dependencia y cargo) no se escriben.
      ...(documento === null ? {} : { supervisor_id: documento, documento }), // TODO: Validar Supervisor ID
      digito_verificacion: entero(fila.get('codigoVerificacion')?.value),
      dependencia_id: entero(fila.get('dependencia')?.value),
      contrato_general_id: { id: this.contratoGeneral()?.id as number },
    };
  }

  /** Fila nueva o con una dependencia distinta de la guardada: es otra persona. */
  private cambioLaPersona(fila: AbstractControl): boolean {
    const guardada = Number(fila.get('dependenciaGuardadaId')?.value);
    return !Number(fila.get('id')?.value) || Number(fila.get('dependencia')?.value) !== guardada;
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

    this.nextStep.emit();
  }

  // Métodos existentes mantenidos
  getDependenciasSolicitante(): DependenciaContratoMidResponse[] {
    return conGuardada(this.dependencias, this.dependenciaGuardadaSolicitante, this.form.get('solicitante.dependencia')?.value);
  }

  getDependenciasSupervisor(index: number): DependenciaContratoMidResponse[] {
    const supervisor = this.getSupervisoresFormArray().at(index);
    if (!supervisor) return this.dependencias;
    return conGuardada(this.dependencias, this.dependenciasGuardadasSupervisor.get(supervisor), supervisor.get('dependencia')?.value);
  }

  /** Nombre de la dependencia guardada, desde el MID. Si falla queda la opción con su Id. */
  private cargarNombreDependencia(dependenciaId: number, tipo: 'solicitante' | 'supervisor', fila?: AbstractControl): void {
    this.contratoGeneralMidService.getDependencia(dependenciaId).subscribe({
      next: (dependencia) => {
        if (!dependencia?.nombre) return;
        if (tipo === 'solicitante') {
          this.dependenciaGuardadaSolicitante = dependenciaGuardada(dependenciaId, dependencia.nombre);
        } else if (fila && this.dependenciasGuardadasSupervisor.get(fila)?.nombre === dependenciaGuardada(dependenciaId).nombre) {
          // Al supervisor solo le falta el nombre si no traía dependencia_legado.
          this.dependenciasGuardadasSupervisor.set(fila, dependenciaGuardada(dependenciaId, dependencia.nombre));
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
      // Datos propios de la fila (ver supervisoresPorDesactivar).
      id: [null as number | null],
      documento: [''],
      dependenciaGuardadaId: [null as number | null],
    });
  }

  private setupFormListeners(): void {
    this.setupSupervisorListeners(this.getSupervisoresFormArray().at(0));
  }

  /** El listener queda atado a su fila, no a una posición que cambia al eliminar. */
  private setupSupervisorListeners(supervisor: AbstractControl): void {
    supervisor.get('dependencia')?.valueChanges.pipe(
      distinctUntilChanged(),
      filter((dependenciaId) => dependenciaId !== null && dependenciaId !== undefined)
    ).subscribe((dependenciaId) => {
      if (this.cargandoDatosGuardados) return;
      // Otra dependencia es otra persona: el documento anterior no se conserva.
      supervisor.patchValue({ documento: '' }, { emitEvent: false });
      this.cargarSupervisor(String(dependenciaId), supervisor);
    });
  }

  /**
   * Datos del supervisor de la dependencia (MID de ordenadores y supervisores). Al cargar un
   * contrato guardado (`alCargar`), si el MID no responde se conserva el documento guardado.
   */
  private cargarSupervisor(dependenciaId: string, supervisor: AbstractControl, alCargar = false): void {
    if (!dependenciaId) return;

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

            supervisor.patchValue({
              nombre: supervisorData.nombre,
              cargo: supervisorData.cargo,
              codigoVerificacion: supervisorData.digito_verificacion,
              cargoId: supervisorData.cargo_id,
              documento: supervisorData.documento
            }, { emitEvent: false });
          } else {
            // Limpiar campos si no hay respuesta
            this.limpiarCamposSupervisor(supervisor, alCargar);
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
          this.limpiarCamposSupervisor(supervisor, alCargar);
          this.cdRef.detectChanges();
        }
      });
  }

  private limpiarCamposSupervisor(supervisorGroup: AbstractControl, conservarDocumento = false) {
    supervisorGroup.patchValue({
      nombre: '',
      cargo: '',
      codigoVerificacion: '',
      cargoId: '',
      ...(conservarDocumento ? {} : { documento: '' }),
    }, { emitEvent: false });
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
    this.setupSupervisorListeners(supervisorGroup);
  }

  /**
   * Quita la fila con sus datos. Si ya estaba guardada, su registro se desactiva al guardar
   * (después de guardar las demás); una fila sin guardar solo se quita. Siempre queda una.
   */
  eliminarSupervisor(index: number) {
    const supervisores = this.getSupervisoresFormArray();
    if (supervisores.length <= 1) return;
    const id = Number(supervisores.at(index)?.get('id')?.value);
    if (id && !this.supervisoresPorDesactivar.includes(id)) {
      this.supervisoresPorDesactivar.push(id);
    }
    supervisores.removeAt(index);
    this.cdRef.detectChanges();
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
