// GLSL ES 3.00。画面に出るものは、解析データとこのシェーダだけで描く（mv/shaders.py の移植）。
// smoothstep は端を逆順に渡す使い方をしているので、式どおりに計算する sstep に置き換えている。

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
float sstep(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
`;

const es = (src: string) => HEAD + src.replace(/smoothstep\(/g, "sstep(");

export const FULLSCREEN_VS = es(`
in vec2 in_pos;
out vec2 uv;
void main() { uv = in_pos * 0.5 + 0.5; gl_Position = vec4(in_pos, 0.0, 1.0); }
`);

const COMMON = `
const vec3 CORAL = vec3(0.90, 0.42, 0.26);
const vec3 PAPER = vec3(1.00, 0.93, 0.80);
const vec3 INK   = vec3(0.16, 0.20, 0.52);

vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }

// 黒 → 藍 → 紫 → 珊瑚 → 生成り
vec3 palette(float x) {
    x = clamp(x, 0.0, 1.0);
    vec3 c0 = vec3(0.020, 0.022, 0.040), c1 = vec3(0.10, 0.09, 0.30), c2 = vec3(0.50, 0.16, 0.44);
    vec3 c;
    if (x < 0.25) c = mix(c0, c1, x * 4.0);
    else if (x < 0.5) c = mix(c1, c2, (x - 0.25) * 4.0);
    else if (x < 0.75) c = mix(c2, CORAL, (x - 0.5) * 4.0);
    else c = mix(CORAL, PAPER, (x - 0.75) * 4.0);
    return lin(c);
}
`;

// スペクトログラムは時間方向に分けた層（TEXTURE_2D_ARRAY）に入っている。隣の層とは 1 列重ねてある
const SPEC = `
uniform sampler2DArray u_spec;
uniform vec4 u_sdim;      // 全列数, 層の幅, 層の送り, 層の数
vec2 spec(vec2 tc) {
    float u = tc.x * u_sdim.x;
    float L = clamp(floor((u - 0.5) / u_sdim.z), 0.0, u_sdim.w - 1.0);
    return textureLod(u_spec, vec3((u - L * u_sdim.z) / u_sdim.y, tc.y, L), 0.0).rg;
}
`;

// ---------------------------------------------------------------- スペクトログラム（平面）
export const SPEC_FS = es(COMMON + SPEC + `
uniform float u_dur;
uniform vec2 u_time;
uniform vec2 u_freq;
uniform vec2 u_ftex;
uniform vec2 u_level;
uniform vec2 u_res;
uniform float u_now;
uniform float u_alpha;
uniform float u_grid;
uniform float u_treble;
in vec2 uv;
out vec4 frag;

float level(float t, float lf) {
    vec2 tc = vec2(t / u_dur, (lf - u_ftex.x) / (u_ftex.y - u_ftex.x));
    if (tc.x < 0.0 || tc.x > 1.0 || tc.y < 0.0 || tc.y > 1.0) return 0.0;
    float v = spec(tc).r;
    v += u_treble * smoothstep(log2(2500.0), log2(3500.0), lf) * step(0.30, v);
    return clamp((v - u_level.x) / (u_level.y - u_level.x), 0.0, 1.0);
}

void main() {
    float t = mix(u_time.x, u_time.y, uv.x);
    float lf = mix(u_freq.x, u_freq.y, uv.y);
    float px_per_sec = u_res.x / (u_time.y - u_time.x);
    float px_per_oct = u_res.y / (u_freq.y - u_freq.x);

    float past = smoothstep(0.012, -0.012, t - u_now);
    float v = level(t, lf) * past;
    vec3 col = palette(v) * (0.25 + 1.6 * v * v) * step(0.001, v);

    float g_oct = smoothstep(1.2, 0.0, abs(fract(lf - log2(55.0) + 0.5) - 0.5) * px_per_oct);
    float g_bar = smoothstep(1.2, 0.0, abs(fract(t / 2.0 + 0.5) - 0.5) * 2.0 * px_per_sec);
    float g_beat = smoothstep(1.0, 0.0, abs(fract(t / 0.5 + 0.5) - 0.5) * 0.5 * px_per_sec);
    float in_song = step(0.0, t) * step(t, u_dur);
    col += lin(vec3(0.30, 0.34, 0.55)) * u_grid * (0.55 * g_oct + in_song * (0.45 * g_bar + 0.10 * g_beat));

    float head_px = abs(t - u_now) * px_per_sec;
    float now_v = level(u_now - 0.01, lf);
    col += lin(PAPER) * (0.10 * smoothstep(1.5, 0.0, head_px) + 1.2 * now_v * now_v * exp(-head_px / 5.0) * step(t, u_now + 0.02));

    vec2 e = min(uv, 1.0 - uv) * u_res;
    col += lin(vec3(0.30, 0.34, 0.55)) * 0.5 * smoothstep(1.5, 0.0, min(e.x, e.y));

    frag = vec4(col * u_alpha, 1.0);
}
`);

// ---------------------------------------------------------------- スペクトログラム（地形）
export const TERRAIN_FS = es(COMMON + SPEC + `
uniform sampler2D u_wave;
uniform float u_dur;
uniform vec2 u_ftex;
uniform vec2 u_frange;
uniform vec2 u_level;
uniform vec2 u_res;
uniform float u_now;
uniform float u_hist;
uniform float u_amp;
uniform float u_alpha;
uniform float u_kick;
uniform float u_lead;
uniform float u_lead_amp;
uniform float u_warm;
uniform float u_horizon;
uniform float u_sway;
uniform float u_valley;
uniform float u_ring;
in vec2 uv;
out vec4 frag;

const int N = 110;

float level(float xf, float t) {
    float lf = mix(u_frange.x, u_frange.y, xf);
    vec2 tc = vec2(t / u_dur, (lf - u_ftex.x) / (u_ftex.y - u_ftex.x));
    float v = spec(tc).r;
    v = clamp((v - u_level.x) / (u_level.y - u_level.x), 0.0, 1.0);
    return v * v * mix(0.85, 1.35, xf);
}

float pan(float xf, float t) {
    float lf = mix(u_frange.x, u_frange.y, xf);
    return spec(vec2(t / u_dur, (lf - u_ftex.x) / (u_ftex.y - u_ftex.x))).g;
}

vec3 line_color(float v, float z, float p) {
    vec3 cold = mix(lin(INK), lin(vec3(0.35, 0.22, 0.60)), u_warm);
    vec3 hot = mix(lin(CORAL), lin(vec3(1.0, 0.62, 0.25)), u_warm * 0.6);
    vec3 c = mix(cold, hot, smoothstep(0.03, 0.45, v));
    c = mix(c, lin(PAPER), smoothstep(0.45, 1.0, v));
    c *= mix(vec3(0.85, 1.0, 1.25), vec3(1.25, 1.0, 0.85), clamp(0.5 + (p - 0.5) * 2.5 * u_warm, 0.0, 1.0));
    return c * (0.55 + 2.2 * v);
}

void main() {
    vec3 col = vec3(0.0);
    float dt = u_hist / float(N);
    float k = u_now / dt;
    float fr = fract(k);
    float tq = floor(k) * dt;
    float aspect = u_res.x / u_res.y;
    bool hit = false;

    for (int i = 0; i < N; i++) {
        float z = (float(i) + fr) / float(N);
        float t = tq - float(i) * dt;
        float s = mix(1.45, 0.46, pow(z, 0.8));
        float xr = (uv.x - 0.5 - u_sway * z) / s;
        float xf = mix(xr + 0.5, 1.0 - abs(xr) * 1.7, u_valley);
        float yb = mix(-0.06, u_horizon, pow(z, 0.72));
        float inside = step(0.0, xf) * step(xf, 1.0);
        float edge = smoothstep(0.0, 0.04, xf) * mix(smoothstep(1.0, 0.96, xf), 1.0, u_valley);
        float v = inside * level(xf, t) * edge;
        float born = (i == 0) ? fr : 1.0;
        float gain = u_amp * mix(1.0, 0.36, z) * born * (1.0 + 0.10 * u_kick * (1.0 - z));
        float yl = yb + gain * v;
        float fade = pow(1.0 - z, 1.6) * inside;

        float dx = 1.5 / u_res.x / s;
        float v2 = inside * level(xf + dx, t) * edge;
        float slope = gain * (v2 - v) / (1.5 / u_res.x) / aspect;
        float w = sqrt(1.0 + slope * slope);

        vec3 lc = line_color(v, z, pan(xf, t));
        float beam = exp(-pow((xf - u_lead) / 0.016, 2.0)) * u_lead_amp * pow(1.0 - z, 3.0);
        lc += lin(CORAL) * beam * 3.0;

        float d = (uv.y - yl) * u_res.y / w;
        if (d < 0.0) {
            col += lc * fade * (smoothstep(-2.4, -0.4, d) + 0.16 * exp(d / 26.0));
            hit = true;
            break;
        }
        col += lc * fade * 0.7 * smoothstep(1.6, 0.0, d);
    }

    if (!hit) {
        vec2 p = (uv - vec2(0.5, u_horizon)) * vec2(aspect, 1.0);
        float r = length(p);
        float a = abs(atan(p.x, p.y)) / 3.14159265;
        float wv = texture(u_wave, vec2(a * 0.75, 0.5)).r;
        float ring = u_ring * (1.0 + 0.13 * wv + 0.04 * u_kick);
        float dr = abs(r - ring) * u_res.y;
        vec3 sun = mix(lin(CORAL), lin(PAPER), 0.35 + 0.4 * u_warm);
        col += sun * (0.9 * smoothstep(2.0, 0.4, dr) + 0.10 * exp(-dr / 28.0));
        col += sun * 0.035 * smoothstep(ring, 0.0, r) * (0.6 + 0.8 * u_kick);
        float haze = exp(-max(uv.y - u_horizon, 0.0) * 9.0);
        col += mix(lin(INK), lin(vec3(0.45, 0.20, 0.42)), u_warm) * haze * (0.20 + 0.20 * u_kick);
    }
    frag = vec4(col * u_alpha, 1.0);
}
`);

// ---------------------------------------------------------------- 波形
export const SCOPE_FS = es(COMMON + `
uniform sampler2D u_wave;
uniform vec2 u_res;
uniform vec4 u_rect;
uniform float u_span;
uniform float u_alpha;
uniform vec3 u_color;
in vec2 uv;
out vec4 frag;

float wave(float x) { return texture(u_wave, vec2(x * u_span, 0.5)).r; }

void main() {
    vec2 p = uv * u_res;
    float x = (p.x - u_rect.x) / (u_rect.y - u_rect.x);
    if (x < 0.0 || x > 1.0) { frag = vec4(0.0); return; }
    float dxn = 1.0 / (u_rect.y - u_rect.x);
    float best = 1e9;
    for (int i = -3; i <= 2; i++) {
        vec2 a = vec2(float(i), u_rect.w * wave(x + float(i) * dxn));
        vec2 b = vec2(float(i + 1), u_rect.w * wave(x + float(i + 1) * dxn));
        vec2 q = vec2(0.0, p.y - u_rect.z);
        vec2 ab = b - a;
        float h = clamp(dot(q - a, ab) / dot(ab, ab), 0.0, 1.0);
        best = min(best, length(q - a - ab * h));
    }
    float edge = smoothstep(0.0, 0.03, x) * smoothstep(1.0, 0.97, x);
    float line = smoothstep(1.8, 0.5, best) + 0.22 * exp(-best / 7.0);
    frag = vec4(lin(u_color) * line * edge * u_alpha, 1.0);
}
`);

// ---------------------------------------------------------------- 音符
export const NOTE_VS = es(`
uniform vec2 u_time;
uniform vec2 u_freq;
uniform vec2 u_res;
in vec2 in_q;
in vec4 in_note;
out vec2 q_px;
out vec2 size_px;
out float kind;
out float t_at;
void main() {
    float h = (in_note.w > 2.5) ? 5.0 : 9.0;
    float x0 = (in_note.x - u_time.x) / (u_time.y - u_time.x) * u_res.x;
    float x1 = (in_note.x + in_note.y - u_time.x) / (u_time.y - u_time.x) * u_res.x - 3.0;
    float y = (in_note.z - u_freq.x) / (u_freq.y - u_freq.x) * u_res.y;
    vec2 pad = vec2(6.0);
    vec2 lo = vec2(x0, y - h * 0.5) - pad;
    vec2 hi = vec2(max(x1, x0 + 3.0), y + h * 0.5) + pad;
    vec2 p = mix(lo, hi, in_q);
    q_px = p - (lo + hi) * 0.5;
    size_px = (hi - lo) * 0.5 - pad;
    kind = in_note.w;
    t_at = mix(u_time.x, u_time.y, p.x / u_res.x);
    gl_Position = vec4(p / u_res * 2.0 - 1.0, 0.0, 1.0);
}
`);

export const NOTE_FS = es(COMMON + `
uniform float u_now;
uniform float u_alpha;
in vec2 q_px;
in vec2 size_px;
in float kind;
in float t_at;
out vec4 frag;
void main() {
    vec2 d2 = abs(q_px) - size_px + 2.0;
    float d = length(max(d2, 0.0)) + min(max(d2.x, d2.y), 0.0) - 2.0;
    float outline = smoothstep(1.3, 0.3, abs(d));
    float fill = smoothstep(0.8, -0.2, d);
    float glow = exp(-max(d, 0.0) / 3.5);
    float played = step(t_at, u_now);
    vec3 c = (kind < 0.5) ? vec3(0.62, 0.70, 1.0) : (kind < 1.5) ? vec3(0.42, 0.50, 1.0)
           : (kind < 2.5) ? CORAL * 1.15 : (kind < 3.5) ? vec3(0.95, 0.85, 0.60) : PAPER;
    float strong = (kind > 1.5 && kind < 2.5) ? 2.2 : (kind > 2.5) ? 1.3 : 0.7;
    float a = mix(0.30 * outline, strong * (0.50 * outline + 0.10 * fill + 0.10 * glow), played);
    frag = vec4(lin(c) * a * u_alpha, 1.0);
}
`);

// ---------------------------------------------------------------- 文字
export const TEXT_VS = es(`
uniform vec2 u_res;
uniform vec4 u_rect;
in vec2 in_q;
out vec2 tc;
void main() {
    tc = in_q;
    gl_Position = vec4((u_rect.xy + in_q * u_rect.zw) / u_res * 2.0 - 1.0, 0.0, 1.0);
}
`);

export const TEXT_FS = es(COMMON + `
uniform sampler2D u_tex;
uniform vec4 u_color;
uniform float u_wipe;
in vec2 tc;
out vec4 frag;
void main() {
    float a = texture(u_tex, tc).r;
    float soft = 0.08;
    a *= smoothstep(u_wipe * (1.0 + soft), u_wipe * (1.0 + soft) - soft, tc.x);
    frag = vec4(lin(u_color.rgb), a * u_color.a);
}
`);

export const GLYPH_VS = es(`
uniform vec2 u_res;
in vec2 in_q;
in vec4 in_rect;
in vec4 in_uv;
in vec4 in_color;
out vec2 tc;
out vec4 color;
void main() {
    tc = mix(in_uv.xy, in_uv.zw, in_q);
    color = in_color;
    gl_Position = vec4((in_rect.xy + in_q * in_rect.zw) / u_res * 2.0 - 1.0, 0.0, 1.0);
}
`);

export const GLYPH_FS = es(COMMON + `
uniform sampler2D u_tex;
in vec2 tc;
in vec4 color;
out vec4 frag;
void main() { frag = vec4(lin(color.rgb), texture(u_tex, tc).r * color.a); }
`);

// ---------------------------------------------------------------- 仕上げ
export const BLUR_FS = es(`
uniform sampler2D u_tex;
uniform vec2 u_dir;
in vec2 uv;
out vec4 frag;
void main() {
    vec3 c = texture(u_tex, uv).rgb * 0.227027;
    c += (texture(u_tex, uv + u_dir * 1.3846).rgb + texture(u_tex, uv - u_dir * 1.3846).rgb) * 0.316216;
    c += (texture(u_tex, uv + u_dir * 3.2308).rgb + texture(u_tex, uv - u_dir * 3.2308).rgb) * 0.070270;
    frag = vec4(c, 1.0);
}
`);

export const FINAL_FS = es(`
uniform sampler2D u_scene;
uniform sampler2D u_b1;
uniform sampler2D u_b2;
uniform sampler2D u_b3;
uniform vec2 u_res;
uniform float u_time;
uniform float u_fade;
uniform float u_exposure;
in vec2 uv;
out vec4 frag;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
    vec3 c = texture(u_scene, uv).rgb;
    c += 0.55 * texture(u_b1, uv).rgb + 0.45 * texture(u_b2, uv).rgb + 0.40 * texture(u_b3, uv).rgb;
    c *= u_exposure;
    vec2 q = uv - 0.5;
    c *= 1.0 - 0.55 * dot(q, q);
    c = c / (1.0 + 0.30 * c);
    c = pow(max(c, 0.0), vec3(1.0 / 2.2));
    c += vec3(0.020, 0.021, 0.030);
    c += (hash(uv * u_res + fract(u_time) * 71.0) - 0.5) * 0.022;
    frag = vec4(c * u_fade, 1.0);
}
`);
