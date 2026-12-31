import { TestBed } from '@angular/core/testing';
import { RolService } from './rol.service';

function guardarUsuario(roles: string[]) {
  localStorage.setItem(
    'user',
    btoa(JSON.stringify({ user: { role: roles }, userService: { role: ['Internal/selfsignup'] } }))
  );
}

describe('RolService', () => {
  afterEach(() => localStorage.removeItem('user'));

  it('rolesDeSesion devuelve los roles válidos de la sesión guardada', async () => {
    guardarUsuario(['ABOGADO_CONTRATACION_RECTOR', 'AUDITOR_EXPERTO', 'Internal/everyone']);
    const servicio = TestBed.inject(RolService);
    expect(await servicio.rolesDeSesion()).toEqual(['ABOGADO_CONTRATACION_RECTOR']);
  });

  it.each([
    ['ABOGADO_CONTRATACION_RECTOR', 'JEFE_CONTRATACION_RECTOR'],
    ['JEFE_CONTRATACION_RECTOR', 'ABOGADO_CONTRATACION_RECTOR'],
  ])('si la sesión cambia de %s a %s, rolesDeSesion lee la nueva y getRol conserva la anterior', async (antes, despues) => {
    guardarUsuario([antes]);
    const servicio = TestBed.inject(RolService);
    await servicio.cargarRol();
    guardarUsuario([despues]);
    expect(await servicio.rolesDeSesion()).toEqual([despues]);
    expect(servicio.getRol()).toEqual([antes]);
  });

  it.each([
    ['sin usuario', null],
    ['con un valor que no es base64', 'no-es-base64'],
    ['sin userService', btoa(JSON.stringify({ user: { role: ['ABOGADO_CONTRATACION_RECTOR'] } }))],
  ])('rolesDeSesion devuelve [] %s', async (_caso, valor) => {
    if (valor !== null) localStorage.setItem('user', valor);
    const servicio = TestBed.inject(RolService);
    expect(await servicio.rolesDeSesion()).toEqual([]);
  });
});
