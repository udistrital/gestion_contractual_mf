import { Component, Inject, OnInit, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ContratoGeneral } from 'src/app/types/types';
import {
  ValidacionResponsablesContrato,
  ValidacionResponsablesService,
} from 'src/app/services/validacion-responsables.service';

export interface ModalAprobacionMasivaData {
  contratos: ContratoGeneral[];
}

export interface ModalAprobacionMasivaResultado {
  confirmado: boolean;
  observacion?: string;
}

@Component({
  selector: 'app-modal-aprobacion-masiva',
  templateUrl: './modal-aprobacion-masiva.component.html',
  styleUrls: ['./modal-aprobacion-masiva.component.css'],
  standalone: false,
})
export class ModalAprobacionMasivaComponent implements OnInit {
  private readonly validacionService = inject(ValidacionResponsablesService);

  observacion: string = '';
  cargandoResponsables = false;
  validacionesPorContrato = new Map<number, ValidacionResponsablesContrato>();
  verificados = new Set<number>();

  constructor(
    public dialogRef: MatDialogRef<ModalAprobacionMasivaComponent>,
    @Inject(MAT_DIALOG_DATA) public data: ModalAprobacionMasivaData
  ) {}

  ngOnInit(): void {
    this.cargarResponsables();
  }

  private cargarResponsables(): void {
    if (this.contratos.length === 0) return;
    this.cargandoResponsables = true;
    this.validacionService.validarLote(this.contratos).subscribe({
      next: (resultados) => {
        const mapa = new Map<number, ValidacionResponsablesContrato>();
        resultados.forEach((r) => mapa.set(r.contratoId, r));
        this.validacionesPorContrato = mapa;
        this.cargandoResponsables = false;
      },
      error: () => {
        this.cargandoResponsables = false;
      },
    });
  }

  get contratos(): ContratoGeneral[] {
    return this.data?.contratos || [];
  }

  get totalContratos(): number {
    return this.contratos.length;
  }

  get totalVerificados(): number {
    return this.contratos.filter((c, i) =>
      this.verificados.has(this.claveContrato(c, i))
    ).length;
  }

  get todosVerificados(): boolean {
    return (
      !this.cargandoResponsables &&
      this.contratos.length > 0 &&
      this.contratos.every((c, i) => this.verificados.has(this.claveContrato(c, i)))
    );
  }

  get valorTotalLote(): number {
    return this.contratos.reduce((acc, c) => acc + (Number(c.valor_pesos) || 0), 0);
  }

  get valorTotalFormateado(): string {
    try {
      return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        maximumFractionDigits: 0,
      }).format(this.valorTotalLote);
    } catch {
      return `$ ${this.valorTotalLote.toLocaleString('es-CO')}`;
    }
  }

  claveContrato(c: ContratoGeneral, index: number): number {
    return Number(c.id) > 0 ? Number(c.id) : -(index + 1);
  }

  obtenerValidacion(c: ContratoGeneral): ValidacionResponsablesContrato | undefined {
    const id = Number(c.id);
    return Number.isFinite(id) && id > 0
      ? this.validacionesPorContrato.get(id)
      : undefined;
  }

  estaVerificado(c: ContratoGeneral, index: number): boolean {
    return this.verificados.has(this.claveContrato(c, index));
  }

  toggleVerificacion(c: ContratoGeneral, index: number): void {
    const clave = this.claveContrato(c, index);
    if (this.verificados.has(clave)) {
      this.verificados.delete(clave);
    } else {
      this.verificados.add(clave);
    }
  }

  formatearValor(val: any): string {
    const num = Number(val) || 0;
    try {
      return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        maximumFractionDigits: 0,
      }).format(num);
    } catch {
      return `$ ${num.toLocaleString('es-CO')}`;
    }
  }

  getNumeroContrato(c: ContratoGeneral): string {
    return c.numero_contrato || c.consecutivo_elaboracion || (c.id ? `ID #${c.id}` : 'S/N');
  }

  getNombreContratista(c: ContratoGeneral): string {
    const cont = c.contratista;
    if (!cont) return 'No registrado';
    if (cont.nombre_completo) return cont.nombre_completo;
    if (cont.razon_social) return cont.razon_social;
    if (cont.NombreCompleto) return cont.NombreCompleto;
    if (cont.PrimerNombre) {
      return `${cont.PrimerNombre || ''} ${cont.SegundoNombre || ''} ${cont.PrimerApellido || ''} ${cont.SegundoApellido || ''}`.replace(/\s+/g, ' ').trim();
    }
    return 'Contratista asignado';
  }

  cancelar(): void {
    this.dialogRef.close({ confirmado: false });
  }

  confirmar(): void {
    if (!this.todosVerificados) return;
    this.dialogRef.close({
      confirmado: true,
      observacion: this.observacion.trim(),
    });
  }
}
