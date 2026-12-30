import type { CaptionSegment } from '../types'

export type CaptionPreset = 'standard' | 'reels'

export function formatTimestampShort(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = (seconds % 60).toFixed(1).padStart(4, '0')
  return `${mins}:${secs}`
}

/**
 * Splits longer subtitle segments into punchy 3–4 word bursts for Reels/Shorts
 * by distributing timestamps proportionally across each chunk.
 */
export function applyCaptionPreset(
  segments: CaptionSegment[],
  preset: CaptionPreset
): CaptionSegment[] {
  if (preset === 'standard') {
    return segments.map((s) => ({ ...s }))
  }

  const MAX_WORDS = 4
  const result: CaptionSegment[] = []

  for (const seg of segments) {
    const words = seg.text.trim().split(/\s+/).filter(Boolean)
    if (words.length <= MAX_WORDS) {
      result.push({ ...seg })
      continue
    }

    const groups: string[] = []
    for (let i = 0; i < words.length; i += MAX_WORDS) {
      groups.push(words.slice(i, i + MAX_WORDS).join(' '))
    }

    const totalChars = groups.reduce((sum, g) => sum + g.length, 0) || 1
    const totalDuration = Math.max(seg.end - seg.start, 0.4)
    let cursor = seg.start

    groups.forEach((groupText, idx) => {
      const share = (groupText.length / totalChars) * totalDuration
      const end = idx === groups.length - 1 ? seg.end : cursor + share
      result.push({
        id: `${seg.id}-r${idx}`,
        start: cursor,
        end,
        text: groupText,
      })
      cursor = end
    })
  }

  return result
}