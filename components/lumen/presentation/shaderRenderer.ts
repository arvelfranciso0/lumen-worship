import type { ShaderSource } from "../media/shaderDesigns";
import type { MotionTint } from "../media/motionBackgrounds";

const VERTEX_SOURCE = "attribute vec2 corner; void main() { gl_Position = vec4(corner, 0.0, 1.0); }";
// One triangle that covers the whole canvas.
const COVER_TRIANGLE = new Float32Array([-1, -1, 3, -1, -1, 3]);
const TINT_UNIFORMS = ["uDeep", "uMid", "uGlow", "uLight"] as const;

// Seconds into a design where its still frame is taken and its live drawing starts.
export const SHADER_START_SECONDS = 14;

export type ShaderProgram = {
  draw: (seconds: number, width: number, height: number, tint: MotionTint) => void;
  dispose: () => void;
};

const rgbOf = (hex: string): [number, number, number] =>
  [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255) as [number, number, number];

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Could not create a shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error("Shader did not compile: " + log);
  }
  return shader;
}

// Builds a design's program in a WebGL context; throws when the graphics card can't run it.
export function createShaderProgram(gl: WebGLRenderingContext, source: ShaderSource): ShaderProgram {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SOURCE);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, source.fragment);
  const program = gl.createProgram();
  if (!program) throw new Error("Could not create a shader program");
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("Shader did not link: " + gl.getProgramInfoLog(program));
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, COVER_TRIANGLE, gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "corner");
  const resolution = gl.getUniformLocation(program, "uResolution");
  const time = gl.getUniformLocation(program, "uTime");
  const tintLocations = TINT_UNIFORMS.map((name) => gl.getUniformLocation(program, name));
  return {
    draw: (seconds, width, height, tint) => {
      gl.viewport(0, 0, width, height);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(corner);
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(resolution, width, height);
      gl.uniform1f(time, seconds);
      [tint.deep, tint.mid, tint.glow, tint.light].forEach((hex, index) => gl.uniform3fv(tintLocations[index], rgbOf(hex)));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose: () => {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    },
  };
}

// Pixels to draw for a canvas shown at its CSS size, at most the design's limit.
export function renderSizeOf(cssWidth: number, cssHeight: number, pixelRatio: number, maxPixels: number): { width: number; height: number } {
  let width = Math.max(1, Math.round(cssWidth * pixelRatio));
  let height = Math.max(1, Math.round(cssHeight * pixelRatio));
  const pixels = width * height;
  if (pixels > maxPixels) {
    const shrink = Math.sqrt(maxPixels / pixels);
    width = Math.max(1, Math.round(width * shrink));
    height = Math.max(1, Math.round(height * shrink));
  }
  return { width, height };
}

const STILL_WIDTH = 640;
const STILL_HEIGHT = 360;
const STILL_QUALITY = 0.86;

type StillRequest = { key: string; source: ShaderSource; tint: MotionTint };

// A JPEG data URL as a short object URL, so each tile's style holds an address rather than the whole picture.
function objectUrlOf(dataUrl: string): string {
  const [header, base64] = dataUrl.split(",");
  const mimeType = header.match(/^data:([^;]+)/)?.[1] ?? "image/jpeg";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let byteIndex = 0; byteIndex < binary.length; byteIndex += 1) bytes[byteIndex] = binary.charCodeAt(byteIndex);
  return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
}

// Still frames by look id: an object URL of a JPEG, or "" when this computer can't draw them.
const stills = new Map<string, string>();
const queue: StillRequest[] = [];
const listeners = new Set<() => void>();
let stillContext: { gl: WebGLRenderingContext; canvas: HTMLCanvasElement; programs: Map<ShaderSource, ShaderProgram> } | null | undefined;
let drawScheduled = false;

function stillDrawer() {
  if (stillContext !== undefined) return stillContext;
  const canvas = document.createElement("canvas");
  canvas.width = STILL_WIDTH;
  canvas.height = STILL_HEIGHT;
  const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: false });
  stillContext = gl ? { gl, canvas, programs: new Map() } : null;
  return stillContext;
}

function drawNextStill() {
  drawScheduled = false;
  const request = queue.shift();
  if (!request) return;
  const drawer = stillDrawer();
  let still = "";
  if (drawer) {
    try {
      let program = drawer.programs.get(request.source);
      if (!program) {
        program = createShaderProgram(drawer.gl, request.source);
        drawer.programs.set(request.source, program);
      }
      program.draw(SHADER_START_SECONDS, STILL_WIDTH, STILL_HEIGHT, request.tint);
      still = objectUrlOf(drawer.canvas.toDataURL("image/jpeg", STILL_QUALITY));
    } catch (error) {
      console.error("[backgrounds] could not draw a still frame:", error);
    }
  }
  stills.set(request.key, still);
  listeners.forEach((listener) => listener());
  scheduleStills();
}

// Draws one waiting still at a time, so a full gallery never stalls the window.
function scheduleStills() {
  if (drawScheduled || queue.length === 0) return;
  drawScheduled = true;
  window.setTimeout(drawNextStill, 0);
}

// A look's still frame once drawn: a data URL, or "" when it can't be drawn here.
export const shaderStillOf = (key: string): string | undefined => stills.get(key);

export function requestShaderStill(key: string, source: ShaderSource, tint: MotionTint) {
  if (stills.has(key) || queue.some((request) => request.key === key)) return;
  queue.push({ key, source, tint });
  scheduleStills();
}

export function subscribeShaderStills(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
