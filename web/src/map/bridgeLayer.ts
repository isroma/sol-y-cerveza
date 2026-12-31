import type {
  CustomLayerInterface,
  CustomRenderMethodInput,
  Map as MapLibreMap,
} from 'maplibre-gl'
import type { SunPosition } from '../sun/sunState.ts'
import {
  buildBridge,
  DECK_FLOATS,
  SOLID_FLOATS,
  type BridgeArrays,
} from './bridgeGeometry.ts'
import {
  BRIDGE_MESH_URL,
  bridgeOpacity,
  followZoom,
  parseBridges,
  type Bridge,
} from './bridgeMesh.ts'
import { linkProgram } from './glProgram.ts'
import { nightBuildingColor } from './night.ts'
import type { PrismFrame } from './prismGeometry.ts'
import { frameMatrix } from './prismShadows.ts'

type Rgb = [number, number, number]

export function hexColor(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** The bodies by day, in TONE's order: sides and piers, parapets, pylon, cables. */
export const BRIDGE_COLORS = ['#F0DCCB', '#FFF7F0', '#FFF6EC', '#FFFFFF']

/** The basemap's street widths in pixels (Liberty's `road_*` layers): [zoom, width] stops, base 1.2. */
type Stops = [number, number, number, number]
const PATH: Stops = [14, 1, 20, 10]
const ROADS: Record<'trunk' | 'secondary', { fill: Stops; casing: Stops }> = {
  trunk: { fill: [7, 1, 20, 18], casing: [7, 1.75, 20, 22] },
  secondary: { fill: [8, 0.5, 20, 13], casing: [8, 1.5, 20, 17] },
}

function widthAt([z0, w0, z1, w1]: Stops, zoom: number): number {
  const z = Math.min(z1, Math.max(z0, zoom))
  return w0 + ((w1 - w0) * (1.2 ** (z - z0) - 1)) / (1.2 ** (z1 - z0) - 1)
}

/** Half the width of the carriageways, their casing and the paths, in metres, as the basemap draws them at `zoom`. */
export function streetHalves(bridge: Bridge, zoom: number): Rgb {
  const latitude = (bridge.origin[1] * Math.PI) / 180
  const metresPerPixel = (40075016.686 * Math.cos(latitude)) / (512 * 2 ** zoom)
  const trunk = bridge.streets.some((street) => street.class === 'trunk')
  const road = ROADS[trunk ? 'trunk' : 'secondary']
  const half = (stops: Stops) => (widthAt(stops, zoom) * metresPerPixel) / 2
  return [half(road.fill), half(road.casing), half(PATH)]
}

const SOLID_VERTEX = `#version 300 es
uniform mat4 u_matrix;
uniform vec3 u_tones[4];
in vec3 a_pos;
in vec3 a_normal;
in vec2 a_look;
out vec3 v_normal;
out vec4 v_color;
void main() {
  gl_Position = u_matrix * vec4(a_pos, 1.0);
  v_normal = a_normal;
  v_color = vec4(u_tones[int(a_look.x + 0.5)], a_look.y);
}`

// Shade leans to the ground shadows' lilac.
const SOLID_FRAGMENT = `#version 300 es
precision highp float;
uniform vec3 u_sun;
uniform float u_opacity;
in vec3 v_normal;
in vec4 v_color;
out vec4 color;
void main() {
  float lit = smoothstep(-0.5, 0.7, dot(normalize(v_normal), u_sun));
  vec3 shade = mix(vec3(0.69, 0.68, 0.74), vec3(1.0), lit);
  float alpha = v_color.a * u_opacity;
  color = vec4(v_color.rgb * shade * alpha, alpha);
}`

const DECK_VERTEX = `#version 300 es
uniform mat4 u_matrix;
in vec3 a_pos;
in vec2 a_along;
in vec4 a_streets;
out vec2 v_along;
out vec4 v_streets;
void main() {
  gl_Position = u_matrix * vec4(a_pos, 1.0);
  v_along = a_along;
  v_streets = a_streets;
}`

// The basemap's own streets, at the width it draws them now: casing, white
// carriageways, dotted paths. Each fragment knows its distance to each one.
const DECK_FRAGMENT = `#version 300 es
precision highp float;
uniform vec3 u_ground;
uniform vec3 u_street;
uniform vec3 u_casing;
uniform vec3 u_halves;
uniform float u_paths;
uniform float u_opacity;
in vec2 v_along;
in vec4 v_streets;
out vec4 color;
float band(float distance, float half_width, float blur) {
  return 1.0 - smoothstep(half_width - blur, half_width + blur, distance);
}
void main() {
  vec4 off = abs(v_streets);
  float road = min(off.x, off.y);
  float path = min(off.z, off.w);
  float blur = max(fwidth(v_streets.x < 900.0 ? v_streets.x : v_streets.z), 0.001) * 0.5;
  vec3 base = mix(u_ground, u_casing, band(road, u_halves.y, blur));
  base = mix(base, u_street, band(road, u_halves.x, blur));
  float wide = u_halves.z * 2.0;
  float dash = fract(v_along.y / (wide * 1.7)) * 1.7;
  float soft = max(fwidth(v_along.y) / wide, 0.001);
  float dot_ = smoothstep(0.0, soft, dash) * (1.0 - smoothstep(1.0 - soft, 1.0, dash));
  base = mix(base, u_street, band(path, u_halves.z, blur) * dot_ * u_paths);
  float alpha = v_along.x * u_opacity;
  color = vec4(base * alpha, alpha);
}`

type Drawn = { vao: WebGLVertexArrayObject; buffer: WebGLBuffer; count: number }
type GlState = {
  solid: { program: WebGLProgram; uniforms: Uniforms }
  deck: { program: WebGLProgram; uniforms: Uniforms }
  bridges: { bridge: Bridge; solid: Drawn; deck: Drawn }[]
}
type Uniforms = (name: string) => WebGLUniformLocation | null

function createProgram(
  gl: WebGL2RenderingContext,
  sources: { vertex: string; fragment: string },
) {
  const program = linkProgram(gl, 'bridges', sources)
  const found = new Map<string, WebGLUniformLocation | null>()
  const uniforms: Uniforms = (name) => {
    if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name))
    return found.get(name) ?? null
  }
  return { program, uniforms }
}

/** Uploads interleaved floats; `attributes` are [name, floats] in order. */
function upload(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  mesh: { data: Float32Array; attributes: [string, number][] },
): Drawn {
  const vao = gl.createVertexArray()
  const buffer = gl.createBuffer()
  const floats = mesh.attributes.reduce((sum, [, size]) => sum + size, 0)
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW)
  let offset = 0
  for (const [name, size] of mesh.attributes) {
    const at = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, floats * 4, offset)
    offset += size * 4
  }
  gl.bindVertexArray(null)
  return { vao, buffer, count: mesh.data.length / floats }
}

function uploadAll(
  gl: WebGL2RenderingContext,
  built: { bridge: Bridge; arrays: BridgeArrays }[],
): GlState {
  const solid = createProgram(gl, {
    vertex: SOLID_VERTEX,
    fragment: SOLID_FRAGMENT,
  })
  const deck = createProgram(gl, {
    vertex: DECK_VERTEX,
    fragment: DECK_FRAGMENT,
  })
  const bridges = built.map(({ bridge, arrays }) => ({
    bridge,
    solid: upload(gl, solid.program, {
      data: arrays.solid,
      attributes: [
        ['a_pos', 3],
        ['a_normal', 3],
        ['a_look', SOLID_FLOATS - 6],
      ],
    }),
    deck: upload(gl, deck.program, {
      data: arrays.deck,
      attributes: [
        ['a_pos', 3],
        ['a_along', 2],
        ['a_streets', DECK_FLOATS - 5],
      ],
    }),
  }))
  return { solid, deck, bridges }
}

/** Where the light comes from, never flatter than 25° so tops stay light. */
export function lightFrom(sun: SunPosition): Rgb {
  const azimuth = (sun.azimuth * Math.PI) / 180
  const altitude = (Math.max(25, sun.altitude) * Math.PI) / 180
  return [
    Math.sin(azimuth) * Math.cos(altitude),
    -Math.cos(azimuth) * Math.cos(altitude),
    Math.sin(altitude),
  ]
}

/** A map colour set as plain #RRGGBB, day or night. */
function paintColor(map: MapLibreMap, layer: string, fallback: string): Rgb {
  const type = map.getLayer(layer)?.type
  const property = type === 'background' ? 'background-color' : 'line-color'
  const value = type ? map.getPaintProperty(layer, property) : null
  const hex = typeof value === 'string' && /^#[\dA-F]{6}$/i.test(value)
  return hexColor(hex ? value : fallback)
}

type Hooks = {
  frame: PrismFrame
  /** The bridges' triangles in `frame`, for the ground shadows. */
  onShadow: (corners: Float32Array) => void
}

/**
 * Draws the four bridges (bridgeGeometry.ts) with the basemap's streets on
 * their decks, and hands the bridges' roads over from the basemap. Without the
 * file (offline, a 404, an older format) it draws nothing and the basemap
 * keeps its roads.
 */
export class BridgeLayer implements CustomLayerInterface {
  readonly id: string
  readonly type = 'custom'
  readonly renderingMode = '3d'
  private readonly hooks: Hooks
  private map: MapLibreMap | null = null
  private state: GlState | null = null
  private tones = new Float32Array(BRIDGE_COLORS.flatMap(hexColor))
  private sun: Rgb = lightFrom({ altitude: 45, azimuth: 180 })
  private undoRoads: (() => void) | null = null

  constructor(id: string, hooks: Hooks) {
    this.id = id
    this.hooks = hooks
  }

  /** `depth` from nightDepth: null for day, 0–1 for dusk to deep night. */
  setNight(depth: number | null) {
    const colors =
      depth === null
        ? BRIDGE_COLORS
        : BRIDGE_COLORS.map(() => nightBuildingColor(depth))
    this.tones = new Float32Array(colors.flatMap(hexColor))
    this.map?.triggerRepaint()
  }

  setSun(sun: SunPosition) {
    this.sun = lightFrom(sun)
    this.map?.triggerRepaint()
  }

  onAdd(map: MapLibreMap, gl: WebGL2RenderingContext) {
    this.map = map
    void fetch(BRIDGE_MESH_URL)
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new Error(`bridges: HTTP ${response.status}`)),
      )
      .then((raw: unknown) => {
        const file = parseBridges(raw)
        if (this.map !== map || gl.isContextLost()) return
        const built = file.bridges.map((bridge) => ({
          bridge,
          arrays: buildBridge(bridge, this.hooks.frame),
        }))
        this.state = uploadAll(gl, built)
        this.hooks.onShadow(joined(built.map(({ arrays }) => arrays.shadow)))
        this.undoRoads = followZoom(map, file.decks)
        map.triggerRepaint()
      })
      .catch(() => {
        // No bridges rather than a broken map; the basemap keeps its roads.
      })
  }

  onRemove(_map: MapLibreMap, gl: WebGL2RenderingContext) {
    this.undoRoads?.()
    this.undoRoads = null
    this.map = null
    const { state } = this
    this.state = null
    if (!state) return
    for (const { buffer, vao } of state.bridges.flatMap((b) => [
      b.solid,
      b.deck,
    ])) {
      gl.deleteBuffer(buffer)
      gl.deleteVertexArray(vao)
    }
    gl.deleteProgram(state.solid.program)
    gl.deleteProgram(state.deck.program)
  }

  render(gl: WebGL2RenderingContext, options: CustomRenderMethodInput) {
    const { state, map } = this
    if (!state || !map) return
    const opacity = bridgeOpacity(map.getZoom())
    if (opacity <= 0) return
    const { frame } = this.hooks
    const matrix = frameMatrix(options.defaultProjectionData.mainMatrix, frame)
    // frameMatrix leaves heights in mercator units; these are in metres.
    for (let i = 8; i < 12; i++)
      matrix[i] = (matrix[i] ?? 0) / frame.metresPerUnit
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.disable(gl.STENCIL_TEST)
    gl.disable(gl.CULL_FACE)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    this.drawDecks(gl, state, { map, matrix, opacity })
    this.drawBodies(gl, state, { matrix, opacity })
    gl.bindVertexArray(null)
  }

  private drawDecks(
    gl: WebGL2RenderingContext,
    { deck, bridges }: GlState,
    view: { map: MapLibreMap; matrix: Float32Array; opacity: number },
  ) {
    const { map, matrix, opacity } = view
    const { uniforms: u } = deck
    const zoom = map.getZoom()
    gl.useProgram(deck.program)
    gl.uniformMatrix4fv(u('u_matrix'), false, matrix)
    gl.uniform1f(u('u_opacity'), opacity)
    // Straight from the basemap's layers, so the streets run on by day and night.
    const road = 'road_secondary_tertiary'
    gl.uniform3fv(u('u_ground'), paintColor(map, 'background', '#F1EAE5'))
    gl.uniform3fv(u('u_street'), paintColor(map, road, '#FFFFFF'))
    gl.uniform3fv(u('u_casing'), paintColor(map, `${road}_casing`, '#E6CFA8'))
    // The basemap's dotted paths come in from zoom 15.5 to 16.5 (mapStyle.ts).
    gl.uniform1f(u('u_paths'), Math.min(1, Math.max(0, zoom - 15.5)))
    for (const { bridge, deck: drawn } of bridges) {
      gl.uniform3fv(u('u_halves'), streetHalves(bridge, zoom))
      gl.bindVertexArray(drawn.vao)
      gl.drawArrays(gl.TRIANGLES, 0, drawn.count)
    }
  }

  private drawBodies(
    gl: WebGL2RenderingContext,
    { solid, bridges }: GlState,
    view: { matrix: Float32Array; opacity: number },
  ) {
    const { uniforms: u } = solid
    gl.useProgram(solid.program)
    gl.uniformMatrix4fv(u('u_matrix'), false, view.matrix)
    gl.uniform1f(u('u_opacity'), view.opacity)
    gl.uniform3fv(u('u_tones'), this.tones)
    gl.uniform3fv(u('u_sun'), this.sun)
    for (const { solid: drawn } of bridges) {
      gl.bindVertexArray(drawn.vao)
      gl.drawArrays(gl.TRIANGLES, 0, drawn.count)
    }
  }
}

function joined(parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, part) => n + part.length, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}
