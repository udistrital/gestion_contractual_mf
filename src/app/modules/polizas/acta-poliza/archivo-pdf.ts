/** Validación y lectura del acta firmada en PDF (#447). */

/** `%PDF-` en base64: todo PDF empieza así. */
const CABECERA_PDF_BASE64 = 'JVBERi';

/** Primera validación, antes de leer el archivo: que exista, no esté vacío y sea PDF. */
export function validarArchivoPdf(archivo: File | null | undefined): string | null {
  if (!archivo) return 'Seleccione el acta firmada en PDF.';
  if (archivo.size === 0) return 'El archivo está vacío.';
  const esPdf =
    archivo.type === 'application/pdf' || archivo.name.toLowerCase().endsWith('.pdf');
  if (!esPdf) return 'El acta debe ser un archivo PDF.';
  return null;
}

/** Contenido en base64; rechaza el archivo si no empieza como un PDF. */
export function leerPdfBase64(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => {
      const resultado = String(lector.result ?? '');
      const base64 = resultado.includes(',') ? resultado.split(',')[1] : resultado;
      if (!base64) {
        reject(new Error('El archivo está vacío.'));
      } else if (!base64.startsWith(CABECERA_PDF_BASE64)) {
        reject(new Error('El archivo no es un PDF válido.'));
      } else {
        resolve(base64);
      }
    };
    lector.onerror = () => reject(new Error('No fue posible leer el archivo.'));
    lector.readAsDataURL(archivo);
  });
}

/** Descarga un PDF (base64) con el nombre indicado. */
export function descargarPdf(base64: string, nombre: string): void {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Identifica el archivo elegido: si cambia, hay que volver a subirlo al gestor. */
export const huellaArchivo = (archivo: File): string =>
  `${archivo.name}|${archivo.size}|${archivo.lastModified}`;
