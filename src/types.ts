export type ModelChoice = 'tiny.en' | 'base'

export interface CaptionSegment {
  id: string
  start: number
  end: number
  text: string
}

export type CaptionPosition = 'top' | 'middle' | 'bottom'
export type CaptionSize = 'sm' | 'md' | 'lg'
export type CaptionColor = 'white' | 'yellow' | 'cyan'
export type CaptionBackdrop = 'pill' | 'outline'

export interface CaptionStyle {
  position: CaptionPosition
  size: CaptionSize
  color: CaptionColor
  backdrop: CaptionBackdrop
  uppercase: boolean
}

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  position: 'bottom',
  size: 'md',
  color: 'white',
  backdrop: 'pill',
  uppercase: false,
}