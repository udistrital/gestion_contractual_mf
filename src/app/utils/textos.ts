/**
 * Texto con un solo punto final: los mensajes del MID y del CRUD a veces ya terminan en
 * punto y otras no, y al unirlos con otra frase no debe quedar "..".
 */
export function conPuntoFinal(texto: string | null | undefined): string {
  const limpio = String(texto ?? '').trim();
  if (!limpio) return '';
  return /[.!?…]$/.test(limpio) ? limpio : `${limpio}.`;
}
