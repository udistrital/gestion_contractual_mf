import { huellaArchivo, leerPdfBase64, validarArchivoPdf } from './archivo-pdf';

describe('archivo-pdf', () => {
  it('valida que haya archivo, que no esté vacío y que sea PDF', () => {
    expect(validarArchivoPdf(null)).toContain('Seleccione');
    expect(validarArchivoPdf(new File([], 'a.pdf', { type: 'application/pdf' }))).toBe(
      'El archivo está vacío.'
    );
    expect(validarArchivoPdf(new File(['x'], 'a.png', { type: 'image/png' }))).toBe(
      'El acta debe ser un archivo PDF.'
    );
    expect(validarArchivoPdf(new File(['x'], 'a.PDF', { type: '' }))).toBeNull();
    expect(validarArchivoPdf(new File(['x'], 'a', { type: 'application/pdf' }))).toBeNull();
  });

  it('lee el PDF en base64', async () => {
    await expect(
      leerPdfBase64(new File(['%PDF-1.4\n'], 'a.pdf', { type: 'application/pdf' }))
    ).resolves.toMatch(/^JVBERi/);
  });

  it('rechaza un archivo .pdf cuyo contenido no es PDF', async () => {
    await expect(
      leerPdfBase64(new File(['hola'], 'a.pdf', { type: 'application/pdf' }))
    ).rejects.toThrow('El archivo no es un PDF válido.');
  });

  it('la huella cambia si cambia el archivo', () => {
    const a = new File(['1'], 'a.pdf', { lastModified: 1 });
    const b = new File(['12'], 'a.pdf', { lastModified: 1 });
    expect(huellaArchivo(a)).not.toBe(huellaArchivo(b));
  });
});
