import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subscription, of, switchMap } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PolizasService } from '../../../../services/polizas.service';
import { VigenciaService } from '../../../../services/vigencia.service';
import {
  CodigoEstadoPoliza,
  ConsultaEstadosPoliza,
  ESTADOS_AMPAROS_EDITABLES,
  ESTADOS_POLIZA_EDITABLES,
} from '../../../../types/estados-poliza.models';
import { esUnidadConFlujoPoliza } from '../../sesion-poliza';

@Component({
  selector: 'app-asociar-contrato',
  templateUrl: './asociar-contrato.component.html',
  styleUrls: ['./asociar-contrato.component.css'],
  standalone: false,
})
export class AsociarContratoComponent implements OnInit, OnDestroy {
  form!: FormGroup;
  vigencias: any[] = [
    { value: '2024', viewValue: '2024' },
    { value: '2025', viewValue: '2025' },
    { value: '2026', viewValue: '2026' },
  ];
  consecutivo: any[] = [];
  isLoading = false;
  private subscriptions: Subscription[] = [];
  selectedContratoId: string | null = null;
  polizaId: number | null = null;
  /** Número guardado de la póliza (lo emite datos-básicos), para el acta. */
  numeroPoliza: string | null = null;
  hasError = false;
  /** Unidad ejecutora de cada contrato de la lista (decide el rol y el flujo del acta). */
  private unidadPorContrato = new Map<string, number | null>();
  /** Estado del acta de la póliza (#447), según `GET /polizas/estados`. */
  consultaActa: ConsultaEstadosPoliza | null = null;
  /** Sube cuando la póliza o sus amparos se guardan, para volver a consultar su estado. */
  versionActa = 0;

  constructor(
    private fb: FormBuilder,
    private polizasService: PolizasService,
    private vigenciaService: VigenciaService,
    private snackBar: MatSnackBar
  ) {}

  get unidadEjecutoraId(): number | null {
    return this.selectedContratoId
      ? (this.unidadPorContrato.get(this.selectedContratoId) ?? null)
      : null;
  }

  /** Rectoría: la póliza sigue el flujo del acta (#447). */
  get conFlujoActa(): boolean {
    return esUnidadConFlujoPoliza(this.unidadEjecutoraId);
  }

  private get estadoActa(): CodigoEstadoPoliza | null {
    return this.consultaActa?.estado?.codigo ?? null;
  }

  /**
   * Edición por estado (#447, punto 6). Sin póliza aún, o sin el flujo (IDEXUD), como hoy.
   * Con póliza de Rectoría, hasta conocer el estado no se edita.
   */
  get polizaEditable(): boolean {
    if (!this.conFlujoActa || !this.polizaId) return true;
    if (!this.consultaActa) return false;
    return !!this.estadoActa && ESTADOS_POLIZA_EDITABLES.includes(this.estadoActa);
  }

  get amparosEditables(): boolean {
    if (!this.conFlujoActa || !this.polizaId) return true;
    if (!this.consultaActa) return false;
    return !!this.estadoActa && ESTADOS_AMPAROS_EDITABLES.includes(this.estadoActa);
  }

  get estadoPoliza(): CodigoEstadoPoliza | null {
    return this.conFlujoActa ? this.estadoActa : null;
  }

  onConsultaActa(consulta: ConsultaEstadosPoliza | null) {
    this.consultaActa = consulta;
  }

  /** Tras guardar póliza o amparos el estado puede cambiar (p. ej. REGISTRADA → POR_REGISTRAR_ACTA). */
  onCambioPoliza() {
    this.versionActa++;
  }

  ngOnInit() {
    this.initForm();
    this.setupVigenciaSubscription();
  }

  private initForm() {
    this.form = this.fb.group({
      vigencia: ['', Validators.required],
      consecutivo: ['', Validators.required],
    });

    const consecutivoControl = this.form.get('consecutivo');
    if (consecutivoControl) {
      this.subscriptions.push(
        consecutivoControl.valueChanges.subscribe((value) => {
          this.hasError = false;
          this.polizaId = null;
          this.numeroPoliza = null;
          this.consultaActa = null;
          if (value) {
            this.selectedContratoId = value.toString();
          } else {
            this.selectedContratoId = null;
          }
        })
      );
    }
  }

  private setupVigenciaSubscription() {
    const vigenciaControl = this.form.get('vigencia');
    if (vigenciaControl) {
      this.subscriptions.push(
        vigenciaControl.valueChanges.subscribe((value) => {
          if (value) {
            this.loadContratos(value);
          } else {
            this.consecutivo = [];
            this.form.get('consecutivo')?.setValue('');
            this.hasError = false;
          }
        })
      );
    }
  }

  private loadContratos(year: string) {
    this.isLoading = true;
    this.consecutivo = [];
    this.form.get('consecutivo')?.setValue('');
    this.hasError = false;

    // Rectoría: solo contratos en MINUTA_APROBADA (6817); IDEXUD, como hoy (#447).
    this.vigenciaService
      .vigenciaId(year)
      .pipe(
        switchMap((vigenciaId) =>
          vigenciaId ? this.polizasService.getContratosParaPoliza(vigenciaId) : of([])
        )
      )
      .subscribe({
      next: (contratos) => {
        this.unidadPorContrato = new Map(
          contratos.map((c) => [String(c.id), c.unidadEjecutoraId === null ? null : Number(c.unidadEjecutoraId)])
        );
        this.consecutivo = contratos.map((c) => ({
          value: String(c.id),
          viewValue: String(c.id),
        }));
        if (this.consecutivo.length === 0) {
          this.showErrorMessage(
            'No hay contratos de esta vigencia para registrar póliza (en Rectoría deben estar en Minuta aprobada)'
          );
        }
        this.isLoading = false;
      },
      error: (error: any) => {
        this.isLoading = false;
        this.hasError = true;
        this.showErrorMessage(
          error.message || 'No se encontraron contratos para esta vigencia'
        );
      },
    });
  }

  private showErrorMessage(message: string) {
    this.snackBar.open(message, 'Cerrar', {
      duration: 5000,
      horizontalPosition: 'center',
      verticalPosition: 'top',
      panelClass: ['error-snackbar'],
    });
  }

  onPolizaGuardada(polizaId: number) {
    if (this.polizaId !== polizaId) {
      this.consultaActa = null;
    }
    this.polizaId = polizaId;
    this.onCambioPoliza();
  }

  ngOnDestroy() {
    this.subscriptions.forEach((sub) => sub.unsubscribe());
  }
}
