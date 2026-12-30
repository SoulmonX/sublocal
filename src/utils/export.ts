import type { CaptionSegment } from '../types'

function pad(num: number, size = 2): string {
  return num.toString().padStart(size, '0')
}

function formatTimestamp(seconds: number, decimalSep: ',' | '.'): string {
  const safe = Math.max(0, seconds)
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = Math.floor(safe % 60)
  const ms = Math.round((safe - Math.floor(safe)) * 1000)

  // Handle rare rounding overflow (e.g. 999.6ms -> 1000ms)
  if (ms === 1000) {
    return formatTimestamp(Math.floor(safe) + 1, decimalSep)
  }

  return `${pad(hours)}:${pad(mins)}:${pad(secs)}${decimalSep}${pad(ms, 3)}`
}

export function buildSRT(segments: CaptionSegment[]): string {
  return segments
    .map((seg, i) => {
      const start = formatTimestamp(seg.start, ',')
      const end = formatTimestamp(seg.end, ',')
      return `${i + 1}\n${start} --> ${end}\n${seg.text.trim()}`
    })
    .join('\n\n')
}

export function buildVTT(segments: CaptionSegment[]): string {
  const body = segments
    .map((seg) => {
      const start = formatTimestamp(seg.start, '.')
      const end = formatTimestamp(seg.end, '.')
      return `${start} --> ${end}\n${seg.text.trim()}`
    })
    .join('\n\n')

  return `WEBVTT\n\n${body}\n`
}

export function buildTXT(segments: CaptionSegment[]): string {
  return segments.map((seg) => seg.text.trim()).join('\n')
}

export function getBaseFileName(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '') || 'subtitles'
}

export function downloadTextFile(
  content: string,
  fileName: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}