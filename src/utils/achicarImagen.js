// Las fotos del celular pesan de más: se achican en el navegador antes de
// mandarlas. Si no se puede (formato raro), regresa el archivo original.
export async function achicarImagen(file, { lado = 2000, desde = 1.5 * 1024 * 1024 } = {}) {
  if (!file.type.startsWith('image/') || file.size <= desde) return file
  try {
    const bmp = await createImageBitmap(file)
    const escala = Math.min(1, lado / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * escala)
    canvas.height = Math.round(bmp.height * escala)
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85))
    return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file
  } catch {
    return file
  }
}
