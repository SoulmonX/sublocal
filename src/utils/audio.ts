export interface ExtractedAudio {
  audio: Float32Array
  duration: number
}

const TARGET_SAMPLE_RATE = 16000

/**
 * Decodes any browser-supported video/audio file and resamples it
 * to 16 kHz mono PCM (the exact format Whisper expects).
 */
export async function extractAudio16kMono(file: File): Promise<ExtractedAudio> {
  const arrayBuffer = await file.arrayBuffer()
  const audioCtx = new AudioContext()

  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer)
    const duration = decoded.duration
    const targetLength = Math.ceil(duration * TARGET_SAMPLE_RATE)

    const offlineCtx = new OfflineAudioContext(1, targetLength, TARGET_SAMPLE_RATE)
    const source = offlineCtx.createBufferSource()
    source.buffer = decoded
    source.connect(offlineCtx.destination)
    source.start(0)

    const rendered = await offlineCtx.startRendering()
    const monoData = rendered.getChannelData(0)

    // Copy into a clean Float32Array so it can be transferred to our Web Worker later
    return {
      audio: new Float32Array(monoData),
      duration,
    }
  } finally {
    await audioCtx.close()
  }
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}