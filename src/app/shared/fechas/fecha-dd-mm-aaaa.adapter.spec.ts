import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DateAdapter, MAT_DATE_FORMATS } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatInputModule } from '@angular/material/input';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import {
  FechaDdMmAaaaAdapter,
  FORMATO_DD_MM_AAAA,
  FORMATOS_FECHA_DD_MM_AAAA,
  provideFechaDdMmAaaa,
} from './fecha-dd-mm-aaaa.adapter';

describe('FechaDdMmAaaaAdapter', () => {
  let adapter: FechaDdMmAaaaAdapter;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideFechaDdMmAaaa()] });
    adapter = TestBed.inject(DateAdapter) as FechaDdMmAaaaAdapter;
  });

  const ymd = (d: Date | null) => (d ? [d.getFullYear(), d.getMonth() + 1, d.getDate()] : null);

  it('la aplicación usa este adaptador y sus formatos', () => {
    expect(adapter).toBeInstanceOf(FechaDdMmAaaaAdapter);
    expect(TestBed.inject(MAT_DATE_FORMATS)).toBe(FORMATOS_FECHA_DD_MM_AAAA);
  });

  it.each([
    ['01/12/2026', [2026, 12, 1]],
    ['1/12/2026', [2026, 12, 1]],
    ['12/01/2026', [2026, 1, 12]],
    ['31-01-2026', [2026, 1, 31]],
    ['29.02.2028', [2028, 2, 29]],
    [' 05/06/2026 ', [2026, 6, 5]],
  ])('lee "%s" como día/mes/año', (texto, esperado) => {
    expect(ymd(adapter.parse(texto, FORMATO_DD_MM_AAAA))).toEqual(esperado);
  });

  it.each(['31/02/2026', '00/01/2026', '01/13/2026', '1/1/26', 'abc'])('"%s" es una fecha inválida', (texto) => {
    expect(adapter.isValid(adapter.parse(texto, FORMATO_DD_MM_AAAA) as Date)).toBe(false);
  });

  it('un texto vacío no es fecha', () => {
    expect(adapter.parse('   ', FORMATO_DD_MM_AAAA)).toBeNull();
  });

  it('acepta aaaa-mm-dd de los servicios como fecha local, sin correrse un día', () => {
    expect(ymd(adapter.parse('2026-12-01', FORMATO_DD_MM_AAAA))).toEqual([2026, 12, 1]);
    expect(adapter.isValid(adapter.parse('2026-02-30', FORMATO_DD_MM_AAAA) as Date)).toBe(false);
  });

  it('muestra dd/mm/aaaa con dos dígitos', () => {
    expect(adapter.format(new Date(2026, 0, 12), FORMATO_DD_MM_AAAA as any)).toBe('12/01/2026');
    expect(adapter.format(new Date(2026, 11, 1), FORMATO_DD_MM_AAAA as any)).toBe('01/12/2026');
  });

  it('los demás formatos siguen con Intl (etiquetas del calendario)', () => {
    expect(adapter.format(new Date(2026, 11, 1), { year: 'numeric' })).toBe('2026');
  });
});

@Component({
  template: `<input [matDatepicker]="picker" [formControl]="fecha" /><mat-datepicker #picker></mat-datepicker>`,
  standalone: false,
})
class CampoFechaComponent {
  fecha = new FormControl<Date | null>(null);
}

describe('Campo de fecha con los proveedores de la aplicación', () => {
  it('"01/12/2026" escrito en el campo queda como 1 de diciembre y se muestra igual', () => {
    TestBed.configureTestingModule({
      declarations: [CampoFechaComponent],
      imports: [ReactiveFormsModule, MatDatepickerModule, MatInputModule, NoopAnimationsModule],
      providers: [provideFechaDdMmAaaa()],
    });
    const fixture = TestBed.createComponent(CampoFechaComponent);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');

    input.value = '01/12/2026';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    const valor = fixture.componentInstance.fecha.value as Date;
    expect([valor.getFullYear(), valor.getMonth() + 1, valor.getDate()]).toEqual([2026, 12, 1]);
    expect(input.value).toBe('01/12/2026');
  });
});
