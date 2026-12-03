import { Injectable, Provider } from '@angular/core';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, MatDateFormats, NativeDateAdapter } from '@angular/material/core';

/** Marcador del formato de entrada y visualización de los campos de fecha. */
export const FORMATO_DD_MM_AAAA = 'dd/MM/yyyy';

const PATRON_DD_MM_AAAA = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;
const PATRON_ISO_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const PATRON_ISO_CON_HORA = /^\d{4}-\d{2}-\d{2}T/;

/**
 * Adaptador de fechas que lee y muestra dd/mm/aaaa (udistrital/argo_documentacion#418).
 *
 * NativeDateAdapter ignora los formatos en texto de MAT_DATE_FORMATS: lee con
 * Date.parse(), que toma "01/12/2026" como mes/día (12 de enero), y muestra con
 * Intl ("12/1/2026"). Aquí se lee día/mes/año y se muestra con dos dígitos.
 */
@Injectable()
export class FechaDdMmAaaaAdapter extends NativeDateAdapter {
  override parse(value: any, parseFormat?: any): Date | null {
    if (typeof value !== 'string') return super.parse(value, parseFormat);
    const texto = value.trim();
    if (!texto) return null;
    const partes = PATRON_DD_MM_AAAA.exec(texto);
    if (partes) {
      return this.fechaLocal(Number(partes[1]), Number(partes[2]), Number(partes[3]));
    }
    // aaaa-mm-dd que llega de los servicios: fecha local (Date.parse la toma en UTC
    // y en Colombia queda el día anterior)
    const iso = PATRON_ISO_FECHA.exec(texto);
    if (iso) return this.fechaLocal(Number(iso[3]), Number(iso[2]), Number(iso[1]));
    if (PATRON_ISO_CON_HORA.test(texto)) return super.parse(texto, parseFormat);
    return this.invalid();
  }

  /** Fecha local; inválida si el día o el mes no existen (por ejemplo 31/02). */
  private fechaLocal(dia: number, mes: number, anio: number): Date {
    const fecha = new Date(anio, mes - 1, dia);
    const valida = fecha.getFullYear() === anio && fecha.getMonth() === mes - 1 && fecha.getDate() === dia;
    return valida ? fecha : this.invalid();
  }

  override format(date: Date, displayFormat: object): string {
    if (displayFormat === (FORMATO_DD_MM_AAAA as unknown as object)) {
      if (!this.isValid(date)) return '';
      const dd = String(date.getDate()).padStart(2, '0');
      const mm = String(date.getMonth() + 1).padStart(2, '0');
      return `${dd}/${mm}/${date.getFullYear()}`;
    }
    return super.format(date, displayFormat);
  }
}

export const FORMATOS_FECHA_DD_MM_AAAA: MatDateFormats = {
  parse: { dateInput: FORMATO_DD_MM_AAAA },
  display: {
    dateInput: FORMATO_DD_MM_AAAA,
    monthYearLabel: { year: 'numeric', month: 'short' },
    dateA11yLabel: { year: 'numeric', month: 'long', day: 'numeric' },
    monthYearA11yLabel: { year: 'numeric', month: 'long' },
  },
};

/** Proveedores de fechas dd/mm/aaaa para toda la aplicación. */
export function provideFechaDdMmAaaa(): Provider[] {
  return [
    { provide: MAT_DATE_LOCALE, useValue: 'es-CO' },
    { provide: DateAdapter, useClass: FechaDdMmAaaaAdapter },
    { provide: MAT_DATE_FORMATS, useValue: FORMATOS_FECHA_DD_MM_AAAA },
  ];
}
