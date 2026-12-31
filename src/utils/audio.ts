export interface ExtractedAudio {
  audio: Float32Array
  duration: number
}

const TARGET_SAMPLE_RATE = 16000

type SafariWindow = Window & {
  webkitAudioContext?: typeof AudioContext
  webkitOfflineAudioContext?: typeof OfflineAudioContext
}

function createAudioContext(): AudioContext {
  const Ctx = window.AudioContext || (window as SafariWindow).webkitAudioContext
  if (!Ctx) {
    throw new Error('This browser does not support Web Audio decoding.')
  }
  return new Ctx()
}

function createOfflineAudioContext(
  channels: number,
  length: number,
  sampleRate: number
): OfflineAudioContext {
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as SafariWindow).webkitOfflineAudioContext
  if (!OfflineCtx) {
    throw new Error('This browser does not support offline audio resampling.')
  }
  return new OfflineCtx(channels, length, sampleRate)
}

async function resampleAudioBufferTo16kMono(
  decoded: AudioBuffer
): Promise<ExtractedAudio> {
  const duration = decoded.duration
  const targetLength = Math.max(1, Math.ceil(duration * TARGET_SAMPLE_RATE))

  const offlineCtx = createOfflineAudioContext(
    1,
    targetLength,
    TARGET_SAMPLE_RATE
  )
  const source = offlineCtx.createBufferSource()
  source.buffer = decoded
  source.connect(offlineCtx.destination)
  source.start(0)

  const rendered = await offlineCtx.startRendering()
  const monoData = rendered.getChannelData(0)

  return {
    audio: new Float32Array(monoData),
    duration,
  }
}

async function decodeBufferTo16kMono(
  arrayBuffer: ArrayBuffer
): Promise<ExtractedAudio> {
  const audioCtx = createAudioContext()
  try {
    // Copy the buffer because decodeAudioData detaches it in most browsers
    const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0))
    return await resampleAudioBufferTo16kMono(decoded)
  } finally {
    await audioCtx.close().catch(() => {})
  }
}

/**
 * Fallback for iOS Safari / QuickTime .mov and other containers where
 * AudioContext.decodeAudioData fails directly:
 * 1) Demux + stream-copy the primary audio track into a lightweight audio-only
 *    MP4, WAV, or ADTS container (no WebCodecs required — works on all iPhones),
 *    then decode with native AudioContext.decodeAudioData.
 * 2) If stream-copy remuxing cannot decode the codec, fall back to WebCodecs
 *    AudioBufferSink when available.
 */
async function extractViaMediabunny(file: File): Promise<ExtractedAudio> {
  const {
    ALL_FORMATS,
    AdtsOutputFormat,
    AudioBufferSink,
    BlobSource,
    BufferTarget,
    Conversion,
    Input,
    Mp4OutputFormat,
    Output,
    WavOutputFormat,
  } = await import('mediabunny')

  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  })

  try {
    const audioTrack = await input.getPrimaryAudioTrack()
    if (!audioTrack) {
      throw new Error('This file does not contain an audio track to transcribe.')
    }

    // Step 1: Pure container remux (video discarded, audio stream-copied)
    const formatsToTry = [
      new Mp4OutputFormat(),
      new WavOutputFormat(),
      new AdtsOutputFormat(),
    ]

    for (const format of formatsToTry) {
      try {
        const target = new BufferTarget()
        const output = new Output({ format, target })
        const conversion = await Conversion.init({
          input,
          output,
          tracks: 'primary',
          video: { discard: true },
          showWarnings: false,
        })

        if (!conversion.isValid) continue

        await conversion.execute()
        if (target.buffer && target.buffer.byteLength > 0) {
          return await decodeBufferTo16kMono(target.buffer)
        }
      } catch {
        // Try next container format
      }
    }

    // Step 2: Direct WebCodecs decode via AudioBufferSink (when supported)
    if (await audioTrack.canDecode()) {
      const sink = new AudioBufferSink(audioTrack)
      const chunks: AudioBuffer[] = []
      let totalFrames = 0
      let sampleRate = 0

      for await (const wrapped of sink.buffers()) {
        const buf = wrapped.buffer
        if (!sampleRate) sampleRate = buf.sampleRate
        chunks.push(buf)
        totalFrames += buf.length
      }

      if (chunks.length > 0 && totalFrames > 0 && sampleRate > 0) {
        const audioCtx = createAudioContext()
        try {
          const combined = audioCtx.createBuffer(1, totalFrames, sampleRate)
          const channelOut = combined.getChannelData(0)
          let offset = 0

          for (const chunk of chunks) {
            const numChannels = chunk.numberOfChannels
            const len = chunk.length
            if (numChannels === 1) {
              channelOut.set(chunk.getChannelData(0), offset)
            } else {
              // Mix down to mono
              for (let ch = 0; ch < numChannels; ch++) {
                const chData = chunk.getChannelData(ch)
                for (let i = 0; i < len; i++) {
                  channelOut[offset + i] += chData[i] / numChannels
                }
              }
            }
            offset += len
          }

          return await resampleAudioBufferTo16kMono(combined)
        } finally {
          await audioCtx.close().catch(() => {})
        }
      }
    }

    throw new Error(
      'Could not decode audio from this file. Try an MP4, MOV, WebM, MP3, or WAV file.'
    )
  } finally {
    input.dispose()
  }
}

/**
 * Decodes any browser-supported video/audio file (including iPhone .mov clips
 * on iOS Safari) and resamples it to 16 kHz mono PCM for Whisper.
 */
export async function extractAudio16kMono(file: File): Promise<ExtractedAudio> {
  try {
    const arrayBuffer = await file.arrayBuffer()
    return await decodeBufferTo16kMono(arrayBuffer)
  } catch {
    return await extractViaMediabunny(file)
  }
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}
