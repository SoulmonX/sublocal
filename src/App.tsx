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
  Sun,
  Moon,
  Share2,
  Coffee,
  X,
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
import { SUPPORT_URL } from './config'
import {
  DEFAULT_CAPTION_STYLE,
  WHISPER_LANGUAGES,
  type CaptionSegment,
  type CaptionStyle,
  type ModelChoice,
  type WhisperTask,
} from './types'

type ThemeMode = 'dark' | 'light'

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('sublocal-theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Ignore storage errors
  }
  return 'dark'
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme)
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
  const [exportedVideo, setExportedVideo] = useState<{
    url: string
    fileName: string
    blob: Blob
    mimeType: string
  } | null>(null)
  const [showTipPrompt, setShowTipPrompt] = useState(false)
  const [tipDismissed, setTipDismissed] = useState(false)
  const [isLoadingSample, setIsLoadingSample] = useState(false)

  const workerRef = useRef<Worker | null>(null)
  const mediaRef = useRef<HTMLMediaElement | null>(null)

  // Sync dark/light mode class on <html> and persist preference
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    try {
      localStorage.setItem('sublocal-theme', theme)
    } catch {
      // Ignore storage errors
    }
  }, [theme])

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
    setExportedVideo((prev) => {
      if (prev) URL.revokeObjectURL(prev.url)
      return null
    })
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
          err instanceof Error && err.message
            ? err.message
            : 'Could not decode audio from this file. Try an MP4, MOV, WebM, MP3, or WAV file.'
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
    if (!tipDismissed) setShowTipPrompt(true)
  }

  const handleCopyTranscript = async () => {
    if (captions.length === 0) return
    await navigator.clipboard.writeText(buildTXT(captions))
    setCopied(true)
    if (!tipDismissed) setShowTipPrompt(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const isVideoFile = Boolean(file && !file.type.startsWith('audio/'))

  const handleExportVideo = async () => {
    if (!file || !isVideoFile || captions.length === 0 || isExportingVideo) return
    setIsExportingVideo(true)
    setExportProgress(0)
    setTranscribeError(null)
    setExportedVideo((prev) => {
      if (prev) URL.revokeObjectURL(prev.url)
      return null
    })

    try {
      const { blob, extension, mimeType } = await exportCaptionedVideo(
        file,
        captions,
        captionStyle,
        setExportProgress,
        audioData
      )
      const baseName = getBaseFileName(file.name)
      const fileName = `${baseName}-captioned.${extension}`
      const url = URL.createObjectURL(blob)
      setExportedVideo({ url, fileName, blob, mimeType })
      if (!tipDismissed) setShowTipPrompt(true)

      // Trigger automatic download on desktop browsers (keep URL alive for iOS Save/Share)
      const isIOS =
        /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
        (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
      if (!isIOS) {
        const link = document.createElement('a')
        link.href = url
        link.download = fileName
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
      }
    } catch (err) {
      setTranscribeError(
        err instanceof Error ? err.message : 'Video export failed.'
      )
    } finally {
      setIsExportingVideo(false)
    }
  }

  const handleShareExportedVideo = async () => {
    if (!exportedVideo) return
    const videoFile = new File([exportedVideo.blob], exportedVideo.fileName, {
      type: exportedVideo.mimeType || 'video/mp4',
    })
    if (navigator.canShare?.({ files: [videoFile] })) {
      try {
        await navigator.share({
          files: [videoFile],
          title: exportedVideo.fileName,
        })
        return
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
      }
    }
    // Fallback direct download
    const link = document.createElement('a')
    link.href = exportedVideo.url
    link.download = exportedVideo.fileName
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const activeSegment =
    captions.find(
      (seg) => currentTime >= seg.start && currentTime < seg.end
    ) ?? null

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-200 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
              <Subtitles className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                SubLocal
              </h1>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Browser-only AI subtitle studio
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-sm font-semibold text-emerald-700 md:inline-flex dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              100% Local · Zero Uploads
            </div>

            {SUPPORT_URL && (
              <a
                href={SUPPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
                title="Support SubLocal"
              >
                <Coffee className="h-4 w-4" />
                <span className="hidden sm:inline">Support</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle dark and light mode"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-4 w-4 text-amber-400" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-indigo-600" />
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {/* Friendly Hero Intro */}
        <section className="mb-8 text-center sm:text-left">
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
            Private AI Subtitles,{' '}
            <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent dark:from-indigo-400 dark:to-violet-400">
              Right in Your Browser
            </span>
          </h2>
          <p className="mt-2 max-w-2xl text-base text-slate-600 sm:text-lg dark:text-slate-400">
            Drop any video or audio file to generate, edit, style, and export
            captions locally—no uploads, no sign-up, and no watermarks.
          </p>
        </section>

        {/* Model & Action Bar */}
        <section className="mb-7 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="mr-1 text-sm font-semibold text-slate-600 dark:text-slate-400">
                Whisper Model:
              </span>
              <button
                type="button"
                disabled={isTranscribing}
                onClick={() => setModel('tiny.en')}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${
                  model === 'tiny.en'
                    ? 'bg-indigo-600 text-white shadow-xs dark:bg-indigo-500'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                Tiny · English (Fast)
              </button>
              <button
                type="button"
                disabled={isTranscribing}
                onClick={() => setModel('base')}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${
                  model === 'base'
                    ? 'bg-indigo-600 text-white shadow-xs dark:bg-indigo-500'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                Base · Multilingual
              </button>
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={!audioData || isExtracting || isTranscribing}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3 text-base font-bold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
            >
              {isTranscribing ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Transcribing...
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" />
                  {isExtracting ? 'Preparing Audio...' : 'Generate Subtitles'}
                </>
              )}
            </button>
          </div>

          {/* Multilingual Language & Translate Bar (shown for Base model) */}
          {model === 'base' && (
            <div className="mt-4 flex flex-wrap items-center gap-3.5 border-t border-slate-200 pt-4 text-sm dark:border-slate-800/80">
              <div className="flex items-center gap-2.5">
                <Languages className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <label
                  htmlFor="whisper-lang"
                  className="font-medium text-slate-600 dark:text-slate-400"
                >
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
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {WHISPER_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              {language !== 'english' && (
                <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
                  <button
                    type="button"
                    disabled={isTranscribing}
                    onClick={() => setTask('transcribe')}
                    className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                      task === 'transcribe'
                        ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    Same Language
                  </button>
                  <button
                    type="button"
                    disabled={isTranscribing}
                    onClick={() => setTask('translate')}
                    className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                      task === 'translate'
                        ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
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
            <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400" />
                  {statusMessage}
                </span>
                {downloadProgress !== null && (
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-300">
                    {downloadProgress}%
                  </span>
                )}
              </div>
              {downloadProgress !== null && (
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-150 dark:bg-indigo-500"
                    style={{ width: `${downloadProgress}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {duration !== null && duration > 900 && !isTranscribing && (
            <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              This clip is over 15 minutes. Browser transcription works best on
              desktop with the Tiny model for faster results.
            </div>
          )}

          {transcribeError && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {transcribeError}
              </span>
              <button
                type="button"
                onClick={handleGenerate}
                className="rounded-xl bg-rose-100 px-3 py-1.5 font-semibold text-rose-700 transition hover:bg-rose-200 dark:bg-rose-500/20 dark:text-rose-200 dark:hover:bg-rose-500/30"
              >
                Retry
              </button>
            </div>
          )}
        </section>

        {/* Two-Column Studio */}
        <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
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
                  captions={captions}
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
          <div className="flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/75">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Synced Captions
                {captions.length > 0 && (
                  <span className="ml-2.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {captions.length} lines
                  </span>
                )}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={captions.length === 0}
                  onClick={() => void handleCopyTranscript()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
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
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/30 dark:disabled:border-slate-700 dark:disabled:bg-slate-800/60 dark:disabled:text-slate-500"
                  >
                    <Download className="h-4 w-4" />
                    .{fmt}
                  </button>
                ))}
                {isVideoFile && (
                  <button
                    type="button"
                    disabled={captions.length === 0 || isExportingVideo}
                    onClick={() => void handleExportVideo()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                  >
                    {isExportingVideo ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {exportProgress}%
                      </>
                    ) : (
                      <>
                        <Film className="h-4 w-4" />
                        Video
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {exportedVideo && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm dark:border-emerald-500/30 dark:bg-emerald-500/10">
                <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-200">
                  <Check className="h-4 w-4 shrink-0" />
                  <span>Captioned video ready!</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleShareExportedVideo()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-sm font-bold text-white transition hover:bg-emerald-500 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    <Share2 className="h-4 w-4" />
                    Save / Share
                  </button>
                  <a
                    href={exportedVideo.url}
                    download={exportedVideo.fileName}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-emerald-500/20"
                  >
                    <Download className="h-4 w-4" />
                    Download
                  </a>
                </div>
              </div>
            )}

            {SUPPORT_URL && showTipPrompt && !tipDismissed && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm dark:border-amber-500/30 dark:bg-amber-500/10">
                <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
                  <Coffee className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    <strong className="font-bold">Saved you time?</strong>{' '}
                    SubLocal is 100% free &amp; watermark-free.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={SUPPORT_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-sm font-bold text-slate-950 shadow-xs transition hover:bg-amber-400"
                  >
                    <Coffee className="h-4 w-4" />
                    Buy me a coffee
                  </a>
                  <button
                    type="button"
                    aria-label="Dismiss support message"
                    onClick={() => {
                      setTipDismissed(true)
                      setShowTipPrompt(false)
                    }}
                    className="rounded-lg p-1 text-amber-700/70 transition hover:bg-amber-200/60 hover:text-amber-900 dark:text-amber-300/70 dark:hover:bg-amber-500/20 dark:hover:text-amber-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {captions.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 p-10 text-center dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-base font-bold text-slate-700 dark:text-slate-200">
                  {isTranscribing
                    ? 'Whisper is listening to your clip...'
                    : 'No captions yet'}
                </p>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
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
        <section className="mt-12 grid grid-cols-1 gap-5 border-t border-slate-200 pt-10 sm:grid-cols-3 dark:border-slate-800/80">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/50">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Zero Uploads
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Your videos and audio never leave your device. Transcription runs
              locally inside your browser tab via Whisper AI.
            </p>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/50">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Cached After First Run
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              The speech model downloads once and stays saved in your browser so
              future clips transcribe right away.
            </p>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/50">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Free, Clean Exports
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Edit captions inline, style for YouTube or Reels, and export .SRT,
              .VTT, .TXT, or captioned video with zero watermarks.
            </p>
          </div>
        </section>
      </main>
    </div>
  )
}

export default App
