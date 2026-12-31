export type ModelChoice = 'tiny.en' | 'base'

export interface CaptionSegment {
  id: string
  start: number
  end: number
  text: string
}

export type CaptionPosition = 'top' | 'middle' | 'bottom'
export type CaptionSize = 'xs' | 'sm' | 'md' | 'lg'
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
  size: 'sm',
  color: 'white',
  backdrop: 'pill',
  uppercase: false,
}

export type WhisperTask = 'transcribe' | 'translate'

export const WHISPER_LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'english', label: 'English' },
  { code: 'hindi', label: 'Hindi (हिन्दी)' },
  { code: 'gujarati', label: 'Gujarati (ગુજરાતી)' },
  { code: 'marathi', label: 'Marathi (मराठी)' },
  { code: 'tamil', label: 'Tamil (தமிழ்)' },
  { code: 'telugu', label: 'Telugu (తెలుగు)' },
  { code: 'bengali', label: 'Bengali (বাংলা)' },
  { code: 'urdu', label: 'Urdu (اردو)' },
  { code: 'spanish', label: 'Spanish' },
  { code: 'french', label: 'French' },
  { code: 'german', label: 'German' },
  { code: 'portuguese', label: 'Portuguese' },
  { code: 'italian', label: 'Italian' },
  { code: 'arabic', label: 'Arabic' },
  { code: 'japanese', label: 'Japanese' },
  { code: 'korean', label: 'Korean' },
  { code: 'chinese', label: 'Chinese' },
  { code: 'russian', label: 'Russian' },
  { code: 'turkish', label: 'Turkish' },
  { code: 'indonesian', label: 'Indonesian' },
]