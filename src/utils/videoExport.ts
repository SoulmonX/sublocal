import type { CaptionSegment } from '../types'

export interface ExportedVideo {
  blob: Blob
  extension: 'mp4' | 'webm'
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
  text: string,
  width: number,
  height: number
) {
  const fontSize = Math.max(18, Math.round(height * 0.048))
  const lineHeight = Math.round(fontSize * 1.32)
  const padX = Math.round(fontSize * 0.7)
  const padY = Math.round(fontSize * 0.42)
  const maxTextWidth = width * 0.84

  ctx.font = `700 ${fontSize}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const lines = wrapLines(ctx, text, maxTextWidth)
  if (lines.length === 0) return

  const widestLine = Math.max(...lines.map((l) => ctx.measureText(l).width))
  const boxW = widestLine + padX * 2
  const boxH = lines.length * lineHeight + padY * 2
  const boxX = (width - boxW) / 2
  const boxY = height - boxH - Math.round(height * 0.07)

  // Semi-transparent dark pill behind text
  ctx.fillStyle = 'rgba(0, 0, 0, 0.78)'
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, Math.round(fontSize * 0.4))
  ctx.fill()

  // Crisp white caption text
  ctx.fillStyle = '#ffffff'
  lines.forEach((line, idx) => {
    const textY = boxY + padY + lineHeight * (idx + 0.5)
    ctx.fillText(line, width / 2, textY)
  })
}

export async function exportCaptionedVideo(
  file: File,
  captions: CaptionSegment[],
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

    // Cap resolution at 1080p so export stays smooth on laptops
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

    // Route original audio into the recorded stream silently (no speaker echo)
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
        drawCaptionOverlay(ctx, active.text, width, height)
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

    // Draw one last frame before stopping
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