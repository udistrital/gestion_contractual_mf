import { environment } from 'src/environments/environment';

// Los estados nuevos de IDEXUD aún no existen en Parámetros (id 0). Una prueba que importa este
// archivo antes de la máquina de estados los simula con estos ids.
Object.assign(environment.ESTADOS_INTERNOS, {
  EN_REVISION_SUPERVISOR: 99001,
  APROBADO_SUPERVISOR: 99002,
  EN_REVISION_ABOGADO: 99003,
  APROBADO_ABOGADO: 99004,
  FIRMADO_JEFE: 99005,
  EN_VALIDACION_FIRMA_SUPERVISOR: 99006,
  VALIDADA_SUPERVISOR: 99007,
});
