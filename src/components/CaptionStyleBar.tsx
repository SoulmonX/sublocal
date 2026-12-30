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
  { id: 'white', label: 'White', dot: 'bg-white' },
  { id: 'yellow', label: 'Yellow', dot: 'bg-yellow-400' },
  { id: 'cyan', label: 'Cyan', dot: 'bg-cyan-400' },
]

export function CaptionStyleBar({ style, onChange }: CaptionStyleBarProps) {
  const update = <K extends keyof CaptionStyle>(key: K, value: CaptionStyle[K]) => {
    onChange({ ...style, [key]: value })
  }

  return (
    <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
        <Palette className="h-3.5 w-3.5 text-indigo-400" />
        Caption Style (Preview & Video Export)
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs">
        {/* Color */}
        <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/80 px-2.5 py-1.5">
          <span className="text-slate-400">Color</span>
          {COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              title={c.label}
              onClick={() => update('color', c.id)}
              className={`h-5 w-5 rounded-full ${c.dot} transition ${
                style.color === c.id
                  ? 'ring-2 ring-indigo-400 ring-offset-2 ring-offset-slate-950'
                  : 'opacity-65 hover:opacity-100'
              }`}
            />
          ))}
        </div>

        {/* Position */}
        <div className="flex items-center gap-1 rounded-lg bg-slate-950/80 p-1">
          {(['top', 'middle', 'bottom'] as CaptionPosition[]).map((pos) => (
            <button
              key={pos}
              type="button"
              onClick={() => update('position', pos)}
              className={`rounded-md px-2 py-1 capitalize transition ${
                style.position === pos
                  ? 'bg-indigo-500 font-medium text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {pos === 'middle' ? 'Mid' : pos}
            </button>
          ))}
        </div>

        {/* Size */}
        <div className="flex items-center gap-1 rounded-lg bg-slate-950/80 p-1">
          {(['sm', 'md', 'lg'] as CaptionSize[]).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => update('size', sz)}
              className={`rounded-md px-2 py-1 uppercase transition ${
                style.size === sz
                  ? 'bg-indigo-500 font-medium text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {sz}
            </button>
          ))}
        </div>

        {/* Backdrop */}
        <div className="flex items-center gap-1 rounded-lg bg-slate-950/80 p-1">
          {(['pill', 'outline'] as CaptionBackdrop[]).map((bg) => (
            <button
              key={bg}
              type="button"
              onClick={() => update('backdrop', bg)}
              className={`rounded-md px-2 py-1 capitalize transition ${
                style.backdrop === bg
                  ? 'bg-indigo-500 font-medium text-white'
                  : 'text-slate-400 hover:text-white'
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
          className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
            style.uppercase
              ? 'bg-indigo-500 text-white'
              : 'bg-slate-950/80 text-slate-400 hover:text-white'
          }`}
          title="Toggle ALL CAPS"
        >
          AA
        </button>
      </div>
    </div>
  )
}