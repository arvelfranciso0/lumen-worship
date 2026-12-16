// Moving backgrounds drawn by the graphics card (WebGL fragment shaders), in any tint.

// A design's fragment shader and the most pixels it draws per frame; larger screens are scaled up from that.
export type ShaderSource = { fragment: string; maxPixels: number };

export type ShaderDesign = { id: string; name: string; tints: string[]; shader: ShaderSource };

const FULL_HD_PIXELS = 1920 * 1080;
const QUAD_HD_PIXELS = 2560 * 1440;
const SOFT_PIXELS = 1280 * 720;

// Shared by every design: the tint, time, noise, and the finishing tone curve.
const COMMON = `
precision highp float;
uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uGlow;
uniform vec3 uLight;

float hash(float value) {
  value = fract(value * 0.1031);
  value *= value + 33.33;
  value *= value + value;
  return fract(value);
}

float hash2(vec2 cell) {
  vec3 mixed = fract(vec3(cell.xyx) * 0.1031);
  mixed += dot(mixed, mixed.yzx + 33.33);
  return fract((mixed.x + mixed.y) * mixed.z);
}

float noise(vec2 point) {
  vec2 cell = floor(point);
  vec2 offset = fract(point);
  vec2 eased = offset * offset * (3.0 - 2.0 * offset);
  return mix(
    mix(hash2(cell), hash2(cell + vec2(1.0, 0.0)), eased.x),
    mix(hash2(cell + vec2(0.0, 1.0)), hash2(cell + vec2(1.0, 1.0)), eased.x),
    eased.y
  );
}

float fbm(vec2 point) {
  float total = 0.0;
  float weight = 0.5;
  for (int octave = 0; octave < 4; octave++) {
    total += weight * noise(point);
    point = mat2(1.6, 1.2, -1.2, 1.6) * point + vec2(11.3, 7.7);
    weight *= 0.5;
  }
  return total;
}

// The screen's height runs from -0.5 to 0.5 and its width as far as its shape allows.
vec2 centered() {
  return (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;
}

// Soft highlights, a darker rim so words stay readable, and dithering against banding.
vec4 finish(vec3 color) {
  vec2 screen = gl_FragCoord.xy / uResolution - 0.5;
  color *= 1.0 - 0.38 * smoothstep(0.3, 0.75, length(screen));
  color = 1.0 - exp(-color * 1.5);
  color += (hash2(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;
  return vec4(color, 1.0);
}
`;

// Thin glowing streaks falling in three depths, brighter where they gather.
const LIGHTFALL = `
vec3 streakLayer(vec2 point, float depth) {
  float laneWidth = mix(0.02, 0.009, depth);
  float lane = floor(point.x / laneWidth);
  float seed = depth * 91.0;
  if (hash(lane * 1.7 + seed) > mix(0.4, 0.55, depth)) return vec3(0.0);
  float shift = (hash(lane * 3.1 + seed) - 0.5) * 0.5;
  float across = (fract(point.x / laneWidth) - 0.5 - shift) * laneWidth;
  float speed = mix(0.13, 0.05, depth) * mix(0.75, 1.3, hash(lane * 5.3 + seed));
  float period = mix(0.8, 2.0, hash(lane * 7.9 + seed));
  float trail = mix(0.1, 0.42, hash(lane * 2.3 + seed)) * mix(1.0, 0.6, depth);
  float along = fract((point.y + uTime * speed) / period + hash(lane * 9.1 + seed)) * period;
  float width = mix(0.0015, 0.0008, depth);
  float core = exp(-pow(across / width, 2.0));
  float halo = exp(-abs(across) / (width * 6.0)) * 0.3;
  float brightness = mix(1.1, 0.45, depth) * mix(0.45, 1.2, hash(lane * 4.7 + seed));
  vec3 color = mix(uGlow, uLight, hash(lane * 6.1 + seed) * 0.85);
  return color * (core + halo) * (exp(-along / trail) + exp(-along * 70.0) * 0.8) * brightness;
}

void main() {
  vec2 point = centered();
  vec3 color = mix(uDeep, uMid, 0.08 + 0.22 * smoothstep(-0.5, 0.6, point.y));
  float cluster = smoothstep(0.35, 0.9, noise(vec2(point.x * 1.6, (point.y + uTime * 0.04) * 1.1)));
  color += uGlow * cluster * 0.1;
  vec3 streaks = streakLayer(point, 1.0) + streakLayer(point + vec2(0.37, 0.0), 0.5) + streakLayer(point + vec2(0.71, 0.0), 0.0);
  color += streaks * (0.15 + cluster * 2.0);
  gl_FragColor = finish(color);
}
`;

// A glowing horizon low on the screen, its line and a soft sun drifting slowly.
const HORIZON = `
void main() {
  vec2 point = centered();
  float drift = uTime * 0.04;
  float bend = 0.05 * sin(point.x * 1.3 + uTime * 0.11) + 0.1 * (fbm(vec2(point.x * 0.7 + drift, drift * 0.6)) - 0.5);
  float height = point.y + 0.17 - bend;
  vec3 sky = mix(uGlow * 0.85, uMid, smoothstep(0.0, 0.22, height));
  sky = mix(sky, uDeep, smoothstep(0.18, 0.7, height));
  vec3 below = mix(uGlow * 0.85, uMid * 0.5, smoothstep(0.0, 0.08, -height));
  below = mix(below, uDeep, smoothstep(0.08, 0.35, -height));
  vec3 color = mix(below, sky, smoothstep(-0.004, 0.004, height));
  color += uLight * exp(-abs(height) * 34.0) * 0.55;
  vec2 sun = vec2(0.45 * sin(uTime * 0.025), -0.17 + 0.02);
  color += uLight * exp(-length((point - sun) * vec2(1.0, 1.7)) * 5.0) * 0.45;
  color += uGlow * 0.1 * fbm(vec2(point.x * 1.4 - uTime * 0.02, height * 7.0)) * smoothstep(0.5, 0.0, abs(height));
  gl_FragColor = finish(color);
}
`;

// Soft vertical columns of light sliding sideways at different speeds.
const COLUMNS = `
vec3 ramp(float value) {
  vec3 color = mix(uDeep * 0.4, uDeep, smoothstep(0.0, 0.2, value));
  color = mix(color, uMid, smoothstep(0.2, 0.42, value));
  color = mix(color, uGlow, smoothstep(0.42, 0.68, value));
  return mix(color, uLight, smoothstep(0.72, 0.95, value));
}

float bands(float position) {
  float cell = floor(position);
  float offset = fract(position);
  float eased = offset * offset * (3.0 - 2.0 * offset);
  return mix(hash(cell), hash(cell + 1.0), eased);
}

void main() {
  vec2 point = centered();
  float slide = uTime * 0.05;
  float wide = bands(point.x * 4.0 + slide + 80.0);
  float middle = bands(point.x * 9.0 + slide * 2.6);
  float fine = bands(point.x * 23.0 - slide * 4.5 + 40.0);
  float value = smoothstep(0.12, 1.05, wide * 0.5 + middle * 0.35 + fine * 0.25);
  float shimmer = 0.85 + 0.15 * sin(point.y * 3.0 + middle * 6.0 + uTime * 0.25);
  vec3 color = ramp(value) * shimmer * 0.85;
  color *= 0.7 + 0.3 * smoothstep(0.6, 0.0, abs(point.y));
  gl_FragColor = finish(color);
}
`;

// Streaks of light rushing outward from a bright middle, fanned out sideways.
const TUNNEL = `
vec3 rayLayer(vec2 stretched, float count, float seed) {
  float radius = length(stretched);
  float turn = atan(stretched.y, stretched.x) / 6.2831853 + 0.5;
  float ray = floor(turn * count);
  float across = fract(turn * count) - 0.5;
  float raySeed = hash(ray + seed);
  if (raySeed > 0.6) return vec3(0.0);
  float speed = mix(0.04, 0.1, hash(ray * 1.3 + seed + 13.0));
  float trail = mix(0.25, 0.6, hash(ray * 2.1 + seed + 7.0));
  float phase = fract(log(radius + 0.0001) * 0.7 - uTime * speed + raySeed * 7.0);
  float streak = smoothstep(0.0, trail, phase) * (1.0 - smoothstep(trail, trail + 0.03, phase));
  float line = exp(-pow(across * 3.2, 2.0) * 6.0);
  vec3 color = mix(uGlow, uLight, hash(ray * 3.7 + seed));
  return color * streak * line * smoothstep(0.03, 0.35, radius) * mix(0.6, 1.4, hash(ray * 5.9 + seed));
}

void main() {
  vec2 point = centered();
  vec2 stretched = point * vec2(1.0, 2.6);
  float radius = length(stretched);
  vec3 color = mix(uMid * 0.55, uDeep, smoothstep(0.0, 0.9, radius));
  color += rayLayer(stretched, 260.0, 0.0) + rayLayer(stretched, 170.0, 41.0) * 0.8;
  color += uLight * exp(-radius * 7.0) * 0.55 + uGlow * exp(-radius * 2.6) * 0.3;
  gl_FragColor = finish(color);
}
`;

// Drifting clouds, slowly drawing in toward a light at their middle.
const CLOUDS = `
float clouds(vec2 point) {
  vec2 warp = vec2(fbm(point + vec2(0.0, uTime * 0.02)), fbm(point + vec2(5.2, 1.3) - uTime * 0.015));
  return fbm(point + warp * 1.3);
}

void main() {
  vec2 point = centered();
  float radius = length(point * vec2(0.85, 1.0));
  float density = 0.0;
  float weights = 0.0;
  for (int layer = 0; layer < 2; layer++) {
    float phase = fract(uTime * 0.015 + float(layer) * 0.5);
    float weight = sin(phase * 3.14159);
    density += weight * clouds(point * exp2(-phase) * 3.2 + float(layer) * 7.3);
    weights += weight;
  }
  density /= weights;
  float light = exp(-radius * 2.2);
  float lit = smoothstep(0.35, 0.85, density);
  vec3 color = mix(uDeep, uMid, smoothstep(0.2, 0.8, density) * 0.8);
  color += uGlow * lit * lit * (0.15 + 1.3 * light);
  color += uLight * lit * lit * lit * light * 0.8;
  color += uLight * exp(-radius * 7.0) * 0.9 + uGlow * light * 0.12;
  gl_FragColor = finish(color);
}
`;

// A shining cross standing on a misty floor, with snow falling in front of it.
const CROSS = `
float boxDistance(vec2 point, vec2 halfSize) {
  vec2 edge = abs(point) - halfSize;
  return length(max(edge, 0.0)) + min(max(edge.x, edge.y), 0.0);
}

float crossDistance(vec2 point) {
  return min(boxDistance(point, vec2(0.02, 0.15)), boxDistance(point - vec2(0.0, 0.06), vec2(0.085, 0.02)));
}

float snowLayer(vec2 point, float depth) {
  float size = mix(0.06, 0.025, depth);
  vec2 moved = point + vec2(sin(uTime * 0.3 + point.y * 2.0 + depth * 5.0) * 0.015, uTime * mix(0.05, 0.02, depth));
  vec2 cell = floor(moved / size);
  if (hash2(cell + depth * 31.0) > 0.4) return 0.0;
  vec2 flake = vec2(hash2(cell + 5.0), hash2(cell + 9.0)) - 0.5;
  float distanceToFlake = length(fract(moved / size) - 0.5 - flake * 0.7) * size;
  float flakeSize = mix(0.0026, 0.0011, depth);
  return smoothstep(flakeSize, flakeSize * 0.2, distanceToFlake) * mix(0.8, 0.35, depth);
}

void main() {
  vec2 point = centered();
  float floorLine = -0.22;
  vec3 color = mix(uDeep, uMid * 0.55, smoothstep(0.5, floorLine, point.y));
  float ground = smoothstep(floorLine + 0.005, floorLine - 0.01, point.y);
  float mist = fbm(vec2(point.x * 3.0 + uTime * 0.03, point.y * 14.0));
  color = mix(color, mix(uMid * 0.7, uLight * 0.35, mist * 0.7), ground);
  float edge = max(crossDistance(point - vec2(0.0, floorLine + 0.15)), 0.0);
  float pulse = 0.92 + 0.08 * sin(uTime * 0.6);
  color += uLight * smoothstep(0.003, 0.0, edge) * 2.6;
  color += uLight * exp(-edge * 55.0) * 0.6 * pulse;
  color += uGlow * exp(-edge * 8.0) * 0.45 * pulse;
  color += uGlow * ground * exp(-abs(point.x) * 3.5) * exp(-(floorLine - point.y) * 9.0) * 0.6;
  color += uLight * exp(-abs(point.y - floorLine) * 45.0) * 0.12;
  color += uLight * (snowLayer(point, 0.0) + snowLayer(point, 0.5) + snowLayer(point, 1.0));
  gl_FragColor = finish(color);
}
`;

const shader = (body: string, maxPixels: number): ShaderSource => ({ fragment: COMMON + body, maxPixels });

export const SHADER_DESIGNS: ShaderDesign[] = [
  { id: "lightfall", name: "Lightfall", tints: ["gold", "sapphire", "silver", "teal", "violet", "rose", "emerald", "crimson"], shader: shader(LIGHTFALL, QUAD_HD_PIXELS) },
  { id: "horizon", name: "Horizon Glow", tints: ["rose", "gold", "crimson", "violet", "sapphire", "teal", "emerald", "silver"], shader: shader(HORIZON, FULL_HD_PIXELS) },
  { id: "columns", name: "Light Columns", tints: ["sapphire", "gold", "crimson", "violet", "teal", "rose", "emerald", "silver"], shader: shader(COLUMNS, FULL_HD_PIXELS) },
  { id: "tunnel", name: "Light Tunnel", tints: ["violet", "sapphire", "teal", "gold", "rose", "crimson", "emerald", "silver"], shader: shader(TUNNEL, QUAD_HD_PIXELS) },
  { id: "glory", name: "Cloud Glory", tints: ["gold", "silver", "rose", "sapphire", "violet", "teal", "crimson", "emerald"], shader: shader(CLOUDS, SOFT_PIXELS) },
  { id: "beacon", name: "Radiant Cross", tints: ["sapphire", "silver", "gold", "violet", "teal", "rose", "crimson", "emerald"], shader: shader(CROSS, FULL_HD_PIXELS) },
];
