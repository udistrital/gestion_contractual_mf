import { environment } from 'src/environments/environment';

// Los estados nuevos de IDEXUD aún no existen en Parámetros (id 0). Una prueba que importa este
// archivo antes de la máquina de estados los simula con estos ids.
Object.assign(environment.ESTADOS_INTERNOS, {
  EN_REVISION_PROYECTO: 99001,
  APROBADO_PROYECTO: 99002,
  EN_REVISION_ABOGADO: 99003,
  AJUSTE_DOCUMENTOS: 99004,
  EN_REVISION_FINANCIERA: 99005,
});
