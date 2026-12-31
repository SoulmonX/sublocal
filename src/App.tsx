import { useEffect, useRef, useState } from 'react'
import {
  ShieldCheck,
  Sparkles,
  Download,
  Subtitles,
  Loader2,
  AlertCircle,
  Copy,
  Check,
  Film,
  Languages,
} from 'lucide-react'
import { UploadZone } from './components/UploadZone'
import { VideoPreview } from './components/VideoPreview'
import { CaptionEditor } from './components/CaptionEditor'
import { CaptionStyleBar } from './components/CaptionStyleBar'
import { extractAudio16kMono } from './utils/audio'
import { applyCaptionPreset, type CaptionPreset } from './utils/captions'
import {
  buildSRT,
  buildVTT,
  buildTXT,
  downloadTextFile,
  getBaseFileName,
} from './utils/export'
import { exportCaptionedVideo } from './utils/videoExport'
import {
  DEFAULT_CAPTION_STYLE,
  WHISPER_LANGUAGES,
  type CaptionSegment,
  type CaptionStyle,
  type ModelChoice,
  type WhisperTask,
} from './types'

export function App() {
  const [file, setFile] = useState<File | null>(null)
  const [mediaUrl, setMediaUrl] = useState<string | null>(null)
  const [model, setModel] = useState<ModelChoice>('tiny.en')
  const [language, setLanguage] = useState('english')
  const [task, setTask] = useState<WhisperTask>('transcribe')

  const [audioData, setAudioData] = useState<Float32Array | null>(null)
  const [duration, setDuration] = useState<number | null>(null)
  const [isExtracting, setIsExtracting] = useState(false)
  const [audioError, setAudioError] = useState<string | null>(null)

  const [isTranscribing, setIsTranscribing] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null)
  const [transcribeError, setTranscribeError] = useState<string | null>(null)

  const [rawCaptions, setRawCaptions] = useState<CaptionSegment[]>([])
  const [captions, setCaptions] = useState<CaptionSegment[]>([])
  const [preset, setPreset] = useState<CaptionPreset>('standard')
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>(
    DEFAULT_CAPTION_STYLE
  )
  const [currentTime, setCurrentTime] = useState(0)
  const [copied, setCopied] = useState(false)
  const [isExportingVideo, setIsExportingVideo] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)
  const [isLoadingSample, setIsLoadingSample] = useState(false)

  const workerRef = useRef<Worker | null>(null)
  const mediaRef = useRef<HTMLMediaElement | null>(null)

  // Start the background Whisper Web Worker once
  useEffect(() => {
    const worker = new Worker(
      new URL('./workers/whisper.worker.ts', import.meta.url),
      { type: 'module' }
    )

    worker.onmessage = (event: MessageEvent) => {
      const data = event.data
      if (data.type === 'status') {
        setStatusMessage(data.message)
      } else if (data.type === 'progress') {
        setDownloadProgress(data.progress)
      } else if (data.type === 'result') {
        const segments: CaptionSegment[] = data.segments
        setRawCaptions(segments)
        setPreset('standard')
        setCaptions(segments)
        setIsTranscribing(false)
        setStatusMessage(null)
        setDownloadProgress(null)
      } else if (data.type === 'error') {
        setTranscribeError(data.error)
        setIsTranscribing(false)
        setStatusMessage(null)
        setDownloadProgress(null)
      }
    }

    workerRef.current = worker
    return () => {
      worker.terminate()
      workerRef.current = null
    }
  }, [])

  // Extract 16 kHz mono audio whenever a new file is dropped
  useEffect(() => {
    if (!file) {
      setMediaUrl(null)
      setAudioData(null)
      setDuration(null)
      setAudioError(null)
      setIsExtracting(false)
      setRawCaptions([])
      setCaptions([])
      setTranscribeError(null)
      setCurrentTime(0)
      return
    }

    const url = URL.createObjectURL(file)
    setMediaUrl(url)

    let cancelled = false
    setIsExtracting(true)
    setAudioError(null)
    setAudioData(null)
    setDuration(null)
    setRawCaptions([])
    setCaptions([])
    setTranscribeError(null)
    setCurrentTime(0)

    extractAudio16kMono(file)
      .then((result) => {
        if (cancelled) return
        setAudioData(result.audio)
        setDuration(result.duration)
      })
      .catch((err) => {
        if (cancelled) return
        console.error(err)
        setAudioError(
          'Could not decode audio from this file. Try an MP4, WebM, MP3, or WAV file.'
        )
      })
      .finally(() => {
        if (!cancelled) setIsExtracting(false)
      })

    return () => {
      cancelled = true
      URL.revokeObjectURL(url)
    }
  }, [file])

  const handleLoadSample = async () => {
    if (isLoadingSample) return
    setIsLoadingSample(true)
    setAudioError(null)
    try {
      const res = await fetch('/sample.wav')
      if (!res.ok) throw new Error('Sample clip could not be loaded.')
      const blob = await res.blob()
      const sampleFile = new File([blob], 'sample-jfk-11s.wav', {
        type: 'audio/wav',
      })
      setFile(sampleFile)
    } catch (err) {
      setTranscribeError(
        err instanceof Error ? err.message : 'Could not load sample clip.'
      )
    } finally {
      setIsLoadingSample(false)
    }
  }

  const handleGenerate = () => {
    if (!audioData || !workerRef.current || isTranscribing) return
    setIsTranscribing(true)
    setTranscribeError(null)
    setRawCaptions([])
    setCaptions([])
    setDownloadProgress(null)
    setStatusMessage('Starting local Whisper engine...')

    workerRef.current.postMessage({
      type: 'transcribe',
      audio: audioData,
      model,
      duration: duration ?? 0,
      language,
      task: language === 'english' ? 'transcribe' : task,
    })
  }

  const handlePresetChange = (nextPreset: CaptionPreset) => {
    setPreset(nextPreset)
    setCaptions(applyCaptionPreset(rawCaptions, nextPreset))
  }

  const handleSeek = (seconds: number) => {
    const media = mediaRef.current
    if (!media) return

    const maxTime = Number.isFinite(media.duration)
      ? Math.max(0, media.duration - 0.05)
      : seconds
    const target = Math.min(Math.max(0, seconds + 0.01), maxTime)

    setCurrentTime(target)

    const resumePlayback = () => {
      void media.play().catch(() => {
        // Ignore harmless play-interrupt warnings during rapid clicks
      })
    }

    media.addEventListener('seeked', resumePlayback, { once: true })
    media.currentTime = target
  }

  const handleUpdateText = (id: string, text: string) => {
    setCaptions((prev) =>
      prev.map((seg) => (seg.id === id ? { ...seg, text } : seg))
    )
  }

  const handleAdjustTime = (
    id: string,
    field: 'start' | 'end',
    delta: number
  ) => {
    const maxEnd = duration ?? 36000
    setCaptions((prev) =>
      prev.map((seg) => {
        if (seg.id !== id) return seg
        if (field === 'start') {
          const nextStart = Math.max(
            0,
            Math.min(seg.end - 0.2, Number((seg.start + delta).toFixed(2)))
          )
          return { ...seg, start: nextStart }
        }
        const nextEnd = Math.min(
          maxEnd,
          Math.max(seg.start + 0.2, Number((seg.end + delta).toFixed(2)))
        )
        return { ...seg, end: nextEnd }
      })
    )
  }

  const handleMergeNext = (id: string) => {
    setCaptions((prev) => {
      const idx = prev.findIndex((seg) => seg.id === id)
      if (idx === -1 || idx >= prev.length - 1) return prev
      const current = prev[idx]
      const next = prev[idx + 1]
      const merged: CaptionSegment = {
        ...current,
        end: next.end,
        text: `${current.text.trim()} ${next.text.trim()}`.trim(),
      }
      return [...prev.slice(0, idx), merged, ...prev.slice(idx + 2)]
    })
  }

  const handleAddLine = () => {
    const maxEnd = duration ?? 36000
    setCaptions((prev) => {
      const lastEnd = prev.length > 0 ? prev[prev.length - 1].end : currentTime
      const start = Math.min(lastEnd, Math.max(0, maxEnd - 0.5))
      const end = Math.min(maxEnd, Number((start + 2).toFixed(2)))
      const newSeg: CaptionSegment = {
        id: `seg-custom-${Date.now()}`,
        start: Number(start.toFixed(2)),
        end: Math.max(end, Number((start + 0.2).toFixed(2))),
        text: 'New caption line',
      }
      return [...prev, newSeg]
    })
  }

  const handleDelete = (id: string) => {
    setCaptions((prev) => prev.filter((seg) => seg.id !== id))
  }

  const handleExport = (format: 'SRT' | 'VTT' | 'TXT') => {
    if (captions.length === 0) return
    const baseName = file ? getBaseFileName(file.name) : 'subtitles'

    if (format === 'SRT') {
      downloadTextFile(
        buildSRT(captions),
        `${baseName}.srt`,
        'application/x-subrip;charset=utf-8'
      )
    } else if (format === 'VTT') {
      downloadTextFile(
        buildVTT(captions),
        `${baseName}.vtt`,
        'text/vtt;charset=utf-8'
      )
    } else {
      downloadTextFile(
        buildTXT(captions),
        `${baseName}.txt`,
        'text/plain;charset=utf-8'
      )
    }
  }

  const handleCopyTranscript = async () => {
    if (captions.length === 0) return
    await navigator.clipboard.writeText(buildTXT(captions))
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const isVideoFile = Boolean(file && !file.type.startsWith('audio/'))

  const handleExportVideo = async () => {
    if (!file || !isVideoFile || captions.length === 0 || isExportingVideo) return
    setIsExportingVideo(true)
    setExportProgress(0)
    setTranscribeError(null)

    try {
      const { blob, extension } = await exportCaptionedVideo(
        file,
        captions,
        captionStyle,
        setExportProgress
      )
      const baseName = getBaseFileName(file.name)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${baseName}-captioned.${extension}`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (err) {
      setTranscribeError(
        err instanceof Error ? err.message : 'Video export failed.'
      )
    } finally {
      setIsExportingVideo(false)
    }
  }

  const activeSegment =
    captions.find(
      (seg) => currentTime >= seg.start && currentTime < seg.end
    ) ?? null

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 text-white">
              <Subtitles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">
                SubLocal
              </h1>
              <p className="text-xs text-slate-400">
                Browser-only AI auto-subtitles
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% Local · Zero Uploads
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Model & Action Bar */}
        <section className="mb-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-medium uppercase tracking-wider text-slate-400">
                Whisper Model:
              </span>
              <button
                type="button"
                disabled={isTranscribing}
                onClick={() => setModel('tiny.en')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                  model === 'tiny.en'
                    ? 'bg-indigo-500 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Tiny · English (Fast ~40 MB)
              </button>
              <button
                type="button"
                disabled={isTranscribing}
                onClick={() => setModel('base')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                  model === 'base'
                    ? 'bg-indigo-500 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Base · Multilingual (~75 MB)
              </button>
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={!audioData || isExtracting || isTranscribing}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              {isTranscribing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Transcribing...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {isExtracting ? 'Preparing Audio...' : 'Generate Subtitles'}
                </>
              )}
            </button>
          </div>

          {/* Multilingual Language & Translate Bar (shown for Base model) */}
          {model === 'base' && (
            <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-800/80 pt-3 text-xs">
              <div className="flex items-center gap-2">
                <Languages className="h-3.5 w-3.5 text-indigo-400" />
                <label htmlFor="whisper-lang" className="text-slate-400">
                  Spoken Language:
                </label>
                <select
                  id="whisper-lang"
                  disabled={isTranscribing}
                  value={language}
                  onChange={(e) => {
                    const nextLang = e.target.value
                    setLanguage(nextLang)
                    if (nextLang === 'english') setTask('transcribe')
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-50"
                >
                  {WHISPER_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              {language !== 'english' && (
                <div className="flex items-center gap-1 rounded-lg bg-slate-950 p-1">
                  <button
                    type="button"
                    disabled={isTranscribing}
                    onClick={() => setTask('transcribe')}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      task === 'transcribe'
                        ? 'bg-indigo-500 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Same Language
                  </button>
                  <button
                    type="button"
                    disabled={isTranscribing}
                    onClick={() => setTask('translate')}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      task === 'translate'
                        ? 'bg-indigo-500 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Translate → English
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Model Download & Status Bar */}
          {(statusMessage || downloadProgress !== null) && (
            <div className="mt-4 border-t border-slate-800 pt-3">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                  {statusMessage}
                </span>
                {downloadProgress !== null && (
                  <span className="font-mono text-indigo-300">
                    {downloadProgress}%
                  </span>
                )}
              </div>
              {downloadProgress !== null && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-indigo-500 transition-all duration-150"
                    style={{ width: `${downloadProgress}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {duration !== null && duration > 900 && !isTranscribing && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              This clip is over 15 minutes. Browser transcription works best on
              desktop with the Tiny model for faster results.
            </div>
          )}

          {transcribeError && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {transcribeError}
              </span>
              <button
                type="button"
                onClick={handleGenerate}
                className="rounded-lg bg-rose-500/20 px-2.5 py-1 font-medium text-rose-200 transition hover:bg-rose-500/30"
              >
                Retry
              </button>
            </div>
          )}
        </section>

        {/* Two-Column Studio */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Upload / Media Preview + Style Controls */}
          <div className="lg:col-span-6">
            {!file || !mediaUrl ? (
              <UploadZone
                onFileSelect={setFile}
                onLoadSample={() => void handleLoadSample()}
                isLoadingSample={isLoadingSample}
              />
            ) : (
              <>
                <VideoPreview
                  file={file}
                  mediaUrl={mediaUrl}
                  mediaRef={mediaRef}
                  activeCaption={activeSegment?.text ?? null}
                  captionStyle={captionStyle}
                  duration={duration}
                  sampleCount={audioData ? audioData.length : null}
                  isExtracting={isExtracting}
                  audioError={audioError}
                  onTimeUpdate={setCurrentTime}
                  onClear={() => setFile(null)}
                />
                {isVideoFile && (
                  <CaptionStyleBar
                    style={captionStyle}
                    onChange={setCaptionStyle}
                  />
                )}
              </>
            )}
          </div>

          {/* Right: Synced Caption Editor */}
          <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/70 p-6 lg:col-span-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">
                Synced Captions
                {captions.length > 0 && (
                  <span className="ml-2 rounded-full bg-slate-800 px-2 py-0.5 text-xs font-normal text-slate-400">
                    {captions.length} lines
                  </span>
                )}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={captions.length === 0}
                  onClick={() => void handleCopyTranscript()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-800/60 disabled:text-slate-500"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
                {(['SRT', 'VTT', 'TXT'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    disabled={captions.length === 0}
                    onClick={() => handleExport(fmt)}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/30 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-800/60 disabled:text-slate-500"
                  >
                    <Download className="h-3 w-3" />
                    .{fmt}
                  </button>
                ))}
                {isVideoFile && (
                  <button
                    type="button"
                    disabled={captions.length === 0 || isExportingVideo}
                    onClick={() => void handleExportVideo()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    {isExportingVideo ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Exporting {exportProgress}%
                      </>
                    ) : (
                      <>
                        <Film className="h-3 w-3" />
                        Video
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {captions.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/60 p-8 text-center">
                <p className="text-sm font-medium text-slate-300">
                  {isTranscribing
                    ? 'Whisper is listening to your clip...'
                    : 'No captions yet'}
                </p>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  {isTranscribing
                    ? 'First run downloads the speech model once and caches it locally.'
                    : 'Drop a video or audio file on the left, then click Generate Subtitles to transcribe it locally.'}
                </p>
              </div>
            ) : (
              <CaptionEditor
                captions={captions}
                activeCaptionId={activeSegment?.id ?? null}
                preset={preset}
                onPresetChange={handlePresetChange}
                onSeek={handleSeek}
                onUpdateText={handleUpdateText}
                onAdjustTime={handleAdjustTime}
                onMergeNext={handleMergeNext}
                onAddLine={handleAddLine}
                onDelete={handleDelete}
              />
            )}
          </div>
        </div>

        {/* Trust & Privacy Strip */}
        <section className="mt-10 grid grid-cols-1 gap-4 border-t border-slate-800/80 pt-8 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
            <h3 className="text-sm font-semibold text-white">Zero Uploads</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Your videos and audio never leave your device. Transcription runs
              locally inside your browser tab via Whisper AI.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
            <h3 className="text-sm font-semibold text-white">
              Cached After First Run
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              The speech model downloads once and stays saved in your browser
              so future clips transcribe right away.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
            <h3 className="text-sm font-semibold text-white">
              Free, Clean Exports
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Edit captions inline, switch between YouTube and Reels pacing,
              and export .SRT, .VTT, or .TXT with no watermark.
            </p>
          </div>
        </section>
      </main>
    </div>
  )
}

export default App