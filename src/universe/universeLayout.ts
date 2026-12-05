export type Vec3 = [number, number, number]

/** What a card shows. Both fields come straight from the published project. */
export interface CardInfo {
  title: string
  kind: string
  /** True when the project has a valid live address. Shown as a LIVE badge. */
  hasLive: boolean
  /** True when the project has a valid source address. Shown as a SOURCE badge. */
  hasSource: boolean
}

/** Size of one card in world units. The texture in cardTexture.ts uses the same proportions. */
export const CARD_W = 2.6
export const CARD_H = 1.82

/** Height of the card row. A little below the middle leaves room for the hub above. */
const BASE_Y = -0.35
/** Distance between the centres of neighbouring cards. A little more than the card width. */
const SPACING = 2.85
/** How far the outer cards sit behind the middle: depth = DEPTH_CURVE x (sideways distance)². */
const DEPTH_CURVE = 0.045
/** How much the outer cards turn toward the middle, in radians per unit of sideways distance. */
const TURN_PER_UNIT = 0.09
/** Above this many projects the cards use two rows. */
const SINGLE_ROW_MAX = 6
/** Vertical distance between the two rows, and how far the back row sits behind. */
const ROW_GAP = 2.2
const ROW_DEPTH = 0.9
/** Spreads tiny height differences evenly, so a single row does not look ruler-straight. */
const GOLDEN_ANGLE = 2.399963

export interface CardPlacement {
  position: Vec3
  /** Turn around the vertical axis, in radians. Negative turns a card on the right toward the middle. */
  rotY: number
}

/**
 * Where each of `count` cards stands. The order follows the project list,
 * and the result only depends on `count`.
 * Cards are spaced evenly from side to side, and the outer ones curve back and turn inward.
 */
export function getCardPlacements(count: number): CardPlacement[] {
  if (count <= 0) return []
  if (count === 1) return [{ position: [0, BASE_Y, 0], rotY: 0 }]

  const twoRows = count > SINGLE_ROW_MAX

  return Array.from({ length: count }, (_, i): CardPlacement => {
    const row = twoRows ? i % 2 : 0
    const col = twoRows ? Math.floor(i / 2) : i
    const inRow = twoRows ? (row === 0 ? Math.ceil(count / 2) : Math.floor(count / 2)) : count

    // The two rows are shifted half a spacing apart, so a back card peeks between two front cards.
    const shift = twoRows ? (row === 0 ? -SPACING / 4 : SPACING / 4) : 0
    const x = (col - (inRow - 1) / 2) * SPACING + shift
    const z = -DEPTH_CURVE * x * x - (row === 1 ? ROW_DEPTH : 0)
    const y = twoRows
      ? BASE_Y + (row === 0 ? ROW_GAP / 2 : -ROW_GAP / 2)
      : BASE_Y + Math.sin(i * GOLDEN_ANGLE) * 0.1

    return { position: [x, y, z], rotY: -x * TURN_PER_UNIT }
  })
}

/** Where the hub sits: above and behind the cards, so the links fan down to them. */
export function getHubPosition(count: number): Vec3 {
  return count > SINGLE_ROW_MAX ? [0, 2.75, -1.6] : [0, 2.05, -1.4]
}

/** Half the width of the whole arrangement in world units. The canvas scales the scene to fit it. */
export function getLayoutHalfWidth(placements: CardPlacement[]): number {
  let widest = 0
  for (const placement of placements) widest = Math.max(widest, Math.abs(placement.position[0]))
  return widest + CARD_W / 2 + 0.1
}