// Facts about the 14 categories, in one place (see docs/03-design.md).
import type { Category, ProjectType, SectionKey } from '../types'

export const CATEGORY_LABEL: Record<Category, string> = {
  deliverable: 'Deliverable',
  platform: 'Platform',
  pages: 'Pages or screens',
  features: 'Features',
  content: 'Content',
  responsibilities: 'Responsibilities',
  style: 'Style',
  deadline: 'Deadline',
  budget: 'Budget',
  payment: 'Payment terms',
  users: 'Users or scale',
  hosting: 'Hosting',
  constraints: 'Constraints',
  done: 'Definition of done',
}

/** FR-21: the same category reads differently per project type. */
export function categoryLabel(category: Category, projectType: ProjectType): string {
  if (category === 'pages') {
    if (projectType === 'website') return 'Pages'
    if (projectType === 'app') return 'Screens'
  }
  return CATEGORY_LABEL[category]
}

/** The 10 key decisions every project must settle (Readiness Score, FR-15). */
export const KEY_CATEGORIES: Category[] = [
  'deliverable',
  'platform',
  'pages',
  'features',
  'responsibilities',
  'style',
  'deadline',
  'budget',
  'users',
  'done',
]

/** Missing any of these blocks a quote: they change scope, price or schedule. */
export const BLOCKING_CATEGORIES: Category[] = ['deadline', 'pages', 'features', 'platform', 'budget']

export const SECTIONS: { key: SectionKey; title: string; categories: Category[] }[] = [
  { key: 'scope', title: 'Scope', categories: ['deliverable', 'pages'] },
  { key: 'features', title: 'Features', categories: ['features'] },
  { key: 'content', title: 'Content and responsibilities', categories: ['content', 'responsibilities'] },
  { key: 'platform', title: 'Platform and hosting', categories: ['platform', 'hosting'] },
  { key: 'users', title: 'Users', categories: ['users'] },
  { key: 'style', title: 'Style', categories: ['style'] },
  { key: 'timeline', title: 'Timeline', categories: ['deadline'] },
  { key: 'budget', title: 'Budget and payment', categories: ['budget', 'payment'] },
  { key: 'constraints', title: 'Constraints', categories: ['constraints'] },
  { key: 'done', title: 'Definition of done', categories: ['done'] },
]

export const PROJECT_TYPE_LABEL: Record<ProjectType, string> = {
  website: 'Website',
  app: 'App',
  design: 'Design',
  other: 'Other',
}
