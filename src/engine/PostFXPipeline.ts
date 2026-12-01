import { DEFAULT_POST_FX_CONFIG, type PostFXConfig } from "../types/v2";

const VERTEX_SHADER_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_bloom;
uniform float u_chromatic;
uniform float u_glitch;
uniform float u_violetMix;
uniform float u_crt;
in vec2 v_uv;
out vec4 fragColor;

vec2 crtCurve(vec2 uv) {
  vec2 c = uv * 2.0 - 1.0;
  float r2 = dot(c, c);
  c *= 1.0 + 0.04 * r2;
  return c * 0.5 + 0.5;
}

void main() {
  vec2 uv = u_crt > 0.5 ? crtCurve(v_uv) : v_uv;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    fragColor = vec4(0.03, 0.02, 0.06, 1.0);
    return;
  }

  // Horizontal cartridge glitch slice
  if (u_glitch > 0.01) {
    float band = floor(uv.y * 42.0);
    float n = fract(sin(band * 91.7 + floor(u_time * 24.0) * 17.3) * 43758.5453);
    if (n > 1.0 - u_glitch * 0.35) {
      float shift = (fract(n * 13.7) - 0.5) * 0.035 * u_glitch;
      uv.x = clamp(uv.x + shift, 0.0, 1.0);
    }
  }

  // Dynamic RGB Chromatic Split
  float split = u_chromatic * 0.008 * (0.4 + 0.6 * length(uv - 0.5));
  float r = texture(u_tex, vec2(clamp(uv.x + split, 0.0, 1.0), uv.y)).r;
  float g = texture(u_tex, uv).g;
  float b = texture(u_tex, vec2(clamp(uv.x - split, 0.0, 1.0), uv.y)).b;
  vec3 col = vec3(r, g, b);

  // Selective Neon Bloom (Kawase-style 4-tap)
  if (u_bloom > 0.01) {
    vec2 px = (1.5 / max(u_resolution, vec2(1.0)));
    vec3 b0 = texture(u_tex, uv + vec2(-px.x, -px.y)).rgb;
    vec3 b1 = texture(u_tex, uv + vec2( px.x, -px.y)).rgb;
    vec3 b2 = texture(u_tex, uv + vec2(-px.x,  px.y)).rgb;
    vec3 b3 = texture(u_tex, uv + vec2( px.x,  px.y)).rgb;
    vec3 avg = (b0 + b1 + b2 + b3) * 0.25;
    float lum = dot(avg, vec3(0.2126, 0.7152, 0.0722));
    if (lum > 0.78) {
      col += avg * (lum - 0.78) * 1.45 * u_bloom;
    }
  }

  // Monochrome Violet Victory LUT (preserves acid-yellow MISSION COMPLETED)
  if (u_violetMix > 0.01) {
    float isAcidYellow = step(0.75, col.r) * step(0.75, col.g) * (1.0 - step(0.45, col.b));
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 violet = vec3(l * 0.72 + 0.12, l * 0.28 + 0.03, l * 0.96 + 0.18);
    col = mix(col, mix(violet, col, isAcidYellow), u_violetMix);
  }

  // Authentic LG CRT aperture-grille scanlines + vignette
  if (u_crt > 0.5) {
    float scan = 0.90 + 0.10 * sin(uv.y * u_resolution.y * 3.14159);
    col *= scan;
    float vig = 1.0 - dot(uv - 0.5, uv - 0.5) * 0.55;
    col *= clamp(vig, 0.55, 1.0);
  }

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export class PostFXPipeline {
  private glCanvas: HTMLCanvasElement | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private tex: WebGLTexture | null = null;
  private config: PostFXConfig = { ...DEFAULT_POST_FX_CONFIG };
  private frameTimes: number[] = [];
  private autoDegraded = false;
  private available = false;
  private bloomScale = 1.0;

  constructor(width = 390, height = 844) {
    if (typeof document === "undefined") return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const gl = canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        powerPreference: "high-performance",
      });
      if (!gl) return;
      this.glCanvas = canvas;
      this.gl = gl;
      this.initShaders(gl);
      this.available = this.program !== null;
    } catch {
      this.available = false;
    }
  }

  private initShaders(gl: WebGL2RenderingContext): void {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const loc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.program = prog;
    this.tex = tex;
  }

  private compileShader(
    gl: WebGL2RenderingContext,
    type: number,
    src: string,
  ): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  public isAvailable(): boolean {
    return this.available;
  }

  public isAutoDegraded(): boolean {
    return this.autoDegraded;
  }

  public getConfig(): PostFXConfig {
    return { ...this.config };
  }

  public updateConfig(
    partial: Partial<PostFXConfig>,
    bloomScale = this.bloomScale,
  ): void {
    this.config = { ...this.config, ...partial };
    this.bloomScale = bloomScale;
  }

  public recordFrameTime(dtMs: number): void {
    this.frameTimes.push(dtMs);
    if (this.frameTimes.length > 30) {
      this.frameTimes.shift();
    }
    if (this.frameTimes.length === 30) {
      const avg = this.frameTimes.reduce((a, b) => a + b, 0) / 30;
      this.autoDegraded = avg > 18.5;
    }
  }

  public render(
    sourceCanvas: HTMLCanvasElement,
    targetCtx: CanvasRenderingContext2D,
    timeSec: number,
  ): boolean {
    if (
      !this.available ||
      !this.gl ||
      !this.glCanvas ||
      !this.program ||
      !this.tex
    ) {
      return false;
    }
    const gl = this.gl;
    if (
      this.glCanvas.width !== sourceCanvas.width ||
      this.glCanvas.height !== sourceCanvas.height
    ) {
      this.glCanvas.width = sourceCanvas.width;
      this.glCanvas.height = sourceCanvas.height;
    }
    gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
    gl.useProgram(this.program);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      sourceCanvas,
    );

    const bloomVal =
      this.config.bloomEnabled && !this.autoDegraded ? this.bloomScale : 0.0;
    const glitchVal = this.config.reducedFlash
      ? 0.0
      : this.config.glitchSliceIntensity;

    gl.uniform2f(
      gl.getUniformLocation(this.program, "u_resolution"),
      this.glCanvas.width,
      this.glCanvas.height,
    );
    gl.uniform1f(gl.getUniformLocation(this.program, "u_time"), timeSec);
    gl.uniform1f(gl.getUniformLocation(this.program, "u_bloom"), bloomVal);
    gl.uniform1f(
      gl.getUniformLocation(this.program, "u_chromatic"),
      this.config.chromaticImpulse,
    );
    gl.uniform1f(gl.getUniformLocation(this.program, "u_glitch"), glitchVal);
    gl.uniform1f(
      gl.getUniformLocation(this.program, "u_violetMix"),
      this.config.violetFreezeMix,
    );
    gl.uniform1f(
      gl.getUniformLocation(this.program, "u_crt"),
      this.config.crtEnabled ? 1.0 : 0.0,
    );

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    targetCtx.drawImage(this.glCanvas, 0, 0);
    return true;
  }
}
