import type { CaptionSegment, CaptionStyle } from '../types'

export interface ExportedVideo {
  blob: Blob
  extension: 'mp4' | 'webm'
  mimeType: string
}

const COLOR_HEX = {
  white: '#ffffff',
  yellow: '#fde047',
  cyan: '#67e8f9',
}

const SIZE_RATIO = {
  xs: 0.024,
  sm: 0.032,
  md: 0.044,
  lg: 0.06,
}

type SafariWindow = Window & {
  webkitAudioContext?: typeof AudioContext
}

function isIOSDevice(): boolean {
  const ua = navigator.userAgent || ''
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  )
}

function createAudioContext(): AudioContext {
  const Ctx = window.AudioContext || (window as SafariWindow).webkitAudioContext
  if (!Ctx) {
    throw new Error('This browser does not support Web Audio.')
  }
  return new Ctx()
}

function pickSupportedMimeType(): {
  mimeType?: string
  extension: 'mp4' | 'webm'
} {
  const candidates: Array<{ mimeType: string; extension: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1.42001F,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ]

  for (const c of candidates) {
    try {
      if (
        typeof MediaRecorder !== 'undefined' &&
        MediaRecorder.isTypeSupported(c.mimeType)
      ) {
        return c
      }
    } catch {
      // Ignore probe errors
    }
  }

  return { mimeType: undefined, extension: isIOSDevice() ? 'mp4' : 'webm' }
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
  const fontSize = Math.max(12, Math.round(height * SIZE_RATIO[style.size]))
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

/**
 * High-quality, frame-accurate offline MP4 export using WebCodecs via mediabunny.
 * - Never drops or freezes frames (not tied to real-time playback)
 * - Stream-copies original stereo audio untouched
 * - Preserves crisp HD quality and proper portrait rotation on iPhone .mov clips
 */
async function exportViaMediabunny(
  file: File,
  captions: CaptionSegment[],
  style: CaptionStyle,
  onProgress: (percent: number) => void
): Promise<ExportedVideo> {
  if (
    typeof VideoDecoder === 'undefined' ||
    typeof VideoEncoder === 'undefined'
  ) {
    throw new Error('WebCodecs is unavailable in this browser.')
  }

  const {
    ALL_FORMATS,
    BlobSource,
    BufferTarget,
    Conversion,
    Input,
    Mp4OutputFormat,
    Output,
    QUALITY_HIGH,
  } = await import('mediabunny')

  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  })

  try {
    const videoTrack = await input.getPrimaryVideoTrack()
    if (!videoTrack) {
      throw new Error('No video track found in this file.')
    }

    const srcW = videoTrack.displayWidth || 1280
    const srcH = videoTrack.displayHeight || 720
    const maxEdge = isIOSDevice() ? 1280 : 1920
    const scale = Math.min(1, maxEdge / Math.max(srcW, srcH))
    // H.264 requires even pixel dimensions
    const outW = Math.max(2, Math.round(srcW * scale) & ~1)
    const outH = Math.max(2, Math.round(srcH * scale) & ~1)

    const canvas = document.createElement('canvas')
    canvas.width = outW
    canvas.height = outH
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not initialize canvas renderer.')

    const target = new BufferTarget()
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
      target,
    })

    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      showWarnings: false,
      video: {
        codec: 'avc',
        quality: QUALITY_HIGH,
        processedWidth: outW,
        processedHeight: outH,
        allowTransformationMetadata: false,
        process: (sample) => {
          ctx.clearRect(0, 0, outW, outH)
          sample.draw(ctx, 0, 0, outW, outH)
          const t = sample.timestamp
          const active = captions.find((seg) => t >= seg.start && t < seg.end)
          if (active) {
            drawCaptionOverlay(ctx, active.text, style, outW, outH)
          }
          return canvas
        },
      },
    })

    if (!conversion.isValid) {
      throw new Error('WebCodecs conversion is not supported for this file.')
    }

    conversion.onProgress = (progress) => {
      onProgress(Math.min(99, Math.round(progress * 100)))
    }

    await conversion.execute()

    if (!target.buffer || target.buffer.byteLength === 0) {
      throw new Error('Export produced an empty video file.')
    }

    onProgress(100)
    return {
      blob: new Blob([target.buffer], { type: 'video/mp4' }),
      extension: 'mp4',
      mimeType: 'video/mp4',
    }
  } finally {
    input.dispose()
  }
}

/**
 * Fallback real-time MediaRecorder export for browsers without WebCodecs.
 */
async function exportViaMediaRecorder(
  file: File,
  captions: CaptionSegment[],
  style: CaptionStyle,
  onProgress: (percent: number) => void,
  audio16kMono?: Float32Array | null,
  preUnlockedAudioCtx?: AudioContext | null
): Promise<ExportedVideo> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Your browser does not support local video export.')
  }

  const ios = isIOSDevice()
  const audioCtx = preUnlockedAudioCtx ?? null

  const videoUrl = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.src = videoUrl
  video.playsInline = true
  video.setAttribute('playsinline', '')
  video.setAttribute('webkit-playsinline', '')
  video.preload = 'auto'
  if (ios) {
    video.muted = true
  }
  // Keep inside the viewport (tiny & transparent behind page) so mobile Safari
  // never throttles or freezes video frame decoding during export.
  video.style.position = 'fixed'
  video.style.left = '0'
  video.style.top = '0'
  video.style.width = '2px'
  video.style.height = '2px'
  video.style.opacity = '0.001'
  video.style.zIndex = '-1'
  video.style.pointerEvents = 'none'
  document.body.appendChild(video)
  video.load()

  let rafId = 0
  let bufferAudioSource: AudioBufferSourceNode | null = null
  let canvasStream: MediaStream | null = null

  try {
    await new Promise<void>((resolve, reject) => {
      if (video.readyState >= 1) {
        resolve()
        return
      }
      video.onloadedmetadata = () => resolve()
      video.onerror = () => reject(new Error('Failed to load video for export.'))
    })

    const maxEdge = ios ? 1280 : 1920
    const scale = Math.min(
      1,
      maxEdge / Math.max(video.videoWidth || 1280, video.videoHeight || 720)
    )
    const width = Math.max(2, Math.round((video.videoWidth || 1280) * scale) & ~1)
    const height = Math.max(2, Math.round((video.videoHeight || 720) * scale) & ~1)

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not initialize canvas renderer.')

    const tracks: MediaStreamTrack[] = []
    canvasStream = canvas.captureStream(30)
    tracks.push(...canvasStream.getVideoTracks())

    if (audioCtx) {
      await audioCtx.resume().catch(() => {})
      const destination = audioCtx.createMediaStreamDestination()

      if (ios && audio16kMono && audio16kMono.length > 0) {
        const audioBuffer = audioCtx.createBuffer(1, audio16kMono.length, 16000)
        audioBuffer.copyToChannel(new Float32Array(audio16kMono), 0)
        bufferAudioSource = audioCtx.createBufferSource()
        bufferAudioSource.buffer = audioBuffer
        bufferAudioSource.connect(destination)
        tracks.push(...destination.stream.getAudioTracks())
      } else if (!ios) {
        const source = audioCtx.createMediaElementSource(video)
        source.connect(destination)
        tracks.push(...destination.stream.getAudioTracks())
      }
    }

    const combinedStream = new MediaStream(tracks)
    const picked = pickSupportedMimeType()

    const recorderOptions: MediaRecorderOptions = {
      videoBitsPerSecond: ios ? 6_000_000 : 8_000_000,
    }
    if (picked.mimeType) {
      recorderOptions.mimeType = picked.mimeType
    }

    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(combinedStream, recorderOptions)
    } catch {
      recorder = new MediaRecorder(combinedStream)
    }

    const chunks: BlobPart[] = []
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data)
    }

    const recordingDone = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const actualType =
          recorder.mimeType ||
          picked.mimeType ||
          (picked.extension === 'mp4' ? 'video/mp4' : 'video/webm')
        const blob = new Blob(chunks, { type: actualType })
        if (blob.size === 0) {
          reject(new Error('Recorded video was empty. Please try again.'))
          return
        }
        resolve(blob)
      }
      recorder.onerror = () =>
        reject(new Error('Video recording failed during export.'))
    })

    const renderFrame = () => {
      if (video.readyState >= 2) {
        ctx.drawImage(video, 0, 0, width, height)
        const t = video.currentTime
        const active = captions.find((seg) => t >= seg.start && t < seg.end)
        if (active) {
          drawCaptionOverlay(ctx, active.text, style, width, height)
        }

        if (video.duration > 0) {
          onProgress(Math.min(99, Math.round((t / video.duration) * 100)))
        }
      }

      if (!video.ended && !video.paused) {
        rafId = requestAnimationFrame(renderFrame)
      }
    }

    video.currentTime = 0
    await new Promise<void>((resolve) => {
      if (video.readyState >= 2) {
        resolve()
        return
      }
      const done = () => resolve()
      video.addEventListener('canplay', done, { once: true })
      setTimeout(done, 800)
    })

    ctx.drawImage(video, 0, 0, width, height)

    await video.play()
    const startOffset = Math.max(0, video.currentTime || 0)
    if (ios) {
      recorder.start()
    } else {
      recorder.start(250)
    }
    if (bufferAudioSource) {
      bufferAudioSource.start(0, startOffset)
    }
    rafId = requestAnimationFrame(renderFrame)

    await new Promise<void>((resolve) => {
      video.onended = () => resolve()
    })

    ctx.drawImage(video, 0, 0, width, height)
    onProgress(100)

    if (bufferAudioSource) {
      try {
        bufferAudioSource.stop()
      } catch {
        // Already stopped
      }
    }

    if (recorder.state !== 'inactive') {
      recorder.stop()
    }

    const blob = await recordingDone
    const actualMime = blob.type || recorder.mimeType || 'video/mp4'
    const extension: 'mp4' | 'webm' = actualMime.includes('webm') ? 'webm' : 'mp4'
    return { blob, extension, mimeType: actualMime }
  } finally {
    cancelAnimationFrame(rafId)
    if (bufferAudioSource) {
      try {
        bufferAudioSource.stop()
      } catch {
        // Ignore
      }
    }
    if (canvasStream) {
      canvasStream.getTracks().forEach((t) => t.stop())
    }
    video.pause()
    video.removeAttribute('src')
    video.load()
    video.remove()
    URL.revokeObjectURL(videoUrl)
  }
}

export async function exportCaptionedVideo(
  file: File,
  captions: CaptionSegment[],
  style: CaptionStyle,
  onProgress: (percent: number) => void,
  audio16kMono?: Float32Array | null
): Promise<ExportedVideo> {
  // Synchronously unlock AudioContext during the click gesture in case we need
  // the MediaRecorder fallback on browsers without WebCodecs.
  let audioCtx: AudioContext | null = null
  try {
    audioCtx = createAudioContext()
    void audioCtx.resume().catch(() => {})
  } catch {
    audioCtx = null
  }

  try {
    return await exportViaMediabunny(file, captions, style, onProgress)
  } catch (err) {
    console.warn('WebCodecs MP4 export unavailable, falling back to MediaRecorder:', err)
    onProgress(0)
    return await exportViaMediaRecorder(
      file,
      captions,
      style,
      onProgress,
      audio16kMono,
      audioCtx
    )
  } finally {
    if (audioCtx) {
      await audioCtx.close().catch(() => {})
    }
  }
}
