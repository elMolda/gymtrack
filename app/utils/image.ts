/**
 * Normalize any gallery/camera image to a reasonably sized JPEG data URL.
 * Avoids HEIC / huge phone photos blowing up the vision API payload.
 */
export async function toJpegDataUrl(
  source: string | Blob,
  opts: { maxEdge?: number; quality?: number } = {}
): Promise<{ dataUrl: string; mimeType: string }> {
  const maxEdge = opts.maxEdge ?? 1600
  const quality = opts.quality ?? 0.82

  const objectUrl = typeof source === 'string' ? source : URL.createObjectURL(source)
  try {
    const img = await loadImage(objectUrl)
    const { width, height } = fitWithin(img.naturalWidth || img.width, img.naturalHeight || img.height, maxEdge)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not process image')
    ctx.drawImage(img, 0, 0, width, height)
    const dataUrl = canvas.toDataURL('image/jpeg', quality)
    return { dataUrl, mimeType: 'image/jpeg' }
  } finally {
    if (typeof source !== 'string') URL.revokeObjectURL(objectUrl)
  }
}

function fitWithin(w: number, h: number, maxEdge: number) {
  if (!w || !h) return { width: maxEdge, height: maxEdge }
  const scale = Math.min(1, maxEdge / Math.max(w, h))
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale))
  }
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not read that image. Try a JPG or PNG.'))
    img.src = src
  })
}

export function fetchErrorMessage(err: unknown, fallback = 'Request failed') {
  if (!err || typeof err !== 'object') return fallback
  const e = err as {
    data?: { statusMessage?: string; message?: string }
    statusMessage?: string
    message?: string
  }
  return e.data?.statusMessage || e.data?.message || e.statusMessage || e.message || fallback
}
