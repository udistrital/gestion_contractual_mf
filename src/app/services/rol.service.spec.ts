import { RolService } from './rol.service';

describe('RolService', () => {
  const rolesDe = async (roles: string[]) => {
    const servicio = new RolService({ getRole: () => Promise.resolve(roles) } as any);
    await servicio.cargarRol();
    return servicio.getRol();
  };

  it.each(['JEFE_DEPENDENCIA', 'ASISTENTE_DEPENDENCIA', 'SUPERVISOR'])(
    'reconoce %s y conserva el nombre real del rol',
    async (rol) => expect(await rolesDe([rol])).toEqual([rol])
  );

  it('descarta los roles ajenos a ARGO', async () => {
    expect(await rolesDe(['OTRO', 'JEFE_DEPENDENCIA'])).toEqual(['JEFE_DEPENDENCIA']);
  });
});
