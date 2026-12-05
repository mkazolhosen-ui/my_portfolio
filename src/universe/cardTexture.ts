import * as THREE from 'three'
import {
  EMBLEM_CENTER_Y,
  TEXT_TOP,
  TEXTURE_H as H,
  TEXTURE_PAD as PAD,
  TEXTURE_W as W,
  cardYToTextureTop,
} from './cardMetrics'
import type { CardInfo } from './universeLayout'

/*
 * The face of one card, drawn once on a small canvas and used as a texture.
 *
 * The layout runs from the bottom up: the title sits on the bottom margin, the kind sits above it,
 * and the whole block is kept below TEXT_TOP, which is where the floating 3D object ends. A long
 * title is given a smaller size rather than being cut off, so nothing overlaps and nothing is
 * unreadable at desktop sizes.
 */

const CYAN = '#27e8ff'
const ICE = '#9fd4ff'
const TEXT = '#e8f4ff'
const MUTED = '#8aa4bd'
const INK = '#04121a'

const TITLE_FONT_STACK = '700 {size}px "Space Grotesk", system-ui, sans-serif'
const MONO_FONT = '500 28px "JetBrains Mono", Consolas, monospace'
const KIND_FONT = '500 30px "JetBrains Mono", Consolas, monospace'
const CHIP_FONT = '500 26px "JetBrains Mono", Consolas, monospace'

/** Fonts to load before the first reliable draw (size is irrelevant to font loading). */
export const CARD_FONTS = [
  '700 56px "Space Grotesk", system-ui, sans-serif',
  '500 28px "JetBrains Mono", Consolas, monospace',
]

/**
 * Title sizes to try, largest first: the first one that fits the space is used.
 * A card is only about 250px wide on a desktop screen, so the smallest of these is still ~16px
 * once drawn — that is why the range stops where it does.
 */
const TITLE_SIZES = [52, 47, 43, 39]
const TITLE_MAX_LINES = 3
const TITLE_LINE_FACTOR = 1.14
/** Height of a capital letter as a fraction of the font size, used to measure a text block. */
const CAP_FACTOR = 0.78

const KIND_LINE = 34
const KIND_GAP = 18
const KIND_LETTER_SPACING = '1px'

/** The bottom text baseline, and the widest a line may be. */
const BOTTOM = H - PAD
const MAX_WIDTH = W - PAD * 2

/** The baseline of the small header row (index on the left, badges on the right). */
const HEADER_BASELINE = 58
const CHIP_HEIGHT = 38
/** How far a badge sits above the header baseline, and how much wider it is than its text. */
const CHIP_RISE = 26
const CHIP_PADDING = 28

function titleFont(size: number): string {
  return TITLE_FONT_STACK.replace('{size}', String(size))
}

/** Canvas letter spacing is not in every TypeScript DOM build, so it is set through one guarded helper. */
function setLetterSpacing(ctx: CanvasRenderingContext2D, value: string) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = value
}

/** Cuts text to fit the width, ending with "…" when something was removed. */
function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

/** Breaks text into at most `maxLines` lines that fit the width. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width <= maxWidth) {
      line = test
    } else {
      if (line) lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  if (lines.length === 0) return []

  if (lines.length > maxLines) {
    lines.length = maxLines
    lines[maxLines - 1] = `${lines[maxLines - 1]}…`
  }
  return lines.map((entry) => ellipsize(ctx, entry, maxWidth))
}

function drawCorner(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number) {
  ctx.beginPath()
  ctx.moveTo(x + dx * 24, y)
  ctx.lineTo(x, y)
  ctx.lineTo(x, y + dy * 24)
  ctx.stroke()
}

interface ChipStyle {
  label: string
  fill: string
  border: string
  ink: string
}

/** Draws one badge ending at `rightEdge`. Returns the badge's left edge, so the next one can sit beside it. */
function drawChip(
  ctx: CanvasRenderingContext2D,
  chip: ChipStyle,
  rightEdge: number,
  baseline: number,
): number {
  ctx.font = CHIP_FONT
  ctx.textAlign = 'left'
  setLetterSpacing(ctx, '1px')
  const width = Math.ceil(ctx.measureText(chip.label).width) + CHIP_PADDING
  const left = rightEdge - width
  const top = baseline - CHIP_RISE

  if (chip.fill !== 'transparent') {
    ctx.fillStyle = chip.fill
    ctx.fillRect(left, top, width, CHIP_HEIGHT)
  }
  ctx.strokeStyle = chip.border
  ctx.lineWidth = 2
  ctx.strokeRect(left + 1, top + 1, width - 2, CHIP_HEIGHT - 2)
  ctx.fillStyle = chip.ink
  ctx.fillText(chip.label, left + 14, baseline)

  setLetterSpacing(ctx, '0px')
  return left
}

/**
 * The glass body. It has to hold its shape against the stage's own dark blue, so the plate is a
 * little lighter than the background, with a sheen from the top left and a bright top edge — the
 * same treatment the plain cards get in CSS (see `.project` in universe.css).
 */
function drawBody(ctx: CanvasRenderingContext2D, selected: boolean) {
  const body = ctx.createLinearGradient(0, 0, W * 0.55, H)
  body.addColorStop(0, selected ? 'rgba(30, 66, 104, 0.96)' : 'rgba(22, 50, 80, 0.92)')
  body.addColorStop(0.45, selected ? 'rgba(10, 26, 46, 0.96)' : 'rgba(8, 20, 36, 0.92)')
  body.addColorStop(1, selected ? 'rgba(3, 9, 18, 0.97)' : 'rgba(3, 8, 16, 0.95)')
  ctx.fillStyle = body
  ctx.fillRect(0, 0, W, H)

  const sheen = ctx.createLinearGradient(0, 0, W, H)
  sheen.addColorStop(0, 'rgba(159, 212, 255, 0.18)')
  sheen.addColorStop(0.5, 'rgba(159, 212, 255, 0)')
  ctx.fillStyle = sheen
  ctx.fillRect(0, 0, W, H)

  // A bright top edge, so the card reads as a lit panel rather than a hole in the stage.
  ctx.fillStyle = selected ? 'rgba(159, 212, 255, 0.75)' : 'rgba(159, 212, 255, 0.4)'
  ctx.fillRect(0, 0, W, 3)

  ctx.strokeStyle = selected ? 'rgba(39, 232, 255, 0.8)' : 'rgba(39, 232, 255, 0.3)'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, W - 2, H - 2)
}

/** A soft well behind the floating object, so it reads as part of the card rather than stuck on top. */
function drawEmblemWell(ctx: CanvasRenderingContext2D) {
  const centerY = cardYToTextureTop(EMBLEM_CENTER_Y)
  const radius = 110
  const well = ctx.createRadialGradient(W / 2, centerY, 0, W / 2, centerY, radius)
  well.addColorStop(0, 'rgba(39, 232, 255, 0.1)')
  well.addColorStop(0.7, 'rgba(39, 232, 255, 0.03)')
  well.addColorStop(1, 'rgba(39, 232, 255, 0)')
  ctx.fillStyle = well
  ctx.fillRect(W / 2 - radius, centerY - radius, radius * 2, radius * 2)
}

interface TextLayout {
  titleLines: string[]
  titleSize: number
  titleLineHeight: number
  /** Baseline of the first title line. */
  firstTitleBaseline: number
  /** Top of the title block, in pixels from the top of the card. */
  titleTop: number
  kindLines: string[]
  /** Baseline of the last (lowest) kind line. */
  lastKindBaseline: number
}

/** Places the kind and the title so they never reach up into the floating object. */
function layoutText(ctx: CanvasRenderingContext2D, card: CardInfo): TextLayout {
  ctx.font = KIND_FONT
  setLetterSpacing(ctx, KIND_LETTER_SPACING)
  const kindLines = card.kind ? wrap(ctx, card.kind.toUpperCase(), MAX_WIDTH, 2) : []
  setLetterSpacing(ctx, '0px')

  const kindHeight = kindLines.length
    ? (kindLines.length - 1) * KIND_LINE + Math.round(30 * CAP_FACTOR)
    : 0
  const kindSpace = kindLines.length ? kindHeight + KIND_GAP : 0
  const roomForTitle = BOTTOM - TEXT_TOP - kindSpace

  let titleSize = TITLE_SIZES[TITLE_SIZES.length - 1]
  let titleLines: string[] = []
  let titleLineHeight = Math.round(titleSize * TITLE_LINE_FACTOR)

  for (const size of TITLE_SIZES) {
    ctx.font = titleFont(size)
    const lines = wrap(ctx, card.title || 'Untitled', MAX_WIDTH, TITLE_MAX_LINES)
    const lineHeight = Math.round(size * TITLE_LINE_FACTOR)
    const height = (lines.length - 1) * lineHeight + Math.round(size * CAP_FACTOR)
    titleSize = size
    titleLines = lines
    titleLineHeight = lineHeight
    if (height <= roomForTitle) break
  }

  const firstTitleBaseline = BOTTOM - (titleLines.length - 1) * titleLineHeight
  const titleTop = firstTitleBaseline - Math.round(titleSize * CAP_FACTOR)
  const lastKindBaseline = titleTop - KIND_GAP

  return { titleLines, titleSize, titleLineHeight, firstTitleBaseline, titleTop, kindLines, lastKindBaseline }
}

function draw(ctx: CanvasRenderingContext2D, card: CardInfo, index: number, total: number, selected: boolean) {
  ctx.clearRect(0, 0, W, H)
  drawBody(ctx, selected)

  // HUD corner brackets.
  ctx.strokeStyle = CYAN
  ctx.lineWidth = 3
  drawCorner(ctx, 12, 12, 1, 1)
  drawCorner(ctx, W - 12, H - 12, -1, -1)

  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'

  // Position in the list.
  ctx.font = MONO_FONT
  ctx.fillStyle = selected ? CYAN : MUTED
  ctx.fillText(
    `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`,
    PAD,
    HEADER_BASELINE,
  )

  // What actually exists gets a badge, and only what exists.
  //  - LIVE is the one badge that leads somewhere from the card, so it is drawn as a filled button
  //    with an arrow, and on the selected card it spells out what a second click does.
  //  - SOURCE is a quiet label: the repository link lives in the details panel, not on the card.
  let chipEdge = W - PAD
  if (card.hasLive) {
    const live: ChipStyle = {
      label: selected ? 'OPEN LIVE ↗' : 'LIVE ↗',
      fill: selected ? CYAN : 'rgba(39, 232, 255, 0.9)',
      border: CYAN,
      ink: INK,
    }
    chipEdge = drawChip(ctx, live, chipEdge, HEADER_BASELINE) - 10
  }
  if (card.hasSource) {
    drawChip(
      ctx,
      {
        label: 'SOURCE',
        fill: 'transparent',
        border: 'rgba(159, 212, 255, 0.45)',
        ink: ICE,
      },
      chipEdge,
      HEADER_BASELINE,
    )
  }

  drawEmblemWell(ctx)

  const layout = layoutText(ctx, card)

  // The selected card gets a cyan rule under the title block, which reads at a glance from across
  // the stage without making the unselected cards dimmer than they should be.
  if (selected) {
    const rule = ctx.createLinearGradient(PAD, 0, W - PAD, 0)
    rule.addColorStop(0, CYAN)
    rule.addColorStop(0.7, 'rgba(39, 232, 255, 0.25)')
    rule.addColorStop(1, 'rgba(39, 232, 255, 0)')
    ctx.fillStyle = rule
    ctx.fillRect(PAD, H - 14, W - PAD * 2, 3)
  }

  // Kind, above the title.
  if (layout.kindLines.length) {
    ctx.font = KIND_FONT
    setLetterSpacing(ctx, KIND_LETTER_SPACING)
    ctx.fillStyle = CYAN
    const top = layout.lastKindBaseline - (layout.kindLines.length - 1) * KIND_LINE
    layout.kindLines.forEach((line, i) => ctx.fillText(line, PAD, top + i * KIND_LINE))
    setLetterSpacing(ctx, '0px')
  }

  // Title, up to three lines, smaller when it has to be.
  ctx.font = titleFont(layout.titleSize)
  ctx.fillStyle = selected ? '#ffffff' : TEXT
  ctx.shadowColor = 'rgba(2, 6, 12, 0.7)'
  ctx.shadowBlur = 8
  ctx.shadowOffsetY = 2
  layout.titleLines.forEach((line, i) =>
    ctx.fillText(line, PAD, layout.firstTitleBaseline + i * layout.titleLineHeight),
  )
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0
}

export interface CardTexture {
  texture: THREE.CanvasTexture
  /** Draws the card again, for example once the web fonts have finished loading. */
  redraw: () => void
  /** Marks this card as the selected one, redrawing only when the state actually changed. */
  setSelected: (selected: boolean) => void
}

/** One card face. The caller owns the texture and must dispose it. */
export function createCardTexture(card: CardInfo, index: number, total: number): CardTexture {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  let selected = false
  if (ctx) draw(ctx, card, index, total, selected)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8

  return {
    texture,
    redraw: () => {
      if (!ctx) return
      draw(ctx, card, index, total, selected)
      texture.needsUpdate = true
    },
    setSelected: (next: boolean) => {
      if (!ctx || next === selected) return
      selected = next
      draw(ctx, card, index, total, selected)
      texture.needsUpdate = true
    },
  }
}
