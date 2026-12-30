import type { RefObject } from 'react'
import {
  FileVideo,
  FileAudio,
  X,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from 'lucide-react'
import { formatDuration } from '../utils/audio'
import type { CaptionStyle } from '../types'

interface VideoPreviewProps {
  file: File
  mediaUrl: string
  mediaRef: RefObject<HTMLMediaElement | null>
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
  top: 'top-4',
  middle: 'top-1/2 -translate-y-1/2',
  bottom: 'bottom-14',
}

const SIZE_CLASSES = {
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-lg',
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

  const overlayTextClass = [
    'text-center font-bold leading-snug',
    SIZE_CLASSES[captionStyle.size],
    COLOR_CLASSES[captionStyle.color],
    captionStyle.uppercase ? 'uppercase tracking-wide' : '',
    captionStyle.backdrop === 'pill'
      ? 'rounded-lg bg-black/80 px-3.5 py-1.5 shadow-lg backdrop-blur-xs'
      : 'px-2 py-1 [text-shadow:_0_2px_6px_rgb(0_0_0_/_95%),_0_0_3px_rgb(0_0_0)]',
  ].join(' ')

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      {/* File Header */}
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
            {isAudioOnly ? (
              <FileAudio className="h-5 w-5" />
            ) : (
              <FileVideo className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {file.name}
            </p>
            <p className="text-xs text-slate-400">
              {sizeMB} MB
              {duration !== null && ` · ${formatDuration(duration)}`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClear}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          title="Remove file"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Media Player + Live Styled Subtitle Overlay */}
      <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-black">
        {isAudioOnly ? (
          <div className="flex flex-col items-center justify-center gap-4 bg-slate-950 p-8">
            <FileAudio className="h-10 w-10 text-indigo-400/80" />
            {activeCaption && (
              <p className="max-w-md rounded-lg bg-slate-900 px-4 py-2 text-center text-sm font-medium text-white">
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
              src={mediaUrl}
              onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
              onSeeked={(e) => onTimeUpdate(e.currentTarget.currentTime)}
              className="max-h-80 w-full object-contain"
            />
            {activeCaption && (
              <div
                className={`pointer-events-none absolute inset-x-4 flex justify-center ${POSITION_CLASSES[captionStyle.position]}`}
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
          <div className="flex items-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2.5 text-xs text-indigo-300">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            Extracting 16 kHz mono audio locally...
          </div>
        )}

        {!isExtracting && audioError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {audioError}
          </div>
        )}

        {!isExtracting && !audioError && sampleCount !== null && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Audio ready for Whisper ({sampleCount.toLocaleString()} samples @ 16 kHz)
          </div>
        )}
      </div>
    </div>
  )
}