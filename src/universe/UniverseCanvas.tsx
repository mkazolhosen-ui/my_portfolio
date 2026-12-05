import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { CARD_FONTS, createCardTexture } from './cardTexture'
import { EMBLEM_CENTER_Y, EMBLEM_SCALE, EMBLEM_Z } from './cardMetrics'
import type { ProjectIdentity } from './projectIdentity'
import { createShapeKit, type ShapeKit } from './projectShapes'
import { LOW_POWER } from './universeFlags'
import { FOCUS_DAMPING, FOCUS_PUSH, getFocusOffset } from './universeFocus'
import {
  CARD_H,
  CARD_W,
  getCardPlacements,
  getHubPosition,
  getLayoutHalfWidth,
  type CardInfo,
  type Vec3,
} from './universeLayout'
import { createQualityGovernor } from './universeQuality'
import { universeState, type QualityTier } from './universeState'

const CYAN = '#27e8ff'
const ICE = '#9fd4ff'
/** The tints a project can have, all inside the cyan and ice palette. Order matches `identity.tint`. */
const TINTS = [CYAN, ICE, '#6fa8ff']

const CAMERA_Z = 8
const FOV = 38
/** Half the visible height at the hub's distance, used to fit the scene into narrow frames. */
const HALF_HEIGHT = CAMERA_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2))
const SELECTED_SCALE = 1.12
const HOVER_SCALE = 1.06
/** How far the selected card steps toward the camera, so it clearly sits in front of its neighbours. */
const SELECTED_LIFT = 0.14
/**
 * Cards that are not selected fade to this opacity while another card is selected. Kept high: the
 * row stays readable, so a visitor can still browse and compare before picking.
 */
const DIMMED_OPACITY = 0.7
/** At the start of the scroll entrance the cards sit this fraction of the way out from the middle. */
const ENTRANCE_SPREAD_START = 0.35
/** At the start of the scroll entrance the whole scene is this far behind its final place. */
const ENTRANCE_PULLBACK = 1.2

/** How brightly a shape glows when idle, hovered and selected. */
const GLOW_IDLE = 0.18
const GLOW_HOVER = 0.55
const GLOW_SELECTED = 0.9

/** Starts quickly and settles gently. */
function easeOutCubic(p: number) {
  const q = 1 - Math.min(Math.max(p, 0), 1)
  return 1 - q * q * q
}

/**
 * The four corner brackets drawn around the selected card, in the card's own units.
 * One line-segments object, so marking the selection costs no extra draw call per corner.
 */
function createFocusFrame(width: number, height: number): THREE.BufferGeometry {
  const halfWidth = width / 2 + 0.06
  const halfHeight = height / 2 + 0.06
  const arm = 0.24
  const points: number[] = []
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    const x = sx * halfWidth
    const y = sy * halfHeight
    points.push(x, y, 0, x - sx * arm, y, 0)
    points.push(x, y, 0, x, y - sy * arm, 0)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points), 3))
  return geometry
}

/** Orientations of the thin orbit rings a project can have (first ring, second ring). */
const RING_ROTATIONS: [number, number, number][] = [
  [Math.PI / 2.2, 0.3, 0],
  [Math.PI / 3, -0.8, 0.4],
]

interface SceneProps {
  /** One identity per project, in list order (shape, tint, rings, tilt and spin). */
  identities: ProjectIdentity[]
  /** Title and kind per project, in list order. */
  cards: CardInfo[]
  /** Index of the selected project, or null. */
  selected: number | null
  /** True when the visitor prefers reduced motion: nothing moves on its own. */
  reducedMotion: boolean
  /** Called when a card is clicked or tapped. */
  onSelect: (index: number) => void
  /** Called when empty stage space is clicked or tapped. */
  onOverview: () => void
  /** Called when the mouse enters a card (its index) or leaves it (null). */
  onHover: (index: number | null) => void
}

/** The three materials of one project's shape. Each card has its own, so a shape can dim with its card. */
interface EmblemMaterials {
  body: THREE.MeshStandardMaterial
  edge: THREE.LineBasicMaterial
  ring: THREE.MeshBasicMaterial
}

function Scene({
  identities,
  cards,
  selected,
  reducedMotion,
  onSelect,
  onHover,
}: Omit<SceneProps, 'onOverview'>) {
  const invalidate = useThree((state) => state.invalidate)
  const root = useRef<THREE.Group>(null)
  const hub = useRef<THREE.LineSegments>(null)
  const nodes = useRef<(THREE.Group | null)[]>([])
  const spinners = useRef<(THREE.Group | null)[]>([])
  const [hovered, setHovered] = useState<number | null>(null)
  // Which card the mouse is over right now, kept in step with `hovered` but safe to read in handlers.
  const hoverRef = useRef<number | null>(null)

  const count = cards.length
  const placements = useMemo(() => getCardPlacements(count), [count])
  const halfWidth = useMemo(() => getLayoutHalfWidth(placements), [placements])
  const hubPosition = useMemo(() => getHubPosition(count), [count])

  // The text on each card is drawn once onto a small canvas and used as a texture.
  const cardTextures = useMemo(
    () => cards.map((card, i) => createCardTexture(card, i, cards.length)),
    [cards],
  )
  const faceMaterials = useMemo(
    () =>
      cardTextures.map(
        ({ texture }) =>
          new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            // Cards overlap in perspective; prevent farther faces from drawing over the front card.
            depthWrite: true,
            toneMapped: false,
          }),
      ),
    [cardTextures],
  )

  // Only the shapes that projects actually use are built, and each is shared by all projects using it.
  const kits = useMemo(() => {
    const map = new Map<number, ShapeKit>()
    for (const identity of identities) {
      if (!map.has(identity.shape)) map.set(identity.shape, createShapeKit(identity.shape))
    }
    return map
  }, [identities])

  const emblems = useMemo(
    (): EmblemMaterials[] =>
      identities.map((identity) => {
        const color = TINTS[identity.tint] ?? CYAN
        return {
          body: new THREE.MeshStandardMaterial({
            color: '#dff3ff',
            metalness: 0.3,
            roughness: 0.4,
            flatShading: true,
            emissive: color,
            emissiveIntensity: GLOW_IDLE,
            transparent: true,
          }),
          edge: new THREE.LineBasicMaterial({
            color,
            transparent: true,
            opacity: 0.9,
            toneMapped: false,
          }),
          ring: new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.55,
            toneMapped: false,
          }),
        }
      }),
    [identities],
  )

  const planeGeometry = useMemo(() => new THREE.PlaneGeometry(CARD_W, CARD_H), [])
  const edgeGeometry = useMemo(() => new THREE.EdgesGeometry(planeGeometry), [planeGeometry])
  // A slightly larger plane behind a card, drawn only for the hovered or selected one.
  const glowGeometry = useMemo(() => new THREE.PlaneGeometry(CARD_W * 1.12, CARD_H * 1.18), [])
  const ringGeometry = useMemo(() => new THREE.TorusGeometry(0.55, 0.008, 6, 72), [])
  // Corner brackets drawn around the selected card. Built once; selecting only changes who shows them.
  const focusGeometry = useMemo(() => createFocusFrame(CARD_W, CARD_H), [])
  const focusMaterial = useMemo(
    () =>
      new THREE.LineBasicMaterial({ color: CYAN, transparent: true, opacity: 0.85, toneMapped: false }),
    [],
  )
  const hubGeometry = useMemo(() => new THREE.OctahedronGeometry(0.5, 0), [])
  const hubEdges = useMemo(() => new THREE.EdgesGeometry(hubGeometry), [hubGeometry])

  // The links from the hub to the cards, drawn as one object and updated every frame.
  const linkGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3))
    return geometry
  }, [count])

  const edgeIdle = useMemo(
    () =>
      TINTS.map(
        (color) =>
          new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55, toneMapped: false }),
      ),
    [],
  )
  const edgeActive = useMemo(
    () => new THREE.LineBasicMaterial({ color: CYAN, transparent: true, opacity: 1, toneMapped: false }),
    [],
  )
  const glowMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: CYAN,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  )
  const linkMaterial = useMemo(
    () =>
      new THREE.LineBasicMaterial({ color: ICE, transparent: true, opacity: 0.3, toneMapped: false }),
    [],
  )

  // The page fonts may still be loading when the cards are first drawn, so draw again once they are ready.
  useEffect(() => {
    let alive = true
    if (!document.fonts) return
    Promise.all(CARD_FONTS.map((font) => document.fonts.load(font)))
      .catch(() => undefined)
      .then(() => {
        if (!alive) return
        cardTextures.forEach((entry) => entry.redraw())
        invalidate()
      })
    return () => {
      alive = false
    }
  }, [cardTextures, invalidate])

  // Free GPU memory when the stage goes away (for example when the window gets narrow).
  useEffect(() => {
    return () => cardTextures.forEach((entry) => entry.texture.dispose())
  }, [cardTextures])
  useEffect(() => {
    return () => faceMaterials.forEach((material) => material.dispose())
  }, [faceMaterials])
  useEffect(() => {
    return () => {
      kits.forEach((kit) => {
        kit.parts.forEach((piece) => {
          piece.geometry.dispose()
          piece.edges.dispose()
        })
      })
    }
  }, [kits])
  useEffect(() => {
    return () => {
      emblems.forEach((entry) => {
        entry.body.dispose()
        entry.edge.dispose()
        entry.ring.dispose()
      })
    }
  }, [emblems])
  useEffect(() => {
    return () => {
      planeGeometry.dispose()
      edgeGeometry.dispose()
      glowGeometry.dispose()
      ringGeometry.dispose()
      focusGeometry.dispose()
      focusMaterial.dispose()
      hubGeometry.dispose()
      hubEdges.dispose()
      edgeIdle.forEach((material) => material.dispose())
      edgeActive.dispose()
      glowMaterial.dispose()
      linkMaterial.dispose()
    }
  }, [
    planeGeometry,
    edgeGeometry,
    glowGeometry,
    ringGeometry,
    focusGeometry,
    focusMaterial,
    hubGeometry,
    hubEdges,
    edgeIdle,
    edgeActive,
    glowMaterial,
    linkMaterial,
  ])
  useEffect(() => {
    return () => linkGeometry.dispose()
  }, [linkGeometry])

  // The selected card says so on its own face (a larger, brighter badge and a cyan rule), so the
  // two faces that changed are redrawn. One or two small canvases per selection, nothing per frame.
  useEffect(() => {
    cardTextures.forEach((entry, i) => entry.setSelected(i === selected))
    invalidate()
  }, [cardTextures, selected, invalidate])

  // With reduced motion the canvas only draws on request, so ask for a frame on every change.
  useEffect(() => {
    invalidate()
  }, [selected, hovered, identities, cards, invalidate])

  function handleOver(event: ThreeEvent<PointerEvent>, index: number) {
    event.stopPropagation()
    // Fingers do not hover: a tap selects instead.
    if (event.nativeEvent.pointerType === 'touch') return
    hoverRef.current = index
    setHovered(index)
    onHover(index)
  }

  function handleOut(index: number) {
    // Ignore a late "out" from a card the mouse has already left for another one.
    if (hoverRef.current !== index) return
    hoverRef.current = null
    setHovered(null)
    onHover(null)
  }

  function handleClick(event: ThreeEvent<MouseEvent>, index: number) {
    event.stopPropagation()
    onSelect(index)
  }

  useFrame((state, delta) => {
    const group = root.current
    if (!group) return
    const d = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const { damp } = THREE.MathUtils

    // Keep the whole arrangement inside the frame, even when the frame is narrow.
    const aspect = state.size.width / Math.max(state.size.height, 1)
    const fit = Math.min(1, (aspect * HALF_HEIGHT) / halfWidth)
    group.scale.setScalar(fit)

    // Scroll entrance (1 = fully in place; always 1 with reduced motion).
    const entrance = reducedMotion ? 1 : easeOutCubic(universeState.entrance)
    const spread = ENTRANCE_SPREAD_START + (1 - ENTRANCE_SPREAD_START) * entrance
    const pullback = (1 - entrance) * ENTRANCE_PULLBACK

    // Camera focus: bring the selected card toward the camera (no travel with reduced motion).
    const focusNode: Vec3 | undefined =
      selected !== null && !reducedMotion ? placements[selected]?.position : undefined
    const [fx, fy, fz] = focusNode ? getFocusOffset(focusNode, fit) : [0, 0, 0]
    if (reducedMotion) {
      group.position.set(0, 0, 0)
    } else {
      group.position.x = damp(group.position.x, fx, FOCUS_DAMPING, d)
      group.position.y = damp(group.position.y, fy, FOCUS_DAMPING, d)
      group.position.z = damp(group.position.z, fz - pullback, FOCUS_DAMPING, d)
    }

    if (!reducedMotion) {
      // The gentle sway fades out as the scene moves in, so the focused card stays centred.
      const sway = 1 - Math.min(1, Math.abs(group.position.z + pullback) / FOCUS_PUSH)
      group.rotation.y = Math.sin(t * 0.25) * 0.06 * sway
      if (hub.current) {
        hub.current.rotation.y += d * 0.4
        hub.current.rotation.x += d * 0.15
      }
    }
    hub.current?.scale.setScalar(0.5 + 0.5 * entrance)

    const linkPositions = linkGeometry.getAttribute('position') as THREE.BufferAttribute

    nodes.current.forEach((node, i) => {
      const place = placements[i]
      if (!node || !place) return
      const isSelected = selected === i
      const scaleTarget =
        (isSelected ? SELECTED_SCALE : hovered === i ? HOVER_SCALE : 1) * (0.6 + 0.4 * entrance)
      const turnTarget = isSelected ? 0 : place.rotY
      const opacityTarget = selected === null || isSelected ? 1 : DIMMED_OPACITY
      const glowTarget = isSelected ? GLOW_SELECTED : hovered === i ? GLOW_HOVER : GLOW_IDLE
      const [bx, by, bz] = place.position
      const face = faceMaterials[i]
      const emblem = emblems[i]

      if (reducedMotion) {
        node.scale.setScalar(scaleTarget)
        node.position.set(bx, by, bz + (isSelected ? SELECTED_LIFT : 0))
        node.rotation.y = turnTarget
        if (face) face.opacity = opacityTarget
        if (emblem) {
          emblem.body.opacity = opacityTarget
          emblem.body.emissiveIntensity = glowTarget
          emblem.edge.opacity = 0.9 * opacityTarget
          emblem.ring.opacity = 0.55 * opacityTarget
        }
      } else {
        node.scale.setScalar(damp(node.scale.x, scaleTarget, 6, d))
        node.position.set(
          bx * spread,
          by * spread + Math.sin(t * 0.8 + i * 1.7) * 0.05,
          bz * spread + (isSelected ? SELECTED_LIFT : 0),
        )
        node.rotation.y = damp(node.rotation.y, turnTarget, 6, d)
        if (face) face.opacity = damp(face.opacity, opacityTarget, 6, d)
        if (emblem) {
          emblem.body.opacity = damp(emblem.body.opacity, opacityTarget, 6, d)
          emblem.body.emissiveIntensity = damp(emblem.body.emissiveIntensity, glowTarget, 6, d)
          emblem.edge.opacity = damp(emblem.edge.opacity, 0.9 * opacityTarget, 6, d)
          emblem.ring.opacity = damp(emblem.ring.opacity, 0.55 * opacityTarget, 6, d)
        }
        // Each shape turns slowly at its own speed (still with reduced motion).
        const identity = identities[i]
        const spinner = spinners.current[i]
        if (spinner && identity) spinner.rotation.y += identity.spin * d
      }

      // One link per card: from the hub to the middle of the card's top edge.
      linkPositions.setXYZ(i * 2, hubPosition[0], hubPosition[1], hubPosition[2])
      linkPositions.setXYZ(
        i * 2 + 1,
        node.position.x,
        node.position.y + (CARD_H / 2) * node.scale.y,
        node.position.z,
      )
    })
    linkPositions.needsUpdate = true
  })

  return (
    <>
      <ambientLight intensity={0.4} />
      <pointLight position={[4, 3, 5]} color={CYAN} intensity={60} distance={25} />
      <pointLight position={[-5, -2, 4]} color={ICE} intensity={40} distance={25} />

      <group ref={root}>
        <lineSegments
          ref={hub}
          geometry={hubEdges}
          material={edgeIdle[0]}
          position={hubPosition}
        />
        <lineSegments geometry={linkGeometry} material={linkMaterial} frustumCulled={false} />

        {placements.map((place, i) => {
          const identity = identities[i]
          const kit = identity ? kits.get(identity.shape) : undefined
          const emblem = emblems[i]
          const isSelected = selected === i
          const active = isSelected || hovered === i
          return (
            <group
              key={`${i}-${identity?.key ?? i}`}
              ref={(el) => {
                nodes.current[i] = el
              }}
              position={place.position}
              rotation={[0, place.rotY, 0]}
              onPointerOver={(event) => handleOver(event, i)}
              onPointerOut={() => handleOut(i)}
              onClick={(event) => handleClick(event, i)}
            >
              {active && (
                <mesh geometry={glowGeometry} material={glowMaterial} position={[0, 0, -0.02]} />
              )}
              <mesh geometry={planeGeometry} material={faceMaterials[i]} />
              <lineSegments
                geometry={edgeGeometry}
                material={active ? edgeActive : edgeIdle[identity?.tint ?? 0]}
              />

              {/* Corner brackets, so the chosen card is unmistakable at a glance. */}
              {isSelected && (
                <lineSegments
                  geometry={focusGeometry}
                  material={focusMaterial}
                  position={[0, 0, 0.012]}
                />
              )}

              {/* The project's own object, floating in the clear area above the text. */}
              {identity && kit && emblem && (
                <group position={[0, EMBLEM_CENTER_Y, EMBLEM_Z]} scale={EMBLEM_SCALE}>
                  <group
                    ref={(el) => {
                      spinners.current[i] = el
                    }}
                    rotation={[identity.tiltX, identity.tiltY, 0]}
                  >
                    {kit.parts.map((piece, pieceIndex) => (
                      <group key={pieceIndex} position={piece.position} rotation={piece.rotation}>
                        <mesh geometry={piece.geometry} material={emblem.body} />
                        <lineSegments geometry={piece.edges} material={emblem.edge} scale={1.004} />
                      </group>
                    ))}
                    {RING_ROTATIONS.slice(0, identity.rings).map((rotation, r) => (
                      <mesh
                        key={r}
                        geometry={ringGeometry}
                        material={emblem.ring}
                        rotation={rotation}
                      />
                    ))}
                  </group>
                </group>
              )}
            </group>
          )
        })}
      </group>
    </>
  )
}

interface UniverseCanvasProps extends SceneProps {
  /** False while the stage is off screen: the canvas stops drawing and costs nothing. */
  active: boolean
  /** Called when the stage lowers its own quality because frames are consistently slow. */
  onQuality: (tier: QualityTier) => void
}

/** Feeds every drawn frame to the quality governor, which decides when to hold back. */
function QualityMonitor({
  governor,
  onTier,
}: {
  governor: ReturnType<typeof createQualityGovernor>
  onTier: (tier: QualityTier) => void
}) {
  useFrame((state, delta) => {
    const next = governor.update(state.clock.elapsedTime, delta, state.viewport.dpr > 1)
    if (next !== null) onTier(next)
  })
  return null
}

const START_TIER: QualityTier = LOW_POWER ? 2 : 0

/** The 3D stage. Loaded lazily, and only drawn while it is on screen. */
export default function UniverseCanvas({
  identities,
  cards,
  selected,
  reducedMotion,
  active,
  onSelect,
  onOverview,
  onHover,
  onQuality,
}: UniverseCanvasProps) {
  const [tier, setTier] = useState<QualityTier>(START_TIER)
  const governor = useMemo(() => createQualityGovernor(START_TIER), [])
  // Calm mode behaves like reduced motion: still, instant changes, and it only draws when needed.
  const still = reducedMotion || tier >= 2

  function lowerQuality(next: QualityTier) {
    setTier(next)
    onQuality(next)
  }

  return (
    <Canvas
      frameloop={still ? 'demand' : active ? 'always' : 'never'}
      camera={{ position: [0, 0.5, CAMERA_Z], fov: FOV, near: 0.1, far: 40 }}
      dpr={tier >= 1 ? 1 : [1, 1.5]}
      gl={{ antialias: true, alpha: true, powerPreference: 'default' }}
      onPointerMissed={onOverview}
    >
      <Scene
        identities={identities}
        cards={cards}
        selected={selected}
        reducedMotion={still}
        onSelect={onSelect}
        onHover={onHover}
      />
      <QualityMonitor governor={governor} onTier={lowerQuality} />
    </Canvas>
  )
}
