import { useEffect, useState, type RefObject } from 'react'
import {
  FileVideo,
  FileAudio,
  X,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from 'lucide-react'
import { formatDuration } from '../utils/audio'
import { buildVTT } from '../utils/export'
import type { CaptionSegment, CaptionStyle } from '../types'

interface VideoPreviewProps {
  file: File
  mediaUrl: string
  mediaRef: RefObject<HTMLMediaElement | null>
  captions: CaptionSegment[]
  activeCaption: string | null
  captionStyle: CaptionStyle
  duration: number | null
  sampleCount: number | null
  isExtracting: boolean
  audioError: string | null
  onTimeUpdate: (time: number) => void
  onClear: () => void
}

const POSITION_CLASSES = {
  top: 'top-3 sm:top-4',
  middle: 'top-1/2 -translate-y-1/2',
  bottom: 'bottom-10 sm:bottom-12',
}

const SIZE_CLASSES = {
  xs: 'text-[10px] sm:text-xs',
  sm: 'text-xs sm:text-sm',
  md: 'text-sm sm:text-base',
  lg: 'text-base sm:text-xl',
}

const COLOR_CLASSES = {
  white: 'text-white',
  yellow: 'text-yellow-300',
  cyan: 'text-cyan-300',
}

export function VideoPreview({
  file,
  mediaUrl,
  mediaRef,
  captions,
  activeCaption,
  captionStyle,
  duration,
  sampleCount,
  isExtracting,
  audioError,
  onTimeUpdate,
  onClear,
}: VideoPreviewProps) {
  const isAudioOnly = file.type.startsWith('audio/')
  const sizeMB = (file.size / (1024 * 1024)).toFixed(1)
  const [vttUrl, setVttUrl] = useState<string | null>(null)

  // Generate a WebVTT track so if an iPhone user intentionally taps fullscreen,
  // native iOS subtitles still appear inside the fullscreen player.
  useEffect(() => {
    if (isAudioOnly || captions.length === 0) {
      setVttUrl(null)
      return
    }
    const vttBlob = new Blob([buildVTT(captions)], { type: 'text/vtt' })
    const url = URL.createObjectURL(vttBlob)
    setVttUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [captions, isAudioOnly])

  // Keep the native <track> hidden during inline playback (so we never show
  // double captions) and enable it only during iOS native fullscreen playback.
  useEffect(() => {
    const el = mediaRef.current
    if (!el || isAudioOnly) return

    const setTrackMode = (mode: TextTrackMode) => {
      for (let i = 0; i < el.textTracks.length; i++) {
        el.textTracks[i].mode = mode
      }
    }

    setTrackMode('disabled')

    const onBeginFullscreen = () => setTrackMode('showing')
    const onEndFullscreen = () => setTrackMode('disabled')

    el.addEventListener('webkitbeginfullscreen', onBeginFullscreen)
    el.addEventListener('webkitendfullscreen', onEndFullscreen)

    return () => {
      el.removeEventListener('webkitbeginfullscreen', onBeginFullscreen)
      el.removeEventListener('webkitendfullscreen', onEndFullscreen)
    }
  }, [mediaRef, vttUrl, isAudioOnly])

  const overlayTextClass = [
    'max-w-[92%] text-center font-bold leading-snug',
    SIZE_CLASSES[captionStyle.size],
    COLOR_CLASSES[captionStyle.color],
    captionStyle.uppercase ? 'uppercase tracking-wide' : '',
    captionStyle.backdrop === 'pill'
      ? 'rounded-lg bg-black/80 px-2.5 py-1 sm:px-3.5 sm:py-1.5 shadow-lg backdrop-blur-xs'
      : 'px-2 py-0.5 [text-shadow:_0_2px_6px_rgb(0_0_0_/_95%),_0_0_3px_rgb(0_0_0)]',
  ].join(' ')

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/75">
      {/* File Header */}
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
            {isAudioOnly ? (
              <FileAudio className="h-6 w-6" />
            ) : (
              <FileVideo className="h-6 w-6" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-slate-900 dark:text-white">
              {file.name}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {sizeMB} MB
              {duration !== null && ` · ${formatDuration(duration)}`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClear}
          className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          title="Remove file"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Media Player + Live Styled Subtitle Overlay */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-black dark:border-slate-800">
        {isAudioOnly ? (
          <div className="flex flex-col items-center justify-center gap-4 bg-slate-100 p-8 dark:bg-slate-950">
            <FileAudio className="h-12 w-12 text-indigo-500 dark:text-indigo-400/80" />
            {activeCaption && (
              <p className="max-w-md rounded-xl bg-white px-4 py-2.5 text-center text-base font-semibold text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white">
                {activeCaption}
              </p>
            )}
            <audio
              ref={(el) => {
                mediaRef.current = el
              }}
              controls
              src={mediaUrl}
              onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
              onSeeked={(e) => onTimeUpdate(e.currentTarget.currentTime)}
              className="w-full"
            />
          </div>
        ) : (
          <>
            <video
              ref={(el) => {
                mediaRef.current = el
              }}
              controls
              playsInline
              src={mediaUrl}
              onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
              onSeeked={(e) => onTimeUpdate(e.currentTarget.currentTime)}
              className="max-h-96 w-full object-contain"
            >
              {vttUrl && (
                <track kind="subtitles" label="SubLocal" src={vttUrl} />
              )}
            </video>
            {activeCaption && (
              <div
                className={`pointer-events-none absolute inset-x-2.5 sm:inset-x-4 flex justify-center ${POSITION_CLASSES[captionStyle.position]}`}
              >
                <span className={overlayTextClass}>{activeCaption}</span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Audio Extraction Status */}
      <div className="mt-4">
        {isExtracting && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            Extracting 16 kHz mono audio locally...
          </div>
        )}

        {!isExtracting && audioError && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {audioError}
          </div>
        )}

        {!isExtracting && !audioError && sampleCount !== null && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Audio ready for Whisper ({sampleCount.toLocaleString()} samples @ 16 kHz)
          </div>
        )}
      </div>
    </div>
  )
}
