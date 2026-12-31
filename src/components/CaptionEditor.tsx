import { Play, Trash2, Merge, Plus } from 'lucide-react'
import type { CaptionSegment } from '../types'
import { formatTimestampShort, type CaptionPreset } from '../utils/captions'

interface CaptionEditorProps {
  captions: CaptionSegment[]
  activeCaptionId: string | null
  preset: CaptionPreset
  onPresetChange: (preset: CaptionPreset) => void
  onSeek: (seconds: number) => void
  onUpdateText: (id: string, text: string) => void
  onAdjustTime: (id: string, field: 'start' | 'end', delta: number) => void
  onMergeNext: (id: string) => void
  onAddLine: () => void
  onDelete: (id: string) => void
}

export function CaptionEditor({
  captions,
  activeCaptionId,
  preset,
  onPresetChange,
  onSeek,
  onUpdateText,
  onAdjustTime,
  onMergeNext,
  onAddLine,
  onDelete,
}: CaptionEditorProps) {
  return (
    <div className="flex flex-1 flex-col">
      {/* Style Preset Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-100/80 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70">
        <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Line Pacing:
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPresetChange('standard')}
            className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${
              preset === 'standard'
                ? 'bg-indigo-600 text-white shadow-xs dark:bg-indigo-500'
                : 'bg-white text-slate-700 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            Standard (YouTube)
          </button>
          <button
            type="button"
            onClick={() => onPresetChange('reels')}
            className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${
              preset === 'reels'
                ? 'bg-indigo-600 text-white shadow-xs dark:bg-indigo-500'
                : 'bg-white text-slate-700 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            Short Bursts (Reels)
          </button>
        </div>
      </div>

      {/* Editable Caption Rows */}
      <div className="max-h-[28rem] space-y-3 overflow-y-auto pr-1">
        {captions.map((seg, index) => {
          const isActive = seg.id === activeCaptionId
          const isLast = index === captions.length - 1
          return (
            <div
              key={seg.id}
              className={`rounded-2xl border p-4 transition ${
                isActive
                  ? 'border-indigo-500 bg-indigo-50/80 shadow-sm dark:border-indigo-400 dark:bg-indigo-500/15 dark:shadow-indigo-500/20'
                  : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/80 dark:hover:border-slate-700'
              }`}
            >
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSeek(seg.start)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-sm font-medium transition ${
                    isActive
                      ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                      : 'bg-white text-indigo-700 shadow-2xs hover:bg-indigo-100 dark:bg-slate-800 dark:text-indigo-300 dark:hover:bg-indigo-500/30'
                  }`}
                  title="Jump video to this line"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {formatTimestampShort(seg.start)} → {formatTimestampShort(seg.end)}
                </button>

                <div className="flex items-center gap-1.5">
                  {!isLast && (
                    <button
                      type="button"
                      onClick={() => onMergeNext(seg.id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-indigo-100 hover:text-indigo-700 dark:text-slate-400 dark:hover:bg-indigo-500/20 dark:hover:text-indigo-200"
                      title="Merge with next line"
                    >
                      <Merge className="h-3.5 w-3.5" />
                      Merge
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDelete(seg.id)}
                    className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                    title="Delete line"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <textarea
                value={seg.text}
                onChange={(e) => onUpdateText(seg.id, e.target.value)}
                rows={2}
                className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-base leading-relaxed text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-100"
              />

              {/* Fine-tune timing nudges (±0.2s) */}
              <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex items-center gap-1.5">
                  <span className="font-medium">Start</span>
                  <button
                    type="button"
                    onClick={() => onAdjustTime(seg.id, 'start', -0.2)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    title="Start 0.2s earlier"
                  >
                    -0.2s
                  </button>
                  <button
                    type="button"
                    onClick={() => onAdjustTime(seg.id, 'start', 0.2)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    title="Start 0.2s later"
                  >
                    +0.2s
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-medium">End</span>
                  <button
                    type="button"
                    onClick={() => onAdjustTime(seg.id, 'end', -0.2)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    title="End 0.2s earlier"
                  >
                    -0.2s
                  </button>
                  <button
                    type="button"
                    onClick={() => onAdjustTime(seg.id, 'end', 0.2)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    title="End 0.2s later"
                  >
                    +0.2s
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Add New Line */}
      <button
        type="button"
        onClick={onAddLine}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50 py-3 text-sm font-semibold text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-500/10 dark:hover:text-indigo-200"
      >
        <Plus className="h-4 w-4" />
        Add Caption Line
      </button>
    </div>
  )
}
