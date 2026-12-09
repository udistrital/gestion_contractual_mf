import { Component, Injector, NgModule, createNgModule } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DateAdapter } from '@angular/material/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { FechaDdMmAaaaAdapter, provideFechaDdMmAaaa } from '../fechas/fecha-dd-mm-aaaa.adapter';
import { MaterialModule } from './material.module';

/** Como ContratosModule: carga aparte (loadChildren) e importa MaterialModule. */
@NgModule({ imports: [MaterialModule] })
class ModuloPerezoso {}

@Component({
  selector: 'app-prueba-fecha',
  standalone: false,
  template: `
    <input [matDatepicker]="selector" [formControl]="fecha" />
    <mat-datepicker #selector></mat-datepicker>
  `,
})
class PruebaFechaComponent {
  fecha = new FormControl<Date | null>(null);
}

describe('MaterialModule: fechas dd/mm/aaaa (udistrital/argo_documentacion#418)', () => {
  it('un módulo que carga aparte usa el adaptador dd/mm/aaaa, no el nativo', () => {
    // La raíz tiene el adaptador (AppModule); el módulo perezoso crea su propio inyector.
    TestBed.configureTestingModule({ providers: [provideFechaDdMmAaaa()] });
    const modulo = createNgModule(ModuloPerezoso, TestBed.inject(Injector));
    const adaptador = modulo.injector.get(DateAdapter);
    expect(adaptador).toBeInstanceOf(FechaDdMmAaaaAdapter);
    const fecha = adaptador.parse('01/12/2026', null) as Date;
    expect([fecha.getDate(), fecha.getMonth() + 1, fecha.getFullYear()]).toEqual([1, 12, 2026]);
  });

  it('el campo con selector de fecha lee "01/12/2026" escrito a mano como el 1 de diciembre', () => {
    TestBed.configureTestingModule({
      declarations: [PruebaFechaComponent],
      imports: [MaterialModule, ReactiveFormsModule, NoopAnimationsModule],
    });
    const fixture = TestBed.createComponent(PruebaFechaComponent);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    input.value = '01/12/2026';
    input.dispatchEvent(new Event('input'));
    const fecha = fixture.componentInstance.fecha.value!;
    expect([fecha.getDate(), fecha.getMonth() + 1, fecha.getFullYear()]).toEqual([1, 12, 2026]);
  });
});
