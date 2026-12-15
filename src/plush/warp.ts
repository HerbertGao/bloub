import { PROFILE_SAMPLES } from '../core/profiles.js'
import { HALF_VIEWBOX } from '../core/geometry.js'

interface Warp {
  loadBodies(before: string, after: string): Promise<void>

  draw(ra: readonly number[], rb: readonly number[], rc: readonly number[], blend: number): void

  dispose(): void
}

const VERT = `#version 300 es
in vec2 p;
out vec2 v;
void main() {
  v = p;
  gl_Position = vec4(p, 0.0, 1.0);
}`

// Sample both textures at the same fractional distance from their radial outline.
const FRAG = `#version 300 es
precision highp float;
#define N ${PROFILE_SAMPLES}
in vec2 v;
out vec4 fragColor;
uniform sampler2D ta;
uniform sampler2D tb;
uniform float ra[N];
uniform float rb[N];
uniform float rc[N];
uniform float blend;
const float TAU = 6.283185307179586;

float radius(float r[N], float t) {
  int i = int(floor(t));
  float f = t - floor(t);
  return mix(r[i % N], r[(i + 1) % N], f);
}

void main() {

  vec2 q = vec2(v.x, -v.y);
  float ang = atan(q.y, q.x);
  float t = fract(ang / TAU) * float(N);
  float r = radius(rc, t);
  vec2 qa = q * radius(ra, t) / r;
  vec2 qb = q * radius(rb, t) / r;
  vec4 a = texture(ta, (qa + 1.0) * 0.5);
  vec4 b = texture(tb, (qb + 1.0) * 0.5);
  fragColor = mix(a, b, blend);
}`

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`warp: unable to load image ${url}`))
    img.src = url
  })
}

// Only allocate WebGL during a warp. The layer can fall back to the destination image.
function createWarp(canvas: HTMLCanvasElement): Warp | null {
  let gl: WebGL2RenderingContext | null = null

  try {
    gl = canvas.getContext('webgl2', {
      premultipliedAlpha: true,
      alpha: true,
    })

    return gl && !gl.isContextLost() ? initialize(gl) : null
  } catch {
    gl?.getExtension('WEBGL_lose_context')?.loseContext()

    return null
  }
}

function initialize(gl: WebGL2RenderingContext): Warp {
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)

    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
    }

    return s
  }

  const prog = gl.createProgram()!
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(prog)

  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) ?? 'program')
  }

  gl.useProgram(prog)

  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

  const texture = (unit: number, name: string) => {
    const t = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.uniform1i(gl.getUniformLocation(prog, name), unit)

    return t
  }

  const ta = texture(0, 'ta')
  const tb = texture(1, 'tb')

  const u = {
    ra: gl.getUniformLocation(prog, 'ra'),
    rb: gl.getUniformLocation(prog, 'rb'),
    rc: gl.getUniformLocation(prog, 'rc'),
    blend: gl.getUniformLocation(prog, 'blend'),
  }

  const pose = (unit: number, tex: WebGLTexture, img: HTMLImageElement) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
  }

  let generation = 0

  return {
    async loadBodies(before, after) {
      const n = ++generation
      const [a, b] = await Promise.all([loadImage(before), loadImage(after)])

      if (n !== generation) {
        return
      }

      pose(0, ta, a)
      pose(1, tb, b)
    },

    draw(ra, rb, rc, blend) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1fv(u.ra, ra as number[])
      gl.uniform1fv(u.rb, rb as number[])
      gl.uniform1fv(u.rc, rc as number[])
      gl.uniform1f(u.blend, blend)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },

    dispose() {
      generation++
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}

const VIEWBOX_SIZE = HALF_VIEWBOX * 2

export { createWarp, VIEWBOX_SIZE }
export type { Warp }
