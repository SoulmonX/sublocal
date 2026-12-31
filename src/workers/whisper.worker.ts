import { pipeline, env } from '@huggingface/transformers'
import type { CaptionSegment, ModelChoice, WhisperTask } from '../types'

// Fetch ONNX models from Hugging Face Hub and cache them in browser storage
env.allowLocalModels = false

function isIOSDevice(): boolean {
  const ua = navigator.userAgent || ''
  const maxTouchPoints =
    typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && maxTouchPoints > 1)
  )
}

// Load the ONNX Runtime WASM binary from jsDelivr CDN so static host
// per-file asset limits are never hit.
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.wasmPaths =
    'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/'
  // Keep WASM single-threaded on iOS to stay well under Safari's per-tab RAM cap
  if (isIOSDevice()) {
    env.backends.onnx.wasm.numThreads = 1
  }
}

const MODEL_IDS: Record<ModelChoice, string> = {
  'tiny.en': 'onnx-community/whisper-tiny.en',
  base: 'onnx-community/whisper-base',
}

interface TranscribeRequest {
  type: 'transcribe'
  audio: Float32Array
  model: ModelChoice
  duration: number
  language?: string
  task?: WhisperTask
}

interface WhisperChunk {
  timestamp: [number, number | null]
  text: string
}

interface WhisperResult {
  text: string
  chunks?: WhisperChunk[]
}

type PipelineFn = ((
  audio: Float32Array,
  options: Record<string, unknown>
) => Promise<WhisperResult>) & {
  dispose?: () => Promise<void>
}

let loadedModel: ModelChoice | null = null
let transcriber: PipelineFn | null = null

async function pickDevice(): Promise<'webgpu' | 'wasm'> {
  // iOS Safari's WebGPU execution provider frequently hits Safari's strict
  // per-tab GPU memory cap during Whisper inference, causing a silent tab reload.
  // Force CPU WASM on iPhone/iPad for reliable transcription.
  if (isIOSDevice()) {
    return 'wasm'
  }

  try {
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> }
    }
    if (nav.gpu) {
      const adapter = await nav.gpu.requestAdapter()
      if (adapter) return 'webgpu'
    }
  } catch {
    // Fall back to CPU WASM
  }
  return 'wasm'
}

async function getTranscriber(model: ModelChoice): Promise<PipelineFn> {
  if (transcriber && loadedModel === model) {
    return transcriber
  }

  // Release any previously loaded model to avoid doubling RAM usage on mobile
  if (transcriber?.dispose) {
    try {
      await transcriber.dispose()
    } catch {
      // Ignore cleanup errors
    }
  }
  transcriber = null
  loadedModel = null

  const modelId = MODEL_IDS[model]
  const device = await pickDevice()

  self.postMessage({
    type: 'status',
    message: `Loading ${model} model (${device.toUpperCase()})...`,
  })

  const createPipe = async (targetDevice: 'webgpu' | 'wasm') => {
    const pipe = await pipeline('automatic-speech-recognition', modelId, {
      dtype: 'q8',
      device: targetDevice,
      progress_callback: (info: {
        status?: string
        file?: string
        progress?: number
      }) => {
        if (info.status === 'progress' && typeof info.progress === 'number') {
          self.postMessage({
            type: 'progress',
            file: info.file ?? 'model',
            progress: Math.round(info.progress),
          })
        }
      },
    })
    return pipe as unknown as PipelineFn
  }

  try {
    transcriber = await createPipe(device)
  } catch {
    // If WebGPU fails on this GPU driver, seamlessly fall back to WASM
    if (device === 'webgpu') {
      self.postMessage({
        type: 'status',
        message: `Switching to CPU (WASM) for ${model}...`,
      })
      transcriber = await createPipe('wasm')
    } else {
      throw new Error('Failed to load Whisper model.')
    }
  }

  loadedModel = model
  return transcriber
}

self.onmessage = async (event: MessageEvent<TranscribeRequest>) => {
  const { type, audio, model, duration, language, task } = event.data
  if (type !== 'transcribe') return

  try {
    const pipe = await getTranscriber(model)

    self.postMessage({
      type: 'status',
      message:
        model !== 'tiny.en' && task === 'translate'
          ? 'Translating audio to English locally...'
          : 'Transcribing audio locally...',
    })

    const options: Record<string, unknown> = {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
    }

    // Only pass language/task on multilingual models; .en models reject them
    if (model !== 'tiny.en') {
      options.language = language || 'english'
      options.task = task || 'transcribe'
    }

    const output = await pipe(audio, options)

    const rawChunks = output.chunks ?? []
    const segments: CaptionSegment[] = rawChunks
      .map((chunk, idx) => {
        const start = chunk.timestamp[0] ?? 0
        const end = chunk.timestamp[1] ?? Math.min(duration, start + 3)
        return {
          id: `seg-${idx}-${start.toFixed(2)}`,
          start,
          end: Math.max(end, start + 0.2),
          text: chunk.text.trim(),
        }
      })
      .filter((seg) => seg.text.length > 0)

    // Fallback if Whisper returned plain text without chunks
    if (segments.length === 0 && output.text?.trim()) {
      segments.push({
        id: 'seg-0',
        start: 0,
        end: duration || 5,
        text: output.text.trim(),
      })
    }

    self.postMessage({ type: 'result', segments })
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Transcription failed unexpectedly.'
    self.postMessage({ type: 'error', error: message })
  }
}
