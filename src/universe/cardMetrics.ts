import { CARD_H, CARD_W } from './universeLayout'

/*
 * Shared measurements for one card face.
 *
 * cardTexture.ts draws the card in 2D and UniverseCanvas.ts floats the project's object in front
 * of it in 3D. Both read the numbers here, so the text and the object can never overlap.
 */

/** The card face is drawn at this width in pixels; the height follows the card's own proportions. */
export const TEXTURE_W = 640
export const TEXTURE_H = Math.round(TEXTURE_W * (CARD_H / CARD_W))
/** Pixels per world unit on the card face. */
export const PX_PER_UNIT = TEXTURE_W / CARD_W
/** The clear border around everything drawn on the card. */
export const TEXTURE_PAD = 36

/** Where a project's 3D object floats, in the card's own units (0 = the middle of the card). */
export const EMBLEM_CENTER_Y = 0.33
/** How far the object floats in front of the card face. */
export const EMBLEM_Z = 0.3
/** Scale of the object. Small enough that the text beside and below it stays clear. */
export const EMBLEM_SCALE = 0.64
/**
 * The half-height of the tallest object, in card units, used to keep the text out of its way.
 * The tallest shapes reach about 0.34 in their own units, which is 0.22 once scaled; the extra
 * hundredth of a card unit is breathing room.
 */
export const EMBLEM_HALF_HEIGHT = 0.25



/** Converts a height on the card (0 = middle, up is positive) to a pixel row from the top. */
export function cardYToTextureTop(worldY: number): number {
  return (CARD_H / 2 - worldY) * PX_PER_UNIT
}

/** The first pixel row the card's text may use: below the floating object, with a small gap. */
export const TEXT_TOP = Math.ceil(cardYToTextureTop(EMBLEM_CENTER_Y - EMBLEM_HALF_HEIGHT) + 14)
