// WebGL2 の薄い補助。moderngl で書いていた部分を、同じ粒度で置き換える。

export type Uniform = number | number[] | readonly number[];

export class Program {
  readonly prog: WebGLProgram;
  private readonly gl: WebGL2RenderingContext;
  private readonly uniforms = new Map<string, { loc: WebGLUniformLocation; type: number }>();

  constructor(gl: WebGL2RenderingContext, vs: string, fs: string) {
    this.gl = gl;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`shader: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(p)}`);
    this.prog = p;
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i)!;
      this.uniforms.set(info.name, { loc: gl.getUniformLocation(p, info.name)!, type: info.type });
    }
  }

  attrib(name: string): number {
    return this.gl.getAttribLocation(this.prog, name);
  }

  use(): void {
    this.gl.useProgram(this.prog);
  }

  /** 使われていない（最適化で消えた）uniform は黙って飛ばす。 */
  set(values: Record<string, Uniform>): void {
    const gl = this.gl;
    gl.useProgram(this.prog);
    for (const [k, v] of Object.entries(values)) {
      const u = this.uniforms.get(k);
      if (!u) continue;
      const a = typeof v === "number" ? [v] : (v as number[]);
      switch (u.type) {
        case gl.FLOAT: gl.uniform1f(u.loc, a[0]); break;
        case gl.FLOAT_VEC2: gl.uniform2f(u.loc, a[0], a[1]); break;
        case gl.FLOAT_VEC3: gl.uniform3f(u.loc, a[0], a[1], a[2]); break;
        case gl.FLOAT_VEC4: gl.uniform4f(u.loc, a[0], a[1], a[2], a[3]); break;
        default: gl.uniform1i(u.loc, a[0]); break;
      }
    }
  }
}

export interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
}

export function target(gl: WebGL2RenderingContext, w: number, h: number): Target {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
  setSampling(gl, gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR);
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`framebuffer incomplete: 0x${status.toString(16)}`);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fbo, w, h };
}

export function setSampling(gl: WebGL2RenderingContext, kind: number, min: number, mag: number): void {
  gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, min);
  gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, mag);
  gl.texParameteri(kind, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(kind, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

export function bindTex(gl: WebGL2RenderingContext, unit: number, tex: WebGLTexture, kind: number = gl.TEXTURE_2D): void {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(kind, tex);
}

/** 画像（白い文字を黒地に描いたもの）を、下から上へ並べ替えてテクスチャにする。 */
export function canvasTexture(gl: WebGL2RenderingContext, src: TexImageSource, mipmap = false): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  if (mipmap) {
    gl.generateMipmap(gl.TEXTURE_2D);
    setSampling(gl, gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
  } else {
    setSampling(gl, gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR);
  }
  return tex;
}
