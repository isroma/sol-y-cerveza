import type { Bridge } from './bridgeMesh.ts'
import { mercatorX, mercatorY, type PrismFrame } from './prismGeometry.ts'

/**
 * The four Guadiana bridges as smooth triangle meshes, built from the
 * measurements in bridge-mesh.json (pipeline bridges.py): one continuous deck
 * easing into the street at both ends, with parapets, on each bridge's own
 * structure. Positions are along the bridge, across it and up, in metres, and
 * written in the prisms' frame (x east, y south).
 */

type Vec3 = [number, number, number]
/** Along the bridge, across it, up. */
type Local = Vec3

/** Which colour a surface takes (bridgeLayer.ts). */
export const TONE = { side: 0, rail: 1, pylon: 2, cable: 3 } as const

/** x, y, z, normal x, y, z, tone, alpha. */
export const SOLID_FLOATS = 8
/** x, y, z, alpha, metres along, then metres to each of two roads and two paths. */
export const DECK_FLOATS = 9
/** The distance to a street that isn't there. */
const NO_STREET = 1000

const STEP_M = 2.5
const PARAPET_M = 1
const PARAPET_WIDE_M = 0.45

export type BridgeArrays = {
  solid: Float32Array
  deck: Float32Array
  /** Every solid triangle's corners (x, y, z), without the fading ends, for the shadows. */
  shadow: Float32Array
}

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

/** The deck's top at `d` metres along: flat, easing down to 0 at both ends. */
export function deckHeight(bridge: Bridge, d: number): number {
  const { length, ramps, extend } = bridge
  return (
    bridge.height *
    smooth(
      Math.min((d + extend[0]) / ramps[0], (length + extend[1] - d) / ramps[1]),
    )
  )
}

/** 0 at the very ends and 1 a few metres in, so the deck melts into the street. */
export function deckAlpha(bridge: Bridge, d: number): number {
  const over = (extend: number) => Math.min(14, Math.max(9, extend - 8))
  const [e0, e1] = bridge.extend
  const t = Math.min((d + e0) / over(e0), (bridge.length + e1 - d) / over(e1))
  return Math.min(1, Math.max(0, t))
}

/** A street's distance from the centre line at `d`, holding its last one past its ends. */
export function streetOffset(
  line: readonly (readonly [number, number])[],
  d: number,
): number {
  const next = line.findIndex((point) => point[0] >= d)
  const b = line[next] ?? line.at(-1)
  const a = line[next - 1] ?? b
  if (!a || !b) return NO_STREET
  if (b[0] <= d || a[0] >= b[0]) return b[1]
  return a[1] + ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0])
}

/** Collects a bridge's triangles. */
class Mesh {
  readonly solid: number[] = []
  readonly deck: number[] = []
  readonly bridge: Bridge
  private readonly origin: [number, number]

  constructor(bridge: Bridge, frame: PrismFrame) {
    this.bridge = bridge
    this.origin = [
      (mercatorX(bridge.origin[0]) - frame.origin[0]) * frame.metresPerUnit,
      (mercatorY(bridge.origin[1]) - frame.origin[1]) * frame.metresPerUnit,
    ]
  }

  /** A direction along, across and up, in the frame. */
  private turn([d, off, z]: Local): Vec3 {
    const [ux, uy] = this.bridge.along
    return [ux * d - uy * off, uy * d + ux * off, z]
  }

  place(point: Local): Vec3 {
    const [x, y, z] = this.turn(point)
    return [this.origin[0] + x, this.origin[1] + y, z]
  }

  /** The deck's top `d` metres along. */
  top(d: number): number {
    return deckHeight(this.bridge, d)
  }

  vertex([d, off, z]: Local, normal: Local, tone: number) {
    this.solid.push(
      // A slanted leg's foot would dip a little under the ground.
      ...this.place([d, off, Math.max(0, z)]),
      ...this.turn(normal),
      tone,
      deckAlpha(this.bridge, d),
    )
  }

  /** Four corners in order; one normal for all of them, or one each. */
  quad(corners: readonly Local[], normals: readonly Local[], tone: number) {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const corner = corners[i]
      const normal = normals[i] ?? normals[0]
      if (corner && normal) this.vertex(corner, normal, tone)
    }
  }
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

type Tube = {
  from: Local
  to: Local
  /** Across and along the bridge, at each end. */
  size: [number, number]
  sizeTo?: [number, number]
  tone: number
  sides?: number
  /** 1 draws an ellipse, towards 0 a rectangle with ever tighter corners. */
  round?: number
}

/** A pillar, leg or cable: a rounded section swept from one point to another, capped. */
function tube(mesh: Mesh, shape: Tube) {
  const { from, to, size, sizeTo = size, tone, sides = 16, round = 0.6 } = shape
  const axis = unit(sub(to, from))
  const sideways = cross(axis, [1, 0, 0])
  const across: Vec3 =
    Math.hypot(...sideways) < 0.05 ? [0, 1, 0] : unit(sideways)
  const along = cross(across, axis)
  const mix = (x: number, y: number): Vec3 => [
    across[0] * x + along[0] * y,
    across[1] * x + along[1] * y,
    across[2] * x + along[2] * y,
  ]
  const bend = (v: number, power: number) => Math.sign(v) * Math.abs(v) ** power
  const rim = (end: Local, wide: [number, number], angle: number): Vec3 => {
    const o = mix(
      (bend(Math.cos(angle), round) * wide[0]) / 2,
      (bend(Math.sin(angle), round) * wide[1]) / 2,
    )
    return [end[0] + o[0], end[1] + o[1], end[2] + o[2]]
  }
  const normal = (angle: number) =>
    unit(
      mix(bend(Math.cos(angle), 2 - round), bend(Math.sin(angle), 2 - round)),
    )
  for (let i = 0; i < sides; i++) {
    const [a, b] = [i, i + 1].map((k) => ((k + 0.5) / sides) * 2 * Math.PI)
    if (a === undefined || b === undefined) continue
    const [topA, topB] = [rim(to, sizeTo, a), rim(to, sizeTo, b)]
    mesh.quad(
      [rim(from, size, a), rim(from, size, b), topB, topA],
      [normal(a), normal(b), normal(b), normal(a)],
      tone,
    )
    for (const corner of [to, topA, topB]) mesh.vertex(corner, axis, tone)
  }
}

/** How each bridge's deck is cut: its thickness `d` metres along, and how far its underside is set in. */
type Section = { depth: (d: number) => number; inset: number }

const SPANS_AUTONOMIA = 6

/** Puente de la Autonomía's girders: deeper over the piers. */
function girders(bridge: Bridge): Section {
  const span = bridge.length / SPANS_AUTONOMIA
  const depth = (d: number) => {
    const pier = Math.round(d / span)
    if (pier < 1 || pier >= SPANS_AUTONOMIA) return 1.6
    return 1.6 + 2.4 * smooth(1 - Math.abs(d - pier * span) / 14)
  }
  return { depth, inset: 1.2 }
}

function sectionOf(bridge: Bridge): Section {
  switch (bridge.kind) {
    case 'palmas':
      return { depth: () => 1.3, inset: 0 }
    case 'universidad':
      return { depth: () => 1, inset: 0.6 }
    case 'autonomia':
      return girders(bridge)
    case 'real':
      return { depth: () => 1.8, inset: 3.4 }
  }
}

/** The stations along a stretch, every STEP_M or less. */
function stations(from: number, to: number, step = STEP_M): number[] {
  const n = Math.max(1, Math.ceil((to - from) / step))
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n)
}

/** Each two neighbours of `values`. */
const pairs = (values: readonly number[]): [number, number][] =>
  values.slice(1).map((b, i) => [values[i] ?? b, b])

/** The deck's body: parapets, sides and underside. */
function deckBody(mesh: Mesh, section: Section) {
  const { bridge } = mesh
  const w = bridge.width / 2
  const inner = w - PARAPET_WIDE_M
  // Across the deck: two points (metres off, over the deck's top) and the normal (across, up).
  type Strip = [number, number, number, number, number, number]
  const strips = (d: number): Strip[] => {
    const deep = section.depth(d)
    const lip = Math.min(0.9, deep)
    const slope = unit([0, deep - lip + 0.01, -section.inset])
    return [-1, 1]
      .flatMap((s): Strip[] => [
        [s * inner, 0, s * inner, PARAPET_M, -s, 0],
        [s * inner, PARAPET_M, s * w, PARAPET_M, 0, 1],
        [s * w, PARAPET_M, s * w, -lip, s, 0],
        [s * w, -lip, s * (w - section.inset), -deep, s * slope[1], slope[2]],
      ])
      .concat([[section.inset - w, -deep, w - section.inset, -deep, 0, -1]])
  }
  const point = (d: number, off: number, z: number): Local => [
    d,
    off,
    Math.max(0, mesh.top(d) + z),
  ]
  const ends = [-bridge.extend[0], bridge.length + bridge.extend[1]] as const
  for (const [a, b] of pairs(stations(...ends))) {
    const far = strips(b)
    strips(a).forEach(([o0, z0, o1, z1, across, up], i) => {
      const [p0, q0, p1, q1] = far[i] ?? [o0, z0, o1, z1]
      mesh.quad(
        [
          point(a, o0, z0),
          point(a, o1, z1),
          point(b, p1, q1),
          point(b, p0, q0),
        ],
        [[0, across, up]],
        i < 8 && i % 4 < 2 ? TONE.rail : TONE.side,
      )
    })
  }
}

/** The deck's top, which the streets are painted on. */
function deckTop(mesh: Mesh) {
  const { bridge, deck } = mesh
  const w = bridge.width / 2 - PARAPET_WIDE_M
  const lines = (path: boolean) => {
    const found = bridge.streets
      .filter((street) => (street.class === 'path') === path)
      .map((street) => street.line)
    return [found[0], found[1]]
  }
  const streets = [...lines(false), ...lines(true)]
  const vertex = (d: number, off: number) => {
    // A hair over the street, so it never flickers with the ground's shadows.
    const z = Math.max(0.02, mesh.top(d))
    deck.push(...mesh.place([d, off, z]), deckAlpha(bridge, d), d)
    for (const line of streets)
      deck.push(line ? off - streetOffset(line, d) : NO_STREET)
  }
  const ends = [-bridge.extend[0], bridge.length + bridge.extend[1]] as const
  for (const [a, b] of pairs(stations(...ends))) {
    vertex(a, -w)
    vertex(a, w)
    vertex(b, w)
    vertex(a, -w)
    vertex(b, w)
    vertex(b, -w)
  }
}

const ARCHES_PALMAS = 32
const PIER_HALF_M = 1.8
const CUTWATER_M = 1.6

/** A pier of Puente de Palmas: a wall with a pointed cutwater, capped, on each side. */
function palmasPier(mesh: Mesh, d: number, top: number) {
  const w = mesh.bridge.width / 2
  const [a, b] = [d - PIER_HALF_M, d + PIER_HALF_M]
  for (const [end, facing] of [
    [a, -1],
    [b, 1],
  ] as const)
    mesh.quad(
      [
        [end, -w, 0],
        [end, w, 0],
        [end, w, top],
        [end, -w, top],
      ],
      [[facing, 0, 0]],
      TONE.side,
    )
  const shoulder = top * 0.72
  const tip = CUTWATER_M
  for (const s of [-1, 1]) {
    const nose: Local = [d, s * (w + tip), 0]
    const noseTop: Local = [d, s * (w + tip), shoulder]
    for (const [end, facing] of [
      [a, -1],
      [b, 1],
    ] as const) {
      const face = unit([facing * tip, s * PIER_HALF_M, 0])
      mesh.quad(
        [[end, s * w, 0], nose, noseTop, [end, s * w, shoulder]],
        [face],
        TONE.side,
      )
      const lid = unit([facing * 0.4, s * 0.5, 0.8])
      const cap: Local[] = [
        [end, s * w, shoulder],
        noseTop,
        [d, s * w, shoulder + 1.4],
      ]
      for (const corner of cap) mesh.vertex(corner, lid, TONE.rail)
    }
  }
}

/** One of Puente de Palmas' stone arches: its opening's vault, and the wall over it. */
function palmasArch(mesh: Mesh, from: number, to: number) {
  const w = mesh.bridge.width / 2
  const under = (d: number) => Math.max(0, mesh.top(d) - 1.3)
  const half = (to - from) / 2
  const lowest = Math.min(under(from), under(to))
  const rise = Math.min(half * 0.95, lowest * 0.7)
  // Where the bridge is too low for an arch it is a wall down to the ground.
  const open = lowest >= 1.5
  const vault = (t: number) =>
    open ? lowest - 0.5 - rise + rise * Math.sqrt(1 - t * t) : 0
  const angles = stations(0, Math.PI, Math.PI / 14)
  for (const [p, q] of pairs(angles)) {
    const [s, t] = [-Math.cos(p), -Math.cos(q)]
    const [a, b] = [from + half * (1 + s), from + half * (1 + t)]
    for (const side of [-w, w])
      mesh.quad(
        [
          [a, side, vault(s)],
          [b, side, vault(t)],
          [b, side, under(b)],
          [a, side, under(a)],
        ],
        [[0, Math.sign(side), 0]],
        TONE.side,
      )
    if (open)
      mesh.quad(
        [
          [a, -w, vault(s)],
          [a, w, vault(s)],
          [b, w, vault(t)],
          [b, -w, vault(t)],
        ],
        [
          unit([-s, 0, -0.6]),
          unit([-s, 0, -0.6]),
          unit([-t, 0, -0.6]),
          unit([-t, 0, -0.6]),
        ],
        TONE.side,
      )
  }
}

function palmas(mesh: Mesh) {
  const w = mesh.bridge.width / 2
  const span = mesh.bridge.length / ARCHES_PALMAS
  const under = (d: number) => Math.max(0, mesh.top(d) - 1.3)
  for (let k = 0; k <= ARCHES_PALMAS; k++) {
    const d = k * span
    const [a, b] = [d - PIER_HALF_M, d + PIER_HALF_M]
    if (under(d) > 1) palmasPier(mesh, d, under(d))
    for (const side of [-w, w])
      mesh.quad(
        [
          [a, side, 0],
          [b, side, 0],
          [b, side, under(b)],
          [a, side, under(a)],
        ],
        [[0, Math.sign(side), 0]],
        TONE.side,
      )
    if (k < ARCHES_PALMAS) palmasArch(mesh, b, a + span)
  }
}

const ARCHES_UNIVERSIDAD = 9

/** One of Puente de la Universidad's concrete arches: the rib, and columns up to the deck. */
function universidadArch(mesh: Mesh, from: number, span: number) {
  const w = mesh.bridge.width / 2 - 0.5
  const under = (d: number) => Math.max(0, mesh.top(d) - 1)
  const crown = under(from + span / 2)
  const rib = (d: number): [number, number] => {
    const t = (2 * (d - from)) / span - 1
    const low = crown * 0.15 + (crown * 0.85 - 1.2) * (1 - t * t)
    // On the ramps the rib stays under the deck.
    const high = Math.min(low + 1.2, under(d))
    return [Math.max(0, Math.min(low, high - 0.6)), Math.max(0, high)]
  }
  for (const [a, b] of pairs(stations(from, from + span))) {
    const [[a0, a1], [b0, b1]] = [rib(a), rib(b)]
    for (const side of [-w, w])
      mesh.quad(
        [
          [a, side, a0],
          [b, side, b0],
          [b, side, b1],
          [a, side, a1],
        ],
        [[0, Math.sign(side), 0]],
        TONE.side,
      )
    for (const [za, zb, up] of [
      [a0, b0, -1],
      [a1, b1, 1],
    ] as const)
      mesh.quad(
        [
          [a, -w, za],
          [a, w, za],
          [b, w, zb],
          [b, -w, zb],
        ],
        [unit([(-up * (zb - za)) / (b - a), 0, up])],
        TONE.side,
      )
  }
  for (let i = 0; i <= 8; i++) {
    const d = from + (span * i) / 8
    const [, top] = rib(d)
    if (under(d) - top < 0.5) continue
    for (const off of [-0.72, 0, 0.72])
      tube(mesh, {
        from: [d, off * w, top - 0.2],
        to: [d, off * w, under(d) + 0.1],
        size: [1.1, 0.9],
        tone: TONE.side,
        sides: 10,
      })
  }
}

function universidad(mesh: Mesh) {
  const span = mesh.bridge.length / ARCHES_UNIVERSIDAD
  for (let k = 0; k <= ARCHES_UNIVERSIDAD; k++) {
    const d = k * span
    if (k < ARCHES_UNIVERSIDAD && mesh.top(d + span / 2) > 3.5)
      universidadArch(mesh, d, span)
    const top = mesh.top(d) - 1
    if (top > 2.5)
      tube(mesh, {
        from: [d, 0, 0],
        to: [d, 0, top * 0.15 + 0.9],
        size: [mesh.bridge.width + 1, 3.4],
        tone: TONE.side,
        sides: 24,
        round: 0.35,
      })
  }
}

function autonomia(mesh: Mesh) {
  const { length, width } = mesh.bridge
  for (let k = 1; k < SPANS_AUTONOMIA; k++) {
    const d = (k * length) / SPANS_AUTONOMIA
    const top = mesh.top(d) - 4
    if (top < 0.4) continue
    for (const off of [-width / 4, width / 4])
      tube(mesh, {
        from: [d, off, 0],
        to: [d, off, top + 0.1],
        size: [2.6, 2.4],
        tone: TONE.side,
      })
  }
}

const CABLES_PER_FAN = 7

/** Puente Real's 28 cables: two planes each side of the pylon, from its mast to the deck's edges. */
function cables(mesh: Mesh, pylon: { at: number; height: number }) {
  const { length, width } = mesh.bridge
  const apex = pylon.height * 0.72
  const reach = Math.min(pylon.at, length - pylon.at, 125) - 6
  for (const [way, plane] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ] as const)
    for (let k = 0; k < CABLES_PER_FAN; k++) {
      const share = k / (CABLES_PER_FAN - 1)
      const end = pylon.at + way * (22 + (reach - 22) * share)
      tube(mesh, {
        from: [
          pylon.at,
          plane * 0.9,
          apex + 3 + (pylon.height - 6 - apex) * share,
        ],
        to: [end, plane * (width / 2 - 0.25), mesh.top(end) + 0.9],
        size: [0.42, 0.42],
        tone: TONE.cable,
        sides: 6,
        round: 1,
      })
    }
}

/** Puente Real: slim paired piers, an A-shaped pylon with a mast, and its cables. */
function real(mesh: Mesh) {
  const { pylon, length, width } = mesh.bridge
  if (!pylon) return
  for (let d = 20; d < length - 10; d += 40) {
    if (Math.abs(d - pylon.at) <= 15 || mesh.top(d) <= 3) continue
    for (const off of [-0.21 * width, 0.21 * width])
      tube(mesh, {
        from: [d, off, 0],
        to: [d, off, mesh.top(d) - 1.7],
        size: [3.4, 2],
        sizeTo: [4.4, 2.2],
        tone: TONE.side,
        round: 0.8,
      })
  }
  const apex = pylon.height * 0.72
  const foot = width / 2 + 2.4
  for (const s of [-1, 1]) {
    tube(mesh, {
      from: [pylon.at, s * foot, 0],
      to: [pylon.at, s * 0.9, apex + 1],
      size: [3.6, 5.4],
      sizeTo: [2.4, 3.8],
      tone: TONE.pylon,
      sides: 20,
    })
    tube(mesh, {
      from: [pylon.at, s * foot, 0],
      to: [pylon.at, s * foot, 1.6],
      size: [7.5, 10],
      sizeTo: [6.2, 8.4],
      tone: TONE.side,
      sides: 24,
      round: 0.8,
    })
  }
  tube(mesh, {
    from: [pylon.at, 0, apex - 2.5],
    to: [pylon.at, 0, pylon.height],
    size: [4, 3.8],
    sizeTo: [2.6, 3],
    tone: TONE.pylon,
    sides: 20,
  })
  const beam = mesh.top(pylon.at) - 2.5
  tube(mesh, {
    from: [pylon.at, -0.8 * foot, beam],
    to: [pylon.at, 0.8 * foot, beam],
    size: [1.6, 2.4],
    tone: TONE.pylon,
  })
  cables(mesh, pylon)
}

const STRUCTURES: Record<Bridge['kind'], (mesh: Mesh) => void> = {
  palmas,
  universidad,
  autonomia,
  real,
}

/** The corners of the triangles that are fully opaque. */
function shadowCorners(solid: readonly number[]): Float32Array {
  const out: number[] = []
  const triangle = SOLID_FLOATS * 3
  for (let i = 0; i < solid.length; i += triangle) {
    const corners = [0, 1, 2].map((k) => i + k * SOLID_FLOATS)
    if (corners.some((o) => (solid[o + 7] ?? 0) < 0.97)) continue
    for (const o of corners) out.push(...solid.slice(o, o + 3))
  }
  return new Float32Array(out)
}

export function buildBridge(bridge: Bridge, frame: PrismFrame): BridgeArrays {
  const mesh = new Mesh(bridge, frame)
  deckTop(mesh)
  deckBody(mesh, sectionOf(bridge))
  STRUCTURES[bridge.kind](mesh)
  return {
    solid: new Float32Array(mesh.solid),
    deck: new Float32Array(mesh.deck),
    shadow: shadowCorners(mesh.solid),
  }
}
