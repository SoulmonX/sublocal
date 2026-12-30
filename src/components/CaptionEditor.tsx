import { Play, Trash2 } from 'lucide-react'
import type { CaptionSegment } from '../types'
import { formatTimestampShort, type CaptionPreset } from '../utils/captions'

interface CaptionEditorProps {
  captions: CaptionSegment[]
  activeCaptionId: string | null
  preset: CaptionPreset
  onPresetChange: (preset: CaptionPreset) => void
  onSeek: (seconds: number) => void
  onUpdateText: (id: string, text: string) => void
  onDelete: (id: string) => void
}

export function CaptionEditor({
  captions,
  activeCaptionId,
  preset,
  onPresetChange,
  onSeek,
  onUpdateText,
  onDelete,
}: CaptionEditorProps) {
  return (
    <div className="flex flex-1 flex-col">
      {/* Style Preset Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
        <span className="text-xs text-slate-400">Line Style:</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPresetChange('standard')}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              preset === 'standard'
                ? 'bg-indigo-500 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Standard (YouTube)
          </button>
          <button
            type="button"
            onClick={() => onPresetChange('reels')}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              preset === 'reels'
                ? 'bg-indigo-500 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Short Bursts (Reels / Shorts)
          </button>
        </div>
      </div>

      {/* Editable Caption Rows */}
      <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
        {captions.map((seg) => {
          const isActive = seg.id === activeCaptionId
          return (
            <div
              key={seg.id}
              className={`rounded-xl border p-3 transition ${
                isActive
                  ? 'border-indigo-400 bg-indigo-500/15 shadow-sm shadow-indigo-500/20'
                  : 'border-slate-800 bg-slate-950/80 hover:border-slate-700'
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSeek(seg.start)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-xs transition ${
                    isActive
                      ? 'bg-indigo-500 text-white'
                      : 'bg-slate-800 text-indigo-300 hover:bg-indigo-500/30'
                  }`}
                  title="Jump video to this line"
                >
                  <Play className="h-3 w-3 fill-current" />
                  {formatTimestampShort(seg.start)} → {formatTimestampShort(seg.end)}
                </button>

                <button
                  type="button"
                  onClick={() => onDelete(seg.id)}
                  className="rounded-md p-1 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                  title="Delete line"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <textarea
                value={seg.text}
                onChange={(e) => onUpdateText(seg.id, e.target.value)}
                rows={2}
                className="w-full resize-none rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-sm text-slate-100 outline-none transition focus:border-indigo-500"
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}