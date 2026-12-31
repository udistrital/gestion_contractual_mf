import { of } from 'rxjs';
import { EstadosPolizaService, leerErrorHttp } from './estados-poliza.service';

describe('EstadosPolizaService', () => {
  const requestManager = {
    setPath: jest.fn(),
    get: jest.fn().mockReturnValue(of({ Data: {} })),
    post: jest.fn().mockReturnValue(of({ Data: {} })),
  };
  const service = new EstadosPolizaService(requestManager as any);

  beforeEach(() => jest.clearAllMocks());

  it('consulta GET /polizas/estados en el MID', () => {
    service.consultar(9).subscribe();

    expect(requestManager.setPath).toHaveBeenCalledWith('GESTION_CONTRACTUAL_MID_SERVICE');
    expect(requestManager.get).toHaveBeenCalledWith('polizas/estados?poliza_id=9');
  });

  it('registra el evento con POST y sin la alerta genérica (lo maneja quien llama)', () => {
    const cambio = { evento: 'enviar-a-jefe' as const, usuario_id: 7, usuario_rol: 'R' };
    service.registrarEvento(9, cambio).subscribe();

    expect(requestManager.setPath).toHaveBeenCalledWith('GESTION_CONTRACTUAL_MID_SERVICE');
    expect(requestManager.post).toHaveBeenCalledWith('polizas/estados?poliza_id=9', cambio, 'todos');
  });

  describe('leerErrorHttp', () => {
    it('toma el Message del cuerpo del MID (ErrorResponse de post/put)', () => {
      expect(
        leerErrorHttp({ status: 409, message: 'Conflict', details: { Message: 'No editable', Data: 1 } })
      ).toEqual({ status: 409, cuerpo: { Message: 'No editable', Data: 1 }, mensaje: 'No editable' });
    });

    it('toma el cuerpo de un HttpErrorResponse (get) y los mensajes de validación de Nest', () => {
      expect(leerErrorHttp({ status: 400, error: { message: ['a', 'b'] } }).mensaje).toBe('a. b');
    });

    it('sin cuerpo usa el mensaje del error', () => {
      expect(leerErrorHttp(new Error('boom'))).toEqual({ status: 0, cuerpo: null, mensaje: 'boom' });
    });
  });
});
