import {
  ChangeDetectorRef,
  Component,
  effect,
  inject,
  input,
  OnInit,
  OnChanges,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormArray } from '@angular/forms';
import { MatTableDataSource } from '@angular/material/table';
import { PolizasService } from 'src/app/services/polizas.service';
import { ParametrosService } from 'src/app/services/parametros.service';
import { environment } from 'src/environments/environment';
import { firstValueFrom } from 'rxjs';
import { AmparoPolizaDto, ApiResponse, ContratoGeneral, ParametroListResponse, ParametroResponse } from 'src/app/types/types';
import { AlertService } from 'src/app/services/alert.service';
import { conservarCambiosSinGuardar } from '../cambios-sin-guardar';

export interface AmparosBatchResponse {
  creados?: AmparoPolizaDto[];
  errores?: { amparo: AmparoPolizaDto; error: string }[];
}

@Component({
    selector: 'app-paso-garantias',
    templateUrl: './paso-garantias.component.html',
    styleUrls: ['./paso-garantias.component.css'],
    standalone: false
})
export class PasoGarantiasComponent implements OnInit {
  /** #450: true mientras guarda; bloquea el botón y evita un segundo envío (Enter ×2, servicio lento). */
  guardando = signal<boolean>(false);
  nextStep = output<void>();
  prevStep = output<void>();
  stepCompleted = output<boolean>();
  contratoGeneral = input<ContratoGeneral>()
  viewMode = input<boolean>(false);

  form: FormGroup;
  datosExitentes = false;
  private idsOriginales: number[] = [];
  amparos: ParametroResponse[] = [];
  displayedColumns = ['id', 'amparo', 'suficiencia', 'descripcion', 'acciones'];
  dataSource: MatTableDataSource<FormGroup>;

  private readonly alertService = inject(AlertService);
  private readonly _formBuilder = inject(FormBuilder);
  private readonly parametrosService = inject(ParametrosService);
  private readonly polizasService = inject(PolizasService);
  private readonly cdRef = inject(ChangeDetectorRef);

  constructor(
  ) {
    this.form = this._formBuilder.group({
      filas: this._formBuilder.array([]),
    });
    this.dataSource = new MatTableDataSource<FormGroup>([]);
    effect(() => {
      if (this.contratoGeneral()) {
        this.loadSavedData();
      }
    });
  }

  /** Contrato cuyos datos muestra el formulario. */
  private contratoMostradoId: number | null = null;

  ngOnInit() {
    this.cargarTipoAmparos();
    this.form.statusChanges.subscribe(() => {
      this.stepCompleted.emit(this.form.valid && this.filasFormArray.length > 0);
    });
    this.aplicarModoVisualizacion();
  }

  /** En modo visualización el formulario queda en solo lectura. */
  private aplicarModoVisualizacion(): void {
    if (this.viewMode()) {
      this.form.disable({ emitEvent: false });
    }
  }

  /**
   * Indica qué suficiencia se muestra en la fila. En edición se usa el estado del
   * control; en visualización todo está deshabilitado, así que se decide por el amparo.
   */
  mostrarSuficiencia(fila: FormGroup, campo: 'suficienciaPorcentaje' | 'suficienciaSalarios'): boolean {
    if (!this.viewMode()) {
      return !!fila.get(campo)?.enabled;
    }
    const esCrec = fila.get('amparo')?.value?.toString() === environment.AMPARO_CREC_ID.toString();
    return campo === 'suficienciaSalarios' ? esCrec : !esCrec;
  }

  /** En modo visualización se omite la columna de acciones. */
  get columnasVisibles(): string[] {
    return this.viewMode()
      ? this.displayedColumns.filter((columna) => columna !== 'acciones')
      : this.displayedColumns;
  }

  get totalAmparos(): number {
    return this.filasFormArray.length;
  }

  get amparosValidos(): number {
    return this.filasFormArray.controls.filter((c) => c.valid).length;
  }

  get estadoCobertura(): string {
    if (this.filasFormArray.length === 0) {
      return 'Sin amparos';
    }
    // Un formulario deshabilitado nunca es valid: en visualización se evalúan los datos.
    const completo = this.viewMode()
      ? (this.filasFormArray.controls as FormGroup[]).every((fila) => this.filaCompleta(fila))
      : this.form.valid;
    return completo ? 'Completo' : 'Incompleto';
  }

  /** Regla de completitud de la fila aplicada a sus valores: amparo, suficiencia y descripción. */
  private filaCompleta(fila: FormGroup): boolean {
    const { amparo, suficienciaPorcentaje, suficienciaSalarios, descripcion } = fila.getRawValue();
    const suficiencia = this.mostrarSuficiencia(fila, 'suficienciaSalarios')
      ? suficienciaSalarios
      : suficienciaPorcentaje;
    return [amparo, suficiencia, descripcion].every(
      (valor) => valor !== null && valor !== undefined && `${valor}`.trim() !== ''
    );
  }

  private async loadSavedData(): Promise<void> {
    const contratoId = this.contratoGeneral()?.id;
    // No se pisan amparos agregados, cambiados o quitados sin guardar (#450, D15).
    if (conservarCambiosSinGuardar(this.form, this.contratoMostradoId, contratoId)) {
      this.contratoMostradoId = contratoId ?? null;
      return;
    }
    if (this.contratoGeneral()) {
      const response = await firstValueFrom(
        this.polizasService.getAmparos({
          query: `contrato_general_id.id:${this.contratoGeneral()?.id},activo:true`,
          sortby: 'id',
          order: 'asc',
          limit: 0,
        })
      );

      if (response.Success && response.Data.length > 0) {
        while (this.filasFormArray.length !== 0) {
          this.filasFormArray.removeAt(0);
        }
        this.idsOriginales = [];

        response.Data.forEach((amparo: any) => {
          const filaFormGroup = this.crearFilaFormGroup();
          this.configurarAmparoListener(filaFormGroup);
          const esSalarios =
            Number(amparo.tipo_valor_amparo_id) === 1 ||
            Number(amparo.amparo_id) === environment.AMPARO_CREC_ID;
          filaFormGroup.patchValue({
            id: amparo.id ?? null,
            amparo: amparo.amparo_id,
            suficienciaPorcentaje: !esSalarios ? amparo.suficiencia : '',
            suficienciaSalarios: esSalarios ? amparo.suficiencia : '',
            descripcion: amparo.descripcion,
          });

          if (amparo.id && Number(amparo.id) > 0) {
            this.idsOriginales.push(Number(amparo.id));
          }
          this.filasFormArray.push(filaFormGroup);
        });
        this.datosExitentes = true;
        this.actualizarDataSource();
      } else if (!this.viewMode()) {
        // Sin amparos guardados queda una sola fila vacía, también al recargar.
        while (this.filasFormArray.length !== 0) {
          this.filasFormArray.removeAt(0);
        }
        this.idsOriginales = [];
        this.agregarFila();
      }
      this.contratoMostradoId = contratoId ?? null;
      this.form.markAsPristine();
      this.aplicarModoVisualizacion();
      // En visualización no hay guardado: el estado del paso sale de los datos cargados.
      if (this.viewMode()) {
        this.stepCompleted.emit(this.estadoCobertura === 'Completo');
      }
    }
  }

  /**
   * Guarda las garantías con un diff por fila contra `idsOriginales`: filas
   * nuevas se crean en lote, filas existentes se actualizan una a una y las
   * filas quitadas por el usuario se eliminan (soft delete en el CRUD).
   */
  async guardarYContinuar() {
    if (this.guardando()) return;
    if (this.filasFormArray.length === 0) {
      this.alertService.showAlert(
        'Debe registrar al menos un amparo o garantía para el contrato',
        'Atención'
      );
      return;
    }

    if (!this.form.valid) {
      this.markFormGroupTouched(this.form);
      this.alertService.showAlert(
        'Por favor complete todos los campos obligatorios de los amparos',
        'Formulario incompleto'
      );
      return;
    }

    const formData = this.prepareFormData();

    if (!this.contratoGeneral()) {
      this.alertService.showErrorAlert('No se ha encontrado información del contrato');
      return;
    }

    this.guardando.set(true);
    try {
      const amparosNuevos = formData.filter((a) => !a.id);
      const amparosExistentes = formData.filter((a) => !!a.id);
      const idsActuales = new Set(amparosExistentes.map((a) => Number(a.id)));
      const idsEliminados = this.idsOriginales.filter((id) => !idsActuales.has(id));

      // 1. Actualizar amparos existentes uno por uno (PUT /amparos-polizas/:id espera objeto individual)
      if (amparosExistentes.length > 0) {
        await Promise.all(
          amparosExistentes.map((amparo) =>
            firstValueFrom(this.polizasService.putAmparo(Number(amparo.id), amparo))
          )
        );
      }

      // 2. Desactivar amparos retirados por el usuario (borrado lógico)
      if (idsEliminados.length > 0) {
        await Promise.all(
          idsEliminados.map((id) =>
            firstValueFrom(this.polizasService.deleteAmparo(id))
          )
        );
      }

      // 3. Crear amparos nuevos en lote
      if (amparosNuevos.length > 0) {
        const response: ApiResponse<AmparosBatchResponse | AmparoPolizaDto[]> | undefined =
          await firstValueFrom(this.polizasService.postAmparos(amparosNuevos));

        // El MID registra los amparos de a uno. Si alguno falla, responde Status 206
        // con { creados, errores: [{ amparo, error }] }
        const batchData = response?.Data as AmparosBatchResponse | undefined;
        const esParcial =
          response?.Status === 206 ||
          (batchData?.errores != null && batchData.errores.length > 0);

        if (esParcial) {
          const errores = batchData?.errores || [];
          const nombresErrores = errores.map((err) => {
            const amparoId = err.amparo?.amparo_id;
            const param = this.amparos.find((a) => Number(a.Id) === Number(amparoId));
            return param ? param.Nombre : `Amparo #${amparoId || 'desconocido'}`;
          });

          // Actualizar los IDs de los amparos que sí se crearon para no duplicarlos
          this.actualizarIdsCreados(batchData?.creados || []);

          const detalle = nombresErrores.length > 0
            ? `Los siguientes amparos no pudieron ser registrados: ${nombresErrores.join(', ')}.`
            : 'Algunos amparos no pudieron ser registrados.';

          this.alertService.showErrorAlert(
            `${detalle} Por favor verifique los datos e intente nuevamente.`,
            'Registro parcial de garantías'
          );
          return;
        }

        if (!response?.Success) {
          this.alertService.showErrorAlert(
            response?.Message || 'Ocurrió un error al guardar las garantías',
            'Error al guardar amparos'
          );
          return;
        }

        const creados = Array.isArray(response.Data) ? response.Data : [];
        this.actualizarIdsCreados(creados);
      }

      this.sincronizarIdsOriginales();
      // Lo guardado deja de ser un cambio pendiente: una recarga del contrato lo trae.
      this.form.markAsPristine();
      this.alertService.showSuccessAlert(
        'La información de garantías se ha guardado correctamente',
        'Datos guardados'
      );
      this.nextStep.emit();
    } catch (error: unknown) {
      const err = error as { message?: string } | undefined;
      this.alertService.showErrorAlert(
        err?.message || 'Ocurrió un error al enviar el amparo. Por favor, inténtelo de nuevo.',
        'Error al enviar amparo'
      );
    } finally {
      this.guardando.set(false);
    }
  }

  private actualizarIdsCreados(creados: AmparoPolizaDto[]): void {
    creados.forEach((creado) => {
      if (!creado?.id) return;
      const fila = this.filasFormArray.controls.find(
        (c) => Number(c.get('amparo')?.value) === Number(creado.amparo_id)
      );
      if (fila) {
        fila.patchValue({ id: Number(creado.id) }, { emitEvent: false });
      }
    });
    this.sincronizarIdsOriginales();
  }

  private sincronizarIdsOriginales(): void {
    this.idsOriginales = this.filasFormArray.controls
      .map((c) => Number(c.get('id')?.value))
      .filter((id) => Number.isFinite(id) && id > 0);
    this.datosExitentes = this.idsOriginales.length > 0;
  }

  get filasFormArray(): FormArray {
    return this.form.get('filas') as FormArray;
  }

  crearFilaFormGroup(): FormGroup {
    return this._formBuilder.group({
      id: [null],
      amparo: ['', Validators.required],
      suficienciaPorcentaje: ['', VALIDADORES_PORCENTAJE],
      suficienciaSalarios: [{ value: '', disabled: true }],
      descripcion: ['', Validators.required],
    });
  }

  agregarFila() {
    // Agregar o quitar una fila es un cambio sin guardar; al cargar se vuelve a marcar sin cambios.
    this.form.markAsDirty();
    const nuevaFila = this.crearFilaFormGroup();
    this.filasFormArray.push(nuevaFila);
    this.configurarAmparoListener(nuevaFila);
    this.actualizarDataSource();
    this.stepCompleted.emit(this.form.valid && this.filasFormArray.length > 0);
  }

  eliminarFila(index: number) {
    this.form.markAsDirty();
    this.filasFormArray.removeAt(index);
    this.actualizarDataSource();
    this.stepCompleted.emit(this.form.valid && this.filasFormArray.length > 0);
    this.cdRef.detectChanges();
  }

  actualizarDataSource() {
    this.dataSource.data = this.filasFormArray.controls as FormGroup[];
    this.cdRef.detectChanges();
  }

  configurarAmparoListener(filaFormGroup: FormGroup) {
    filaFormGroup.get('amparo')?.valueChanges.subscribe((id_amparo) => {
      if (id_amparo) {
        const idAmparoStr = id_amparo.toString();
        const tipoAmparoIdStr = environment.AMPARO_CREC_ID.toString();

        const suficienciaPorcentajeControl = filaFormGroup.get(
          'suficienciaPorcentaje'
        );
        const suficienciaSalariosControl = filaFormGroup.get(
          'suficienciaSalarios'
        );

        if (idAmparoStr === tipoAmparoIdStr) {
          suficienciaPorcentajeControl?.disable();
          suficienciaPorcentajeControl?.setValue('');
          if (!this.viewMode()) {
            suficienciaSalariosControl?.enable();
          }
          suficienciaSalariosControl?.setValidators(Validators.required);
        } else {
          if (!this.viewMode()) {
            suficienciaPorcentajeControl?.enable();
          }
          suficienciaPorcentajeControl?.setValidators(VALIDADORES_PORCENTAJE);
          suficienciaSalariosControl?.disable();
          suficienciaSalariosControl?.setValue('');
        }

        suficienciaPorcentajeControl?.updateValueAndValidity();
        suficienciaSalariosControl?.updateValueAndValidity();
        this.cdRef.detectChanges();
      }
    });
  }

  onlyNumbersFrom1To100(event: KeyboardEvent, currentValue: string) {
    const allowedKeys = [
      'Backspace',
      'Tab',
      'End',
      'Home',
      'ArrowLeft',
      'ArrowRight',
      'Delete',
    ];

    // Atajos (copiar, pegar, seleccionar todo, deshacer): el pegado se valida en pegarPorcentaje.
    if (allowedKeys.includes(event.key) || event.ctrlKey || event.metaKey) {
      return;
    }

    const pattern = /^[0-9]$/;

    if (!pattern.test(event.key)) {
      event.preventDefault();
      return;
    }

    if (!porcentajeValido(textoResultante(event.target as HTMLInputElement, currentValue, event.key))) {
      event.preventDefault();
    }
  }

  /** Pegar en el porcentaje: solo si el resultado (con la selección reemplazada) queda entre 1 y 100. */
  pegarPorcentaje(event: ClipboardEvent, currentValue: string) {
    const pegado = (event.clipboardData?.getData('text') ?? '').trim();
    if (!porcentajeValido(textoResultante(event.target as HTMLInputElement, currentValue, pegado))) {
      event.preventDefault();
    }
  }

  onlyPositiveIntegers(event: KeyboardEvent, currentValue: string) {
    const allowedKeys = [
      'Backspace',
      'Tab',
      'End',
      'Home',
      'ArrowLeft',
      'ArrowRight',
      'Delete',
    ];
    const pattern = /^[0-9]$/;

    if (!allowedKeys.includes(event.key) && !pattern.test(event.key)) {
      event.preventDefault();
      return;
    }

    const newValue = currentValue + event.key;
    const numValue = parseInt(newValue, 10);

    if (numValue === 0) {
      event.preventDefault();
    }
  }

  cargarTipoAmparos() {
    this.parametrosService
      .get<ParametroListResponse>(
        `parametro?query=TipoParametroId:${environment.AMPARO_ID},Activo:true&limit=0&sortby=nombre&order=asc&fields=Id,Nombre`
      )
      .subscribe((Response: ParametroListResponse) => {
        if (Response.Status == '200') {
          this.amparos = Response.Data;
        }
      });
  }

  onSubmit() {
    if (this.form.valid) {
      this.guardarYContinuar();
    } else {
      this.markFormGroupTouched(this.form);
    }
  }

  sendDataToApi(data: AmparoPolizaDto[]) {
    this.polizasService.postAmparos(data).subscribe({
      next: (response: ApiResponse<any>) => {
        this.alertService.showSuccessAlert(
          `El amparo se ha enviado correctamente. IDs: ${response.Data.map(
            (obj: { id: any }) => obj.id
          ).join(', ')}`,
          'Amparo enviado correctamente'
        );
      },
      error: (error: any) => {
        this.alertService.showErrorAlert(
          'Ocurrió un error al enviar el amparo. Por favor, inténtelo de nuevo.',
          'Error al enviar amparo'
        );
      },
    });
  }

  markFormGroupTouched(formGroup: FormGroup | FormArray) {
    Object.values(formGroup.controls).forEach((control) => {
      if (control instanceof FormGroup || control instanceof FormArray) {
        this.markFormGroupTouched(control);
      } else {
        control.markAsTouched();
      }
    });
  }

  prepareFormData(): AmparoPolizaDto[] {
    return this.filasFormArray.controls.map((control) => {
      const formGroup = control as FormGroup;
      const idRaw = formGroup.get('id')?.value;
      const dto: AmparoPolizaDto = {
        ...(idRaw ? { id: Number(idRaw) } : {}),
        amparo_id: formGroup.get('amparo')?.value,
        suficiencia: Number(
          formGroup.get('suficienciaSalarios')?.enabled
            ? formGroup.get('suficienciaSalarios')?.value
            : formGroup.get('suficienciaPorcentaje')?.value
        ),
        descripcion: formGroup.get('descripcion')?.value,
        contrato_general_id: this.contratoGeneral()?.id as number,
        tipo_valor_amparo_id: formGroup.get('suficienciaSalarios')?.enabled
          ? 1
          : 2,
      };
      return dto;
    });
  }

  getAmparosDisponibles(currentIndex: number): any[] {
    const amparosSeleccionados = this.filasFormArray.controls
      .map((control, index) =>
        index !== currentIndex ? control.get('amparo')?.value : null
      )
      .filter((value) => value !== null);
    return this.amparos.filter(
      (amparo: any) => !amparosSeleccionados.includes(amparo.Id)
    );
  }

  async onInView(inView: boolean) {
    if (inView) {
      //await this.loadSavedData();
    } else {
      console.log('Paso Garantías - out of view');
    }
  }
}

/** Porcentaje de un amparo: entero de 1 a 100. */
const VALIDADORES_PORCENTAJE = [
  Validators.required,
  Validators.pattern(/^\d+$/),
  Validators.min(1),
  Validators.max(100),
];

function porcentajeValido(texto: string): boolean {
  if (!/^\d{1,3}$/.test(texto)) return false;
  const n = parseInt(texto, 10);
  return n >= 1 && n <= 100;
}

/** El texto que quedaría en el campo al insertar `insertado`, reemplazando lo seleccionado. */
function textoResultante(input: HTMLInputElement | null, actual: unknown, insertado: string): string {
  const texto = actual === null || actual === undefined ? '' : String(actual);
  const inicio = input?.selectionStart ?? texto.length;
  const fin = input?.selectionEnd ?? inicio;
  return texto.slice(0, inicio) + insertado + texto.slice(fin);
}
