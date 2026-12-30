import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { Upload, Film, FileAudio } from 'lucide-react'

interface UploadZoneProps {
  onFileSelect: (file: File) => void
}

export function UploadZone({ onFileSelect }: UploadZoneProps) {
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
    <div
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault()
        setIsDragging(true)
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition-all ${
        isDragging
          ? 'border-indigo-400 bg-indigo-500/10'
          : 'border-slate-700 bg-slate-900/60 hover:border-indigo-500/60 hover:bg-slate-900'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="video/*,audio/*,.mp4,.mov,.webm,.mp3,.wav,.m4a"
        onChange={handleChange}
        className="hidden"
      />

      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
        <Upload className="h-7 w-7" />
      </div>

      <h2 className="text-lg font-semibold text-white">
        Drop a video or audio file here
      </h2>
      <p className="mt-1 text-sm text-slate-400">
        or click to browse from your device
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1">
          <Film className="h-3.5 w-3.5 text-indigo-400" />
          MP4, MOV, WebM
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1">
          <FileAudio className="h-3.5 w-3.5 text-emerald-400" />
          MP3, WAV, M4A
        </span>
      </div>

      <p className="mt-4 text-xs text-slate-500">
        Processed 100% inside your browser — your files never leave this device.
      </p>
    </div>
  )
}