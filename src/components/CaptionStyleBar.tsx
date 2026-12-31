import { Palette } from 'lucide-react'
import type {
  CaptionBackdrop,
  CaptionColor,
  CaptionPosition,
  CaptionSize,
  CaptionStyle,
} from '../types'

interface CaptionStyleBarProps {
  style: CaptionStyle
  onChange: (next: CaptionStyle) => void
}

const COLORS: Array<{ id: CaptionColor; label: string; dot: string }> = [
  { id: 'white', label: 'White', dot: 'bg-white border border-slate-300 dark:border-slate-600' },
  { id: 'yellow', label: 'Yellow', dot: 'bg-yellow-400' },
  { id: 'cyan', label: 'Cyan', dot: 'bg-cyan-400' },
]

export function CaptionStyleBar({ style, onChange }: CaptionStyleBarProps) {
  const update = <K extends keyof CaptionStyle>(key: K, value: CaptionStyle[K]) => {
    onChange({ ...style, [key]: value })
  }

  return (
    <div className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/75">
      <div className="mb-3.5 flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-200">
        <Palette className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
        Caption Style
        <span className="font-normal text-slate-500 dark:text-slate-400">
          (Preview & Video Export)
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 text-sm">
        {/* Color */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-950/80">
          <span className="font-medium text-slate-600 dark:text-slate-400">Color</span>
          {COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              title={c.label}
              onClick={() => update('color', c.id)}
              className={`h-6 w-6 rounded-full ${c.dot} transition ${
                style.color === c.id
                  ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-slate-100 dark:ring-indigo-400 dark:ring-offset-slate-950'
                  : 'opacity-70 hover:opacity-100'
              }`}
            />
          ))}
        </div>

        {/* Position */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950/80">
          {(['top', 'middle', 'bottom'] as CaptionPosition[]).map((pos) => (
            <button
              key={pos}
              type="button"
              onClick={() => update('position', pos)}
              className={`rounded-lg px-2.5 py-1 capitalize transition ${
                style.position === pos
                  ? 'bg-indigo-600 font-semibold text-white shadow-xs dark:bg-indigo-500'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {pos === 'middle' ? 'Mid' : pos}
            </button>
          ))}
        </div>

        {/* Size */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950/80">
          {(['xs', 'sm', 'md', 'lg'] as CaptionSize[]).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => update('size', sz)}
              className={`rounded-lg px-2.5 py-1 uppercase transition ${
                style.size === sz
                  ? 'bg-indigo-600 font-semibold text-white shadow-xs dark:bg-indigo-500'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {sz}
            </button>
          ))}
        </div>

        {/* Backdrop */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950/80">
          {(['pill', 'outline'] as CaptionBackdrop[]).map((bg) => (
            <button
              key={bg}
              type="button"
              onClick={() => update('backdrop', bg)}
              className={`rounded-lg px-2.5 py-1 capitalize transition ${
                style.backdrop === bg
                  ? 'bg-indigo-600 font-semibold text-white shadow-xs dark:bg-indigo-500'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {bg}
            </button>
          ))}
        </div>

        {/* ALL CAPS */}
        <button
          type="button"
          onClick={() => update('uppercase', !style.uppercase)}
          className={`rounded-xl border px-3 py-1.5 font-bold transition ${
            style.uppercase
              ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs dark:border-indigo-500 dark:bg-indigo-500'
              : 'border-slate-200 bg-slate-100 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-400 dark:hover:text-white'
          }`}
          title="Toggle ALL CAPS"
        >
          AA
        </button>
      </div>
    </div>
  )
}
