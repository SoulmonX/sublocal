export type ModelChoice = 'tiny.en' | 'base'

export interface CaptionSegment {
  id: string
  start: number
  end: number
  text: string
}