import type { CaptionSegment, CaptionStyle } from '../types'

export interface ExportedVideo {
  blob: Blob
  extension: 'mp4' | 'webm'
}

const COLOR_HEX = {
  white: '#ffffff',
  yellow: '#fde047',
  cyan: '#67e8f9',
}

const SIZE_RATIO = {
  sm: 0.036,
  md: 0.048,
  lg: 0.064,
}

function pickSupportedMimeType(): { mimeType: string; extension: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; extension: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ]

  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c
    }
  }

  return { mimeType: 'video/webm', extension: 'webm' }
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/)
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const test = current ? `${current} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current)
      current = word
    } else {
      current = test
    }
  }

  if (current) lines.push(current)
  return lines
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function drawCaptionOverlay(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  style: CaptionStyle,
  width: number,
  height: number
) {
  const text = style.uppercase ? rawText.toUpperCase() : rawText
  const fontSize = Math.max(16, Math.round(height * SIZE_RATIO[style.size]))
  const lineHeight = Math.round(fontSize * 1.32)
  const padX = Math.round(fontSize * 0.7)
  const padY = Math.round(fontSize * 0.42)
  const maxTextWidth = width * 0.84

  ctx.font = `800 ${fontSize}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const lines = wrapLines(ctx, text, maxTextWidth)
  if (lines.length === 0) return

  const widestLine = Math.max(...lines.map((l) => ctx.measureText(l).width))
  const boxW = widestLine + padX * 2
  const boxH = lines.length * lineHeight + padY * 2
  const boxX = (width - boxW) / 2

  let boxY = height - boxH - Math.round(height * 0.07)
  if (style.position === 'top') {
    boxY = Math.round(height * 0.06)
  } else if (style.position === 'middle') {
    boxY = (height - boxH) / 2
  }

  if (style.backdrop === 'pill') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)'
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, Math.round(fontSize * 0.4))
    ctx.fill()
  }

  lines.forEach((line, idx) => {
    const textY = boxY + padY + lineHeight * (idx + 0.5)
    if (style.backdrop === 'outline') {
      ctx.lineJoin = 'round'
      ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.18))
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)'
      ctx.strokeText(line, width / 2, textY)
    }
    ctx.fillStyle = COLOR_HEX[style.color]
    ctx.fillText(line, width / 2, textY)
  })
}

export async function exportCaptionedVideo(
  file: File,
  captions: CaptionSegment[],
  style: CaptionStyle,
  onProgress: (percent: number) => void
): Promise<ExportedVideo> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Your browser does not support local video export.')
  }

  const videoUrl = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.src = videoUrl
  video.playsInline = true
  video.crossOrigin = 'anonymous'

  let audioCtx: AudioContext | null = null
  let rafId = 0

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve()
      video.onerror = () => reject(new Error('Failed to load video for export.'))
    })

    const maxEdge = 1920
    const scale = Math.min(
      1,
      maxEdge / Math.max(video.videoWidth || 1280, video.videoHeight || 720)
    )
    const width = Math.max(2, Math.round((video.videoWidth || 1280) * scale))
    const height = Math.max(2, Math.round((video.videoHeight || 720) * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not initialize canvas renderer.')

    audioCtx = new AudioContext()
    await audioCtx.resume()
    const source = audioCtx.createMediaElementSource(video)
    const destination = audioCtx.createMediaStreamDestination()
    source.connect(destination)

    const canvasStream = canvas.captureStream(30)
    const combinedTracks = [
      ...canvasStream.getVideoTracks(),
      ...destination.stream.getAudioTracks(),
    ]
    const combinedStream = new MediaStream(combinedTracks)

    const { mimeType, extension } = pickSupportedMimeType()
    const recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: 4_000_000,
    })

    const chunks: BlobPart[] = []
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data)
    }

    const recordingDone = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }))
      recorder.onerror = () =>
        reject(new Error('Video recording failed during export.'))
    })

    const renderFrame = () => {
      ctx.drawImage(video, 0, 0, width, height)
      const t = video.currentTime
      const active = captions.find((seg) => t >= seg.start && t < seg.end)
      if (active) {
        drawCaptionOverlay(ctx, active.text, style, width, height)
      }

      if (video.duration > 0) {
        onProgress(Math.min(99, Math.round((t / video.duration) * 100)))
      }

      if (!video.ended && !video.paused) {
        rafId = requestAnimationFrame(renderFrame)
      }
    }

    recorder.start(250)
    video.currentTime = 0
    await video.play()
    rafId = requestAnimationFrame(renderFrame)

    await new Promise<void>((resolve) => {
      video.onended = () => resolve()
    })

    ctx.drawImage(video, 0, 0, width, height)
    onProgress(100)
    recorder.stop()

    const blob = await recordingDone
    return { blob, extension }
  } finally {
    cancelAnimationFrame(rafId)
    video.pause()
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(videoUrl)
    if (audioCtx) {
      await audioCtx.close().catch(() => {})
    }
  }
}