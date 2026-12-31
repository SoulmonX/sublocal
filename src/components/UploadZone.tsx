import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { Upload, Film, FileAudio, PlayCircle, Loader2 } from 'lucide-react'

interface UploadZoneProps {
  onFileSelect: (file: File) => void
  onLoadSample: () => void
  isLoadingSample: boolean
}

export function UploadZone({
  onFileSelect,
  onLoadSample,
  isLoadingSample,
}: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)

  const handleFiles = (files: FileList | null) => {
    if (files && files.length > 0) {
      onFileSelect(files[0])
    }
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    handleFiles(e.dataTransfer.files)
  }

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files)
  }

  return (
    <div className="space-y-3.5">
      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`cursor-pointer rounded-3xl border-2 border-dashed p-10 sm:p-12 text-center shadow-sm transition-all ${
          isDragging
            ? 'border-indigo-500 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-500/10'
            : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-900/70 dark:hover:border-indigo-500/70 dark:hover:bg-slate-900'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="video/*,audio/*,.mp4,.mov,.webm,.mp3,.wav,.m4a"
          onChange={handleChange}
          className="hidden"
        />

        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
          <Upload className="h-8 w-8" />
        </div>

        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Drop a video or audio file here
        </h2>
        <p className="mt-1.5 text-base text-slate-600 dark:text-slate-400">
          or click to browse from your device
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-300">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
            <Film className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            MP4, MOV, WebM
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
            <FileAudio className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            MP3, WAV, M4A
          </span>
        </div>

        <p className="mt-5 text-sm text-slate-500 dark:text-slate-400">
          Processed 100% inside your browser — your files never leave this device.
        </p>
      </div>

      {/* 1-Click Sample Clip */}
      <button
        type="button"
        disabled={isLoadingSample}
        onClick={onLoadSample}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-indigo-600 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50/70 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900/70 dark:text-indigo-300 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10 dark:hover:text-indigo-200"
      >
        {isLoadingSample ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading sample clip...
          </>
        ) : (
          <>
            <PlayCircle className="h-5 w-5" />
            No file handy? Try 11-second sample clip
          </>
        )}
      </button>
    </div>
  )
}
