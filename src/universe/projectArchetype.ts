import type { Project } from '../config/site'

/*
 * The object floating on a card should say something about the project it belongs to, not just
 * look interesting. This file reads the words a project already publishes (its kind, its tags and
 * its title) and picks one of a few subject shapes from them.
 *
 * Nothing is invented: a shape is only chosen when the project's own text names that subject. A
 * project whose text says nothing recognisable keeps a hashed geometric shape (see
 * projectIdentity.ts), which is decorative but never claims anything untrue.
 *
 * This file must not import Three.js: it lives in the main bundle while the 3D code is loaded
 * later. The numbers below are shape indices, matching the semantic builders at the end of the
 * builder list in projectShapes.ts.
 */

export type Archetype =
  | 'game'
  | 'security'
  | 'data'
  | 'code'
  | 'browser'
  | 'device'
  | 'network'
  | 'steps'

/** Shape index per archetype. Must stay in step with projectShapes.ts. */
export const ARCHETYPE_SHAPE: Record<Archetype, number> = {
  game: 14,
  security: 15,
  data: 16,
  code: 17,
  browser: 18,
  device: 19,
  network: 20,
  steps: 21,
}

/** How many subject shapes exist (the semantic builders in projectShapes.ts). */
export const ARCHETYPE_COUNT = Object.keys(ARCHETYPE_SHAPE).length

interface ArchetypeRule {
  archetype: Archetype
  /** Lower-case single words. Matched against whole words of the project's own text. */
  words: string[]
}

/**
 * The words that put a project in each group. They are ordinary descriptions of the kind of work,
 * so a project only lands in a group when its own kind or tags really say so.
 * Order matters: on an equal score the earlier rule wins ("Browser Game" reads as a game).
 */
const RULES: ArchetypeRule[] = [
  {
    archetype: 'game',
    words: ['game', 'games', 'gaming', 'playable', 'arcade', 'puzzle', 'platformer', 'shooter'],
  },
  {
    archetype: 'security',
    words: [
      'security',
      'cyber',
      'cybersecurity',
      'infosec',
      'pentest',
      'pentesting',
      'malware',
      'vulnerability',
      'cryptography',
      'encryption',
      'forensics',
      'privacy',
    ],
  },
  {
    archetype: 'data',
    words: [
      'data',
      'dataset',
      'datasets',
      'preprocessing',
      'cleaning',
      'analysis',
      'analytics',
      'statistics',
      'pipeline',
      'csv',
      'notebook',
      'pandas',
    ],
  },
  {
    archetype: 'steps',
    words: [
      'learning',
      'journey',
      'notes',
      'study',
      'studying',
      'course',
      'roadmap',
      'writeups',
      'documentation',
      'exercises',
      'practice',
    ],
  },
  {
    archetype: 'code',
    words: [
      'library',
      'package',
      'typescript',
      'javascript',
      'compiler',
      'parser',
      'algorithm',
      'cli',
      'sdk',
      'script',
      'automation',
    ],
  },
  {
    archetype: 'network',
    words: ['network', 'networking', 'distributed', 'realtime', 'socket', 'sockets', 'backend', 'server'],
  },
  {
    archetype: 'browser',
    words: ['web', 'website', 'webapp', 'browser', 'react', 'frontend', 'landing', 'portfolio', 'html', 'css'],
  },
  {
    archetype: 'device',
    words: ['mobile', 'android', 'ios', 'app', 'apps', 'native', 'flutter', 'phone', 'tablet', 'desktop'],
  },
]

/** A kind is the project's own label, so it counts for more than a tag, which counts for more than a title word. */
const KIND_WEIGHT = 3
const TAG_WEIGHT = 2
const TITLE_WEIGHT = 1
/** Below this the text is too vague to justify a subject shape; the hashed shape is used instead. */
const MIN_SCORE = 3

const WORD_SPLIT = /[^a-z0-9]+/

function words(text: string): Set<string> {
  return new Set(text.toLowerCase().split(WORD_SPLIT).filter(Boolean))
}

/**
 * The subject shape for a project, or null when its own text does not name one.
 * Only the project's published kind, tags and title are read.
 */
export function getProjectArchetype(project: Project): Archetype | null {
  const kindWords = words(project.kind)
  const tagWords = words(project.tags.join(' '))
  const titleWords = words(project.title)

  let best: Archetype | null = null
  let bestScore = 0

  for (const rule of RULES) {
    let score = 0
    for (const word of rule.words) {
      if (kindWords.has(word)) score += KIND_WEIGHT
      if (tagWords.has(word)) score += TAG_WEIGHT
      if (titleWords.has(word)) score += TITLE_WEIGHT
    }
    if (score > bestScore) {
      bestScore = score
      best = rule.archetype
    }
  }

  return bestScore >= MIN_SCORE ? best : null
}
