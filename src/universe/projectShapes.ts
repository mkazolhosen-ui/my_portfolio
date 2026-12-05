import * as THREE from 'three'
import { ARCHETYPE_COUNT } from './projectArchetype'
import { GENERIC_SHAPE_COUNT, SHAPE_COUNT } from './projectIdentity'
import type { Vec3 } from './universeLayout'

/*
 * The object that floats on a project's card.
 *
 * There are two families, in one list:
 *  - decorative shapes (indices 0 to GENERIC_SHAPE_COUNT - 1): simple solids, used when a project's
 *    own words name no subject. They only have to look good next to each other.
 *  - subject shapes (the rest): small compositions that stand for what the project says it is — a
 *    play prism for a game, a shield for security work, a chart for data, and so on. They are built
 *    from a handful of boxes and prisms so the scene stays cheap, and each is sized to roughly the
 *    same height as the others so no card looks emptier than its neighbours.
 *
 * The subject shapes are listed in the same order as ARCHETYPE_SHAPE in projectArchetype.ts.
 */

/** One piece of an object: a solid and its outline, plus where the piece sits inside the object. */
export interface ShapePart {
  geometry: THREE.BufferGeometry
  edges: THREE.BufferGeometry
  position?: Vec3
  rotation?: Vec3
}

/** One complete object. Shared by every project that uses it. */
export interface ShapeKit {
  parts: ShapePart[]
}

/** Faces that meet at a sharper angle than this get an outline. Keeps round shapes from turning into wire. */
const OUTLINE_THRESHOLD = 24

function part(geometry: THREE.BufferGeometry, position?: Vec3, rotation?: Vec3): ShapePart {
  return {
    geometry,
    edges: new THREE.EdgesGeometry(geometry, OUTLINE_THRESHOLD),
    position,
    rotation,
  }
}

/** A box used as a bar, a plate or an arm. Most of the compositions are made of these. */
function bar(width: number, height: number, depth: number): THREE.BoxGeometry {
  return new THREE.BoxGeometry(width, height, depth)
}

/*
 * Decorative solids. Low polygon counts on purpose: the whole stage should cost almost nothing.
 * Sizes are tuned so every shape looks about equally big next to the others.
 */
const GENERIC: (() => ShapePart[])[] = [
  () => [part(new THREE.IcosahedronGeometry(0.34, 1))],
  () => [part(new THREE.OctahedronGeometry(0.42, 0))],
  () => [part(new THREE.DodecahedronGeometry(0.36, 0))],
  () => [part(bar(0.46, 0.46, 0.46))],
  () => [part(new THREE.TetrahedronGeometry(0.46, 0))],
  () => [part(new THREE.TorusGeometry(0.28, 0.1, 10, 24))],
  () => [part(new THREE.CylinderGeometry(0.3, 0.3, 0.52, 6))],
  () => [part(new THREE.TorusKnotGeometry(0.22, 0.07, 56, 8, 2, 3))],
  () => [part(new THREE.ConeGeometry(0.32, 0.6, 4))],
  () => [part(new THREE.CapsuleGeometry(0.16, 0.3, 2, 8))],
  () => [part(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 16))],
  () => [part(new THREE.TorusGeometry(0.3, 0.09, 6, 3))],
  () => [part(new THREE.TorusKnotGeometry(0.2, 0.06, 72, 8, 3, 4))],
  () => [part(bar(0.28, 0.28, 0.62))],
]
/*
 * Subject shapes, in the order of ARCHETYPE_SHAPE (projectArchetype.ts).
 * Every one of them stays inside a radius of about 0.34 so they all sit on the card at the same
 * size — the text below them is laid out from that measurement (see cardMetrics.ts).
 */

/** A play prism in a thin ring: interactive play. */
function gameShape(): ShapePart[] {
  const triangle = new THREE.Shape()
  triangle.moveTo(0.28, 0)
  triangle.lineTo(-0.17, 0.24)
  triangle.lineTo(-0.17, -0.24)
  triangle.closePath()
  const prism = new THREE.ExtrudeGeometry(triangle, { depth: 0.14, bevelEnabled: false })
  prism.translate(0, 0, -0.07)
  return [
    part(prism),
    part(new THREE.TorusGeometry(0.33, 0.012, 4, 40)),
  ]
}

/** A shield plate with a band across it: security work. */
function securityShape(): ShapePart[] {
  const outline = new THREE.Shape()
  outline.moveTo(0, 0.34)
  outline.lineTo(0.26, 0.22)
  outline.lineTo(0.26, 0.02)
  outline.lineTo(0.17, -0.2)
  outline.lineTo(0, -0.34)
  outline.lineTo(-0.17, -0.2)
  outline.lineTo(-0.26, 0.02)
  outline.lineTo(-0.26, 0.22)
  outline.closePath()
  const shield = new THREE.ExtrudeGeometry(outline, { depth: 0.12, bevelEnabled: false })
  shield.translate(0, 0, -0.06)
  return [part(shield), part(bar(0.3, 0.032, 0.02), [0, 0.03, 0.068])]
}

/** Three bars on a baseline: data work. */
function dataShape(): ShapePart[] {
  const heights = [0.22, 0.34, 0.27]
  const base = -0.26
  const bars = heights.map((height, i) =>
    part(bar(0.12, height, 0.12), [-0.18 + i * 0.18, base + height / 2, 0]),
  )
  return [...bars, part(bar(0.62, 0.03, 0.12), [0, base - 0.015, 0])]
}

/** A pair of angle brackets: code and tooling. */
function codeShape(): ShapePart[] {
  const armLength = 0.34
  const angle = 0.86
  const half = armLength / 2

  function bracket(pointX: number, open: 1 | -1): ShapePart[] {
    const midX = pointX + open * Math.cos(angle) * half
    const midY = Math.sin(angle) * half
    return [
      part(bar(armLength, 0.055, 0.055), [midX, midY, 0], [0, 0, open * angle]),
      part(bar(armLength, 0.055, 0.055), [midX, -midY, 0], [0, 0, -open * angle]),
    ]
  }

  return [...bracket(-0.24, 1), ...bracket(0.24, -1)]
}

/** A window with a title bar and two lines of content: something built for the web. */
function browserShape(): ShapePart[] {
  const dot = () => new THREE.CylinderGeometry(0.022, 0.022, 0.06, 8)
  return [
    part(bar(0.64, 0.13, 0.06), [0, 0.195, 0]),
    part(dot(), [-0.24, 0.195, 0], [Math.PI / 2, 0, 0]),
    part(dot(), [-0.17, 0.195, 0], [Math.PI / 2, 0, 0]),
    part(dot(), [-0.1, 0.195, 0], [Math.PI / 2, 0, 0]),
    part(bar(0.03, 0.39, 0.06), [-0.305, -0.065, 0]),
    part(bar(0.03, 0.39, 0.06), [0.305, -0.065, 0]),
    part(bar(0.64, 0.03, 0.06), [0, -0.245, 0]),
    part(bar(0.34, 0.035, 0.03), [-0.06, 0.05, 0]),
    part(bar(0.24, 0.035, 0.03), [-0.11, -0.04, 0]),
  ]
}

/** A handset with a screen: something made for a phone. */
function deviceShape(): ShapePart[] {
  return [
    part(bar(0.34, 0.62, 0.06)),
    part(bar(0.27, 0.46, 0.02), [0, 0.02, 0.04]),
    part(bar(0.1, 0.02, 0.02), [0, -0.25, 0.04]),
    part(bar(0.09, 0.015, 0.02), [0, 0.28, 0.04]),
  ]
}

/** A core with three linked nodes: networked or server-side work. */
function networkShape(): ShapePart[] {
  const radius = 0.28
  const parts: ShapePart[] = [part(new THREE.IcosahedronGeometry(0.11, 0))]
  for (const degrees of [90, 210, 330]) {
    const angle = THREE.MathUtils.degToRad(degrees)
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    parts.push(part(new THREE.SphereGeometry(0.055, 10, 8), [x, y, 0]))
    parts.push(
      part(
        bar(radius, 0.016, 0.016),
        [Math.cos(angle) * radius * 0.5, Math.sin(angle) * radius * 0.5, 0],
        [0, 0, angle],
      ),
    )
  }
  return parts
}

/** A stack of records: notes, write-ups and step-by-step learning. */
function stepsShape(): ShapePart[] {
  const plates: [number, number, number][] = [
    [-0.04, -0.19, 0.06],
    [0.03, 0, -0.05],
    [-0.02, 0.19, 0.03],
  ]
  return plates.map(([x, y, turn]) => part(bar(0.46, 0.075, 0.28), [x, y, 0], [0, 0, turn]))
}

const SUBJECT: (() => ShapePart[])[] = [
  gameShape,
  securityShape,
  dataShape,
  codeShape,
  browserShape,
  deviceShape,
  networkShape,
  stepsShape,
]

const BUILDERS = [...GENERIC, ...SUBJECT]

if (GENERIC.length !== GENERIC_SHAPE_COUNT || SUBJECT.length !== ARCHETYPE_COUNT) {
  throw new Error('projectShapes.ts and the shape counts in projectIdentity.ts disagree.')
}
if (BUILDERS.length !== SHAPE_COUNT) {
  throw new Error('projectShapes.ts and SHAPE_COUNT in projectIdentity.ts disagree.')
}

/** Builds one object. The caller owns it and must dispose every part. */
export function createShapeKit(shape: number): ShapeKit {
  const index = ((shape % BUILDERS.length) + BUILDERS.length) % BUILDERS.length
  return { parts: BUILDERS[index]() }
}
