/** Compiles and links a WebGL program; `name` labels its errors. */
export function linkProgram(
  gl: WebGL2RenderingContext,
  name: string,
  sources: { vertex: string; fragment: string },
): WebGLProgram {
  const program = gl.createProgram()
  const shaders = [
    compile(gl, gl.VERTEX_SHADER, sources.vertex),
    compile(gl, gl.FRAGMENT_SHADER, sources.fragment),
  ]
  for (const shader of shaders) gl.attachShader(program, shader)
  gl.linkProgram(program)
  for (const shader of shaders) gl.deleteShader(shader)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(`${name}: ${gl.getProgramInfoLog(program) ?? ''}`)
  return program
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('no shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(shader) ?? '')
  return shader
}
