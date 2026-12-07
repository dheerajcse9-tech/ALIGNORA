// FR-26: one icon per pipeline step (shared by the live view and the "How this review was made" strip).
import type { ComponentType, SVGProps } from 'react'
import type { StepId } from '../types'
import { ChatIcon, DocIcon, PuzzleIcon, ScaleIcon, SearchIcon, ShieldIcon, SparkIcon } from './icons'

export const STEP_ICON: Record<StepId, ComponentType<SVGProps<SVGSVGElement>>> = {
  privacy: ShieldIcon,
  extractor: SparkIcon,
  referee: ScaleIcon,
  gaps: PuzzleIcon,
  checker: SearchIcon,
  questions: ChatIcon,
  brief: DocIcon,
}
