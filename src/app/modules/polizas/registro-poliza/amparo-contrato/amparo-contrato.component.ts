import {
  Component,
  EventEmitter,
  OnInit,
  OnDestroy,
  OnChanges,
  Input,
  Output,
  SimpleChanges,
} from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  FormControl,
  Validators,
  FormArray,
} from '@angular/forms';
import { MatTableDataSource } from '@angular/material/table';
import { PolizasService } from '../../../../services/polizas.service';
import { ParametrosService } from '../../../../services/parametros.service';
import { Subscription, firstValueFrom } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { environment } from '../../../../../environments/environment';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AlertService } from '../../../../services/alert.service';
import { abrirVentanaPdf, mostrarPdfEnVentana } from '../../../../utils/visor-pdf';
import { fechaLocal } from '../../../../utils/fechas';
import { leerErrorHttp } from '../../../../services/estados-poliza.service';
import { conPuntoFinal } from '../../../../utils/textos';
import { nombreEstadoPoliza } from '../../../../types/estados-poliza.models';

interface Amparo {
  id: number;
  descripcion: string;
  tipo_valor_amparo_id: number;
  suficiencia: string;
  poliza_id: number | null;
  valor: string | null;
  fecha_inicio: Date | null;
  fecha_fin: Date | null;
  amparo: string | null;
}

interface AmparoParametro {
  Id: number;
  Nombre: string;
  CodigoAbreviacion: string;
}

@Component({
  selector: 'app-amparo-contrato',
  templateUrl: './amparo-contrato.component.html',
  styleUrls: ['./amparo-contrato.component.css'],
  standalone: false,
})
export class AmparoContratoComponent implements OnInit, OnChanges, OnDestroy {
  @Input() set contratoId(value: string | null) {
    this._contratoId = value;
    if (value) {
      this.loadAmparosParametros();
    }
  }
  get contratoId(): string | null {
    return this._contratoId;
  }
  private _contratoId: string | null = null;

  /** Póliza a la que se vinculan los amparos. Sin ella no se puede registrar. */
  @Input() polizaId: number | null = null;

  /**
   * Rectoría (#447): "Registrar" guarda póliza y amparos, pero ya no genera ni sube el acta
   * sin firmar; el acta firmada se carga después con registrar-acta. IDEXUD, como hoy.
   */
  @Input() conFlujoActa = false;

  /** Los amparos solo se editan en POR_REGISTRAR_ACTA y RECHAZADA (#447). */
  @Input() editable = true;

  /** Avisa que los amparos se registraron, para volver a consultar el estado del acta. */
  @Output() amparosRegistrados = new EventEmitter<void>();

  form: FormGroup;
  amparosDisponibles: Amparo[] = [];
  /** Todos los amparos activos del contrato, tal como los devuelve el MID. */
  private todosLosAmparos: Amparo[] = [];
  /** Ids ya vinculados a `polizaId` al momento de cargar, para el diff al registrar. */
  private idsVinculadosOriginales: number[] = [];
  displayedColumns = [
    'id',
    'amparo',
    'tipo_valor_amparo',
    'suficiencia',
    'valor',
    'fecha_inicio',
    'fecha_fin',
    'acciones',
  ];
  dataSource: MatTableDataSource<Amparo>;
  isRegistrando = false;
  generandoBorrador = false;
  private subscription: Subscription = new Subscription();
  private amparosParametros: AmparoParametro[] = [];

  constructor(
    private fb: FormBuilder,
    private polizasService: PolizasService,
    private parametrosService: ParametrosService,
    private snackBar: MatSnackBar,
    private alertService: AlertService
  ) {
    this.form = this.fb.group({
      amparoSeleccionado: [''],
      amparos: this.fb.array([]),
    });
    this.dataSource = new MatTableDataSource<Amparo>([]);
  }

  private loadAmparosParametros() {
    this.subscription.add(
      this.parametrosService
        .get(`parametro?query=TipoParametroId:${environment.AMPARO_ID}&limit=0`)
        .pipe(
          map((response: any) => response.Data as AmparoParametro[]),
          catchError((error: any) => {
            console.error('Error loading amparos parametros:', error);
            this.showErrorMessage('Error al cargar los parámetros de amparos');
            return [];
          })
        )
        .subscribe((amparos: AmparoParametro[]) => {
          this.amparosParametros = amparos;
          if (this.contratoId) {
            this.loadAmparos();
          }
        })
    );
  }

  loadAmparos() {
    if (!this.contratoId) return;

    this.subscription.add(
      this.polizasService
        .getAmparosContratoMid(this.contratoId)
        .pipe(
          map((response: any) => {
            if (!response || !response.Data || response.Data.length === 0) {
              throw new Error('NO_AMPAROS');
            }
            return response.Data as Amparo[];
          }),
          catchError((error: any) => {
            if (
              error.status === 404 ||
              error.status === 400 ||
              error.message === 'NO_AMPAROS'
            ) {
              this.showErrorMessage(
                `No se encontraron amparos para el contrato con ID ${this.contratoId}, ` +
                  'por favor completa ese paso en el módulo de registrar contrato'
              );
            } else {
              this.showErrorMessage('Error al cargar los amparos del contrato');
            }

            this.updateForm();
            return [];
          })
        )
        .subscribe((amparos: Amparo[]) => {
          this.todosLosAmparos = amparos;
          this.aplicarSeparacionPorPoliza();
        })
    );
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['polizaId'] && !changes['polizaId'].firstChange) {
      this.aplicarSeparacionPorPoliza();
    }
    if (changes['editable']) {
      this.aplicarEdicion();
    }
  }

  /** Solo lectura: deshabilita la selección y las filas (los valores siguen visibles). */
  private aplicarEdicion() {
    if (this.editable) {
      this.form.enable({ emitEvent: false });
    } else {
      this.form.disable({ emitEvent: false });
    }
  }

  /**
   * Separa los amparos del contrato entre los ya vinculados a `polizaId`
   * (precargados en la tabla) y los disponibles para agregar.
   */
  private aplicarSeparacionPorPoliza() {
    this.updateForm();

    if (this.polizaId) {
      const vinculados = this.todosLosAmparos.filter(
        (a) => a.poliza_id === this.polizaId
      );
      this.idsVinculadosOriginales = vinculados.map((a) => a.id);
      vinculados.forEach((amparo) => this.addAmparoToForm(amparo));
      this.amparosDisponibles = this.todosLosAmparos.filter(
        (a) => a.poliza_id !== this.polizaId
      );
    } else {
      this.idsVinculadosOriginales = [];
      this.amparosDisponibles = [...this.todosLosAmparos];
    }
  }

  private showErrorMessage(message: string) {
    this.snackBar.open(message, 'Cerrar', {
      duration: 5000,
      horizontalPosition: 'center',
      verticalPosition: 'top',
      panelClass: ['error-snackbar'],
    });
  }

  private showInfoMessage(message: string) {
    this.snackBar.open(message, 'Cerrar', {
      duration: 4000,
      horizontalPosition: 'center',
      verticalPosition: 'top',
    });
  }

  updateForm() {
    this.amparosFormArray.clear();
    this.dataSource.data = [];
  }

  addAmparo() {
    if (!this.editable) return;
    const amparoSeleccionadoId = this.form.get('amparoSeleccionado')?.value;
    const amparoIndex = this.amparosDisponibles.findIndex(
      (a) => a.id === amparoSeleccionadoId
    );

    if (amparoIndex > -1) {
      const [amparo] = this.amparosDisponibles.splice(amparoIndex, 1);
      this.addAmparoToForm(amparo);
      this.form.get('amparoSeleccionado')?.setValue('');
    }
  }

  private addAmparoToForm(amparo: Amparo) {
    const amparoGroup = this.fb.group({
      id: [amparo.id],
      descripcion: [amparo.descripcion],
      tipo_valor_amparo_id: [amparo.tipo_valor_amparo_id],
      tipo_valor_amparo: [
        // 1 = SMLV, 2 = Porcentaje (ver amparo-poliza.entity.ts)
        amparo.tipo_valor_amparo_id === 1 ? 'SMLV' : 'Porcentaje',
      ],
      suficiencia: [amparo.suficiencia],
      valor: [amparo.valor || '', Validators.required],
      fecha_inicio: [fechaLocal(amparo.fecha_inicio), Validators.required],
      fecha_fin: [fechaLocal(amparo.fecha_fin), Validators.required],
      amparo: [amparo.amparo || '', Validators.required],
    });

    this.amparosFormArray.push(amparoGroup);
    this.updateDataSource();
  }

  removeAmparo(index: number) {
    if (!this.editable) return;
    const removedAmparo = this.amparosFormArray.at(index).value;
    this.amparosDisponibles.push(removedAmparo);
    this.amparosFormArray.removeAt(index);
    this.updateDataSource();
  }

  private updateDataSource() {
    this.aplicarEdicion();
    this.dataSource.data = this.amparosFormArray.controls.map(
      (control) => control.getRawValue()
    );
  }

  get amparosFormArray(): FormArray {
    return this.form.get('amparos') as FormArray;
  }

  getFormControl(index: number, controlName: string): FormControl {
    return this.amparosFormArray.at(index).get(controlName) as FormControl;
  }

  /** Bloquea un segundo registro mientras la confirmación está abierta. */
  private confirmando = false;

  private confirmarRegistro() {
    return this.conFlujoActa
      ? this.alertService.showConfirmAlert(
          'Se registrarán los amparos de la póliza. Después descargue el acta de ' +
            'aprobación, fírmela y cárguela en la sección "Acta de aprobación de la póliza".',
          '¿Registrar los amparos?'
        )
      : this.alertService.showConfirmAlert(
          'Se registrarán los amparos y, con estos mismos datos, se generará el ' +
            'acta de aprobación de la póliza, que quedará guardada en el gestor ' +
            'documental y asociada al contrato. Si desea revisarla antes, use el ' +
            'botón "Ver" para la previsualización del acta.',
          '¿Registrar los amparos y guardar el acta?'
        );
  }

  /**
   * Vincula a `polizaId` los amparos que quedaron en la tabla y desvincula
   * (poliza_id: null) los que estaban vinculados y el usuario quitó. Sin el flujo del
   * acta (IDEXUD), con los mismos datos genera el acta de aprobación y la guarda; en
   * Rectoría el acta firmada se carga después (#447). Antes se pide confirmación.
   */
  async registrarAmparos() {
    if (this.isRegistrando || this.confirmando || !this.editable) return;
    if (!this.polizaId) {
      this.showErrorMessage('Primero guarde los datos básicos de la póliza');
      return;
    }

    if (this.amparosFormArray.invalid) {
      this.amparosFormArray.markAllAsTouched();
      return;
    }

    this.confirmando = true;
    const confirmacion = await this.confirmarRegistro().finally(() => {
      this.confirmando = false;
    });
    if (!confirmacion?.isConfirmed) return;

    this.isRegistrando = true;
    const filas = this.amparosFormArray.getRawValue() as Array<{
      id: number;
      amparo: string;
      valor: string;
      fecha_inicio: Date | string;
      fecha_fin: Date | string;
    }>;
    const idsActuales = filas.map((fila) => fila.id);
    const desvinculados = this.idsVinculadosOriginales
      .filter((id) => !idsActuales.includes(id))
      .map((id) => ({
        id,
        amparo: this.todosLosAmparos.find((a) => a.id === id)?.amparo || `amparo ${id}`,
      }));
    const total = filas.length + desvinculados.length;
    let guardados = 0;
    let pendiente: { amparo: string; accion: 'registrar' | 'quitar' } | null = null;
    try {
      // Uno a uno y en orden. Los errores no pasan por la alerta genérica: se informa
      // qué amparo falló y cuántos quedaron guardados (#447).
      for (const fila of filas) {
        pendiente = { amparo: fila.amparo || `amparo ${fila.id}`, accion: 'registrar' };
        await firstValueFrom(
          this.polizasService.putAmparo(
            fila.id,
            {
              poliza_id: this.polizaId,
              valor: Number(fila.valor),
              fecha_inicio: this.toIsoDate(fila.fecha_inicio),
              fecha_fin: this.toIsoDate(fila.fecha_fin),
            },
            'todos'
          )
        );
        guardados++;
      }

      for (const quitado of desvinculados) {
        pendiente = { amparo: quitado.amparo, accion: 'quitar' };
        await firstValueFrom(
          this.polizasService.putAmparo(quitado.id, { poliza_id: null }, 'todos')
        );
        guardados++;
      }
      pendiente = null;

      this.showInfoMessage('Amparos registrados correctamente para la póliza');
      this.loadAmparos();
      if (!this.conFlujoActa) {
        await this.guardarActaAprobacion();
      }
      this.amparosRegistrados.emit();
    } catch (error) {
      this.showErrorMessage(this.mensajeFallaRegistro(error, pendiente, guardados, total));
      if (pendiente && leerErrorHttp(error).status === 409) {
        // La póliza cambió de estado: se muestra lo guardado y se vuelve a consultar el
        // estado, que deja los amparos en solo lectura.
        this.loadAmparos();
        this.amparosRegistrados.emit();
      }
      // Otra falla: la tabla conserva las filas y los valores digitados para reintentar.
    } finally {
      this.isRegistrando = false;
    }
  }

  /**
   * Falla a mitad del registro: qué amparo falló, por qué (mensaje del MID) y cuántos
   * quedaron guardados. Los PUT vinculan o desvinculan, así que repetir "Registrar" no
   * duplica nada.
   */
  private mensajeFallaRegistro(
    error: unknown,
    pendiente: { amparo: string; accion: 'registrar' | 'quitar' } | null,
    guardados: number,
    total: number
  ): string {
    if (!pendiente) return 'Ocurrió un error al registrar los amparos';
    const { status, cuerpo, mensaje } = leerErrorHttp(error);
    const motivo = conPuntoFinal(mensaje);
    const accion = pendiente.accion === 'quitar' ? 'quitar de la póliza' : 'registrar';
    if (status === 409) {
      // El MID informa el estado con su código; aquí se muestra el nombre legible.
      const bloqueadas: Array<{ estado: any }> = Array.isArray(cuerpo?.Data?.polizas_bloqueadas)
        ? cuerpo.Data.polizas_bloqueadas
        : [];
      const explicacion = bloqueadas.length
        ? `La póliza está en "${nombreEstadoPoliza(bloqueadas[0].estado)}": los amparos solo se ` +
          'modifican con la póliza en "Por registrar acta" o "Rechazada".'
        : motivo;
      return (
        `${explicacion} ${guardados === 0 ? 'Ningún amparo se modificó.' : `Quedaron guardados ${guardados} de ${total} amparos.`} ` +
        'Se actualizó el estado de la póliza.'
      );
    }
    return (
      `No se pudo ${accion} el amparo "${pendiente.amparo}": ${motivo} ` +
      `Quedaron guardados ${guardados} de ${total} amparos. Vuelva a "Registrar" para ` +
      'completar: los ya guardados no se duplican.'
    );
  }

  /**
   * Muestra un borrador del acta de aprobación con los amparos tal como están
   * en la tabla (aún sin registrar), en una ventana con el visor del navegador.
   */
  verBorrador() {
    if (!this.polizaId) {
      this.showErrorMessage('Primero guarde los datos básicos de la póliza');
      return;
    }
    if (this.amparosFormArray.invalid) {
      this.amparosFormArray.markAllAsTouched();
      this.showErrorMessage(
        'Hay amparos incompletos (nombre, valor o fechas). Revíselos para ver el borrador'
      );
      return;
    }

    const ventana = abrirVentanaPdf('Borrador del acta de aprobación');
    if (!ventana) {
      this.showErrorMessage(
        'El navegador bloqueó la ventana emergente. Permítala e intente de nuevo.'
      );
      return;
    }

    const filas = (this.amparosFormArray.value as any[]).map((fila) => ({
      id: fila.id,
      valor: Number(fila.valor),
      fecha_inicio: this.toIsoDate(fila.fecha_inicio),
      fecha_fin: this.toIsoDate(fila.fecha_fin),
    }));

    this.generandoBorrador = true;
    this.polizasService
      .getBorradorActaAprobacion(Number(this.contratoId), this.polizaId, filas)
      .subscribe({
        next: (response: any) => {
          this.generandoBorrador = false;
          // La minuta responde 201 con el resultado en Status (400, 404, 409...).
          if (!response?.Success || !response?.Data) {
            ventana.close();
            this.showErrorMessage(
              `No se generó el borrador del acta: ${conPuntoFinal(response?.Message || 'error desconocido')}`
            );
            return;
          }
          mostrarPdfEnVentana(ventana, response.Data);
        },
        error: (error: unknown) => {
          this.generandoBorrador = false;
          ventana.close();
          this.showErrorMessage(
            `No se generó el borrador del acta: ${conPuntoFinal(leerErrorHttp(error).mensaje)}`
          );
        },
      });
  }

  /**
   * Solo unidades sin el flujo del acta (IDEXUD): genera el acta definitiva con la póliza
   * y amparos ya registrados, la sube al gestor documental y la registra en el contrato.
   */
  private async guardarActaAprobacion() {
    const contratoId = Number(this.contratoId);
    try {
      const acta: any = await firstValueFrom(
        this.polizasService.getActaAprobacionPoliza(contratoId, this.polizaId!)
      );
      if (!acta?.Success || !acta?.Data) {
        this.showErrorMessage(
          `Amparos registrados, pero no se generó el acta: ${acta?.Message || 'error desconocido'}`
        );
        return;
      }

      const subida: any = await firstValueFrom(
        this.polizasService.subirActa(contratoId, acta.Data)
      );
      if (subida?.Status !== '200' || !subida?.res?.Id) {
        this.showErrorMessage(
          'Amparos registrados, pero no se pudo guardar el acta en el gestor documental'
        );
        return;
      }

      await firstValueFrom(
        this.polizasService.registrarDocumentoActa(
          this.polizaId!,
          subida.res.Id,
          subida.res.Enlace
        )
      );
      this.showInfoMessage('Póliza registrada y acta de aprobación guardada');
    } catch (error) {
      this.showErrorMessage(
        `Amparos registrados, pero no se guardó el acta de aprobación: ${conPuntoFinal(leerErrorHttp(error).mensaje)}`
      );
    }
  }

  private toIsoDate(value: Date | string | null): string | null {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    return date.toISOString();
  }

  ngOnInit() {
    this.loadAmparosParametros();
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
  }
}