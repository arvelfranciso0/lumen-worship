import type { Look } from "../data";
import { SHADER_DESIGNS, type ShaderSource } from "./shaderDesigns.ts";

// A color a moving background comes in: its dark base, a deeper mid tone, its glow and its brightest light.
export type MotionTint = { id: string; name: string; deep: string; mid: string; glow: string; light: string; scheme: string };

export const MOTION_TINTS: MotionTint[] = [
  { id: "gold", name: "Gold", deep: "#120b03", mid: "#3d2407", glow: "#f5a524", light: "#ffe3a3", scheme: "gold" },
  { id: "crimson", name: "Crimson", deep: "#130307", mid: "#4a0b19", glow: "#ef3b4f", light: "#ffc4ca", scheme: "rose" },
  { id: "emerald", name: "Emerald", deep: "#03110b", mid: "#0b3a26", glow: "#2fd08a", light: "#bff7dc", scheme: "green" },
  { id: "sapphire", name: "Sapphire", deep: "#030918", mid: "#0c2352", glow: "#3b82f6", light: "#c2d9ff", scheme: "blue" },
  { id: "violet", name: "Violet", deep: "#0b0416", mid: "#2c1254", glow: "#a855f7", light: "#e5ccff", scheme: "violet" },
  { id: "teal", name: "Teal", deep: "#031213", mid: "#0a383d", glow: "#22c5c5", light: "#b8f3ef", scheme: "ocean" },
  { id: "rose", name: "Rose", deep: "#16050f", mid: "#4a1233", glow: "#f472b6", light: "#ffd3e8", scheme: "redViolet" },
  { id: "silver", name: "Silver", deep: "#0a0b0e", mid: "#262a32", glow: "#a9b4c4", light: "#f3f6fa", scheme: "grayscale" },
];

const WIDTH = 1600;
const HEIGHT = 900;

type Random = () => number;
type DesignParts = { defs: string; body: string };

// A moving background design, drawn in any tint; `tints` lists its colors with its own first.
// It's drawn as an animated SVG, or by the graphics card when it has a shader.
export type MotionDesign = { id: string; name: string; tints: string[] } & (
  | { draw: (tint: MotionTint, random: Random) => DesignParts; shader?: undefined }
  | { shader: ShaderSource; draw?: undefined }
);
export type SvgMotionDesign = Extract<MotionDesign, { shader?: undefined }>;

// The same numbers every time for the same seed, so a design never changes between runs.
function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value: number) => Math.round(value * 10) / 10;
const between = (random: Random, low: number, high: number) => round(low + random() * (high - low));
const pick = <T,>(random: Random, options: T[]) => options[Math.floor(random() * options.length)];

const timing = (seconds: number, delay: number) => `dur="${round(seconds)}s" begin="${-round(delay)}s" repeatCount="indefinite"`;
const evenKeyTimes = (count: number) => Array.from({ length: count }, (_unused, index) => round((index / (count - 1)) * 1000) / 1000).join(";");
const smooth = (count: number) => `calcMode="spline" keyTimes="${evenKeyTimes(count)}" keySplines="${Array(count - 1).fill(".45 0 .55 1").join(";")}"`;

// An attribute that moves through the values and back to the start, eased.
const animate = (attribute: string, values: (string | number)[], seconds: number, delay = 0) =>
  `<animate attributeName="${attribute}" values="${values.join(";")}" ${timing(seconds, delay)} ${smooth(values.length)}/>`;
// An attribute that moves at an even speed, for things that wrap around.
const animateLinear = (attribute: string, values: (string | number)[], seconds: number, delay = 0, keyTimes?: string) =>
  `<animate attributeName="${attribute}" values="${values.join(";")}" ${timing(seconds, delay)}${keyTimes ? ` keyTimes="${keyTimes}"` : ""}/>`;
const moveThrough = (points: string[], seconds: number, delay = 0) =>
  `<animateTransform attributeName="transform" type="translate" values="${points.join(";")}" ${timing(seconds, delay)} ${smooth(points.length)}/>`;
const moveLinear = (points: string[], seconds: number, delay = 0, keyTimes?: string) =>
  `<animateTransform attributeName="transform" type="translate" values="${points.join(";")}" ${timing(seconds, delay)}${keyTimes ? ` keyTimes="${keyTimes}"` : ""}/>`;
const turn = (angles: number[], centerX: number, centerY: number, seconds: number, delay = 0, eased = true) =>
  `<animateTransform attributeName="transform" type="rotate" values="${angles.map((angle) => `${angle} ${centerX} ${centerY}`).join(";")}" ${timing(seconds, delay)}${eased ? " " + smooth(angles.length) : ""}/>`;

const stop = (offset: number, color: string, opacity = 1) => `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`;
const radial = (id: string, stops: string, attributes = "") => `<radialGradient id="${id}" ${attributes}>${stops}</radialGradient>`;
const linear = (id: string, stops: string, attributes = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${attributes}>${stops}</linearGradient>`;
// A soft round glow that fades to nothing at its edge.
const glowGradient = (id: string, color: string, opacity: number, core?: string) =>
  radial(id, (core ? stop(0, core, 1) + stop(0.3, color, opacity) : stop(0, color, opacity)) + stop(1, color, 0));
const fill = (paint: string) => `<rect width="${WIDTH}" height="${HEIGHT}" fill="${paint}"/>`;
// Darkens the edges so words in the middle stay readable.
const vignette = (tint: MotionTint) => ({
  defs: radial("vignette", stop(0.55, tint.deep, 0) + stop(1, tint.deep, 0.75), 'cx="50%" cy="50%" r="75%"'),
  body: fill("url(#vignette)"),
});

const wander = (random: Random, spread: number) =>
  ["0 0", `${between(random, -spread, spread)} ${between(random, -spread, spread)}`, `${between(random, -spread, spread)} ${between(random, -spread, spread)}`, "0 0"];

const embers: MotionDesign = {
  id: "embers", name: "Embers", tints: ["gold", "crimson", "rose", "violet", "sapphire", "emerald", "teal", "silver"],
  draw: (tint, random) => {
    const sparks = Array.from({ length: 46 }, () => {
      const x = between(random, 0, WIDTH);
      const seconds = between(random, 7, 16);
      const delay = random() * seconds;
      const drift = between(random, -90, 90);
      return `<circle cx="${x}" cy="${between(random, 40, HEIGHT)}" r="${round(3 + random() ** 2 * 13)}" fill="url(#spark)" opacity="${between(random, 0.4, 1)}">`
        + animateLinear("cy", [HEIGHT + 30, -30], seconds, delay)
        + animateLinear("opacity", [0, 1, 0.8, 0], seconds, delay)
        + animate("cx", [x, round(x + drift), x], seconds * 0.6, delay)
        + "</circle>";
    }).join("");
    return {
      defs: radial("bg", stop(0, tint.mid) + stop(1, tint.deep), 'cx="50%" cy="110%" r="85%"')
        + glowGradient("haze", tint.glow, 0.45) + glowGradient("spark", tint.glow, 0.9, tint.light),
      body: fill("url(#bg)")
        + `<ellipse cx="800" cy="960" rx="950" ry="380" fill="url(#haze)">${animate("opacity", [0.6, 1, 0.6], 9)}</ellipse>` + sparks,
    };
  },
};

const curtains: MotionDesign = {
  id: "curtains", name: "Curtains", tints: ["violet", "sapphire", "teal", "gold", "rose", "crimson", "emerald", "silver"],
  draw: (tint, random) => {
    const bands = Array.from({ length: 18 }, () => {
      const width = between(random, 24, 190);
      const opacity = between(random, 0.25, 0.75);
      return `<rect x="${between(random, -100, WIDTH)}" y="0" width="${width}" height="${HEIGHT}" fill="url(#${random() > 0.35 ? "band" : "bandLight"})" opacity="${opacity}">`
        + animate("opacity", [opacity, between(random, 0.05, 0.9), opacity], between(random, 6, 14), random() * 10)
        + moveThrough(["0 0", `${between(random, -120, 120)} 0`, "0 0"], between(random, 12, 26), random() * 20)
        + "</rect>";
    }).join("");
    const across = 'x1="0" y1="0" x2="1" y2="0"';
    return {
      defs: linear("bg", stop(0, tint.deep) + stop(0.5, tint.mid) + stop(1, tint.deep))
        + linear("band", stop(0, tint.glow, 0) + stop(0.5, tint.glow, 0.6) + stop(1, tint.glow, 0), across)
        + linear("bandLight", stop(0, tint.light, 0) + stop(0.5, tint.light, 0.45) + stop(1, tint.light, 0), across)
        + linear("fade", stop(0, tint.deep, 0.65) + stop(0.35, tint.deep, 0) + stop(0.7, tint.deep, 0) + stop(1, tint.deep, 0.9)),
      body: fill("url(#bg)") + bands + fill("url(#fade)"),
    };
  },
};

const starfall: MotionDesign = {
  id: "starfall", name: "Starfall", tints: ["sapphire", "violet", "teal", "silver", "gold", "rose", "crimson", "emerald"],
  draw: (tint, random) => {
    const stars = Array.from({ length: 110 }, () => {
      const opacity = between(random, 0.25, 0.95);
      const twinkle = random() > 0.55 ? animate("opacity", [opacity, 0.1, opacity], between(random, 2, 6), random() * 6) : "";
      return `<circle cx="${between(random, 0, WIDTH)}" cy="${between(random, 0, HEIGHT * 0.8)}" r="${between(random, 0.6, 2.2)}" fill="${tint.light}" opacity="${opacity}">${twinkle}</circle>`;
    }).join("");
    const falling = Array.from({ length: 9 }, (_unused, index) => {
      const startX = between(random, 100, 1300);
      const startY = between(random, -120, 250);
      const seconds = between(random, 5, 10);
      const delay = random() * seconds;
      const keyTimes = "0;0.08;0.3;0.38;1";
      return `<g opacity="${index < 2 ? 1 : 0}" transform="translate(${startX + 300} ${startY + 150})">`
        + `<line x1="0" y1="0" x2="-240" y2="-120" stroke="url(#trail)" stroke-width="2.5" stroke-linecap="round"/><circle r="3" fill="${tint.light}"/>`
        + moveLinear([`${startX} ${startY}`, `${startX + 760} ${startY + 380}`, `${startX + 760} ${startY + 380}`], seconds, delay, "0;0.38;1")
        + animateLinear("opacity", [0, 1, 1, 0, 0], seconds, delay, keyTimes)
        + "</g>";
    }).join("");
    return {
      defs: linear("bg", stop(0, tint.deep) + stop(0.65, tint.deep) + stop(1, tint.mid))
        + linear("trail", stop(0, tint.light, 1) + stop(1, tint.glow, 0), 'gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="-240" y2="-120"')
        + glowGradient("horizon", tint.glow, 0.35),
      body: fill("url(#bg)") + `<ellipse cx="800" cy="980" rx="1100" ry="300" fill="url(#horizon)"/>` + stars + falling,
    };
  },
};

const NAMES = [
  "JESUS", "SAVIOR", "REDEEMER", "KING OF KINGS", "PRINCE OF PEACE", "EMMANUEL", "LAMB OF GOD", "ALPHA &amp; OMEGA",
  "LIGHT OF THE WORLD", "GOOD SHEPHERD", "WONDERFUL COUNSELOR", "MIGHTY GOD", "HOLY ONE", "LORD OF LORDS", "BREAD OF LIFE",
  "THE WAY", "LION OF JUDAH", "MESSIAH", "FAITHFUL &amp; TRUE", "I AM", "LIVING WATER", "ROCK OF AGES", "HOPE OF GLORY",
];

const names: MotionDesign = {
  id: "names", name: "No Other Name", tints: ["crimson", "gold", "sapphire", "violet", "teal", "rose", "emerald", "silver"],
  draw: (tint, random) => {
    const rows = Array.from({ length: 11 }, (_unused, rowIndex) => {
      const words = Array.from({ length: 14 }, () => pick(random, NAMES));
      const spans = words.map((word) => {
        const bright = random() < 0.12;
        const lit = random() < 0.16 ? animate("fill-opacity", [0.08, 0.85, 0.08], between(random, 5, 11), random() * 11) : "";
        return `<tspan fill-opacity="${bright ? 0.7 : 0.09}">${word}${lit}</tspan><tspan fill-opacity="0.09">  ·  </tspan>`;
      }).join("");
      const shift = rowIndex % 2 === 0 ? -380 : 380;
      return `<text x="-700" y="${48 + rowIndex * 82}" font-family="Georgia, serif" font-size="50" letter-spacing="5" fill="${rowIndex % 4 === 1 ? tint.glow : tint.light}">${spans}`
        + moveThrough(["0 0", `${shift} 0`, "0 0"], between(random, 50, 80), random() * 60) + "</text>";
    }).join("");
    return {
      defs: radial("bg", stop(0, tint.mid) + stop(1, tint.deep), 'cx="50%" cy="45%" r="75%"') + glowGradient("spot", tint.glow, 0.35) + vignette(tint).defs,
      body: fill("url(#bg)")
        + `<ellipse cx="500" cy="450" rx="520" ry="380" fill="url(#spot)">${moveThrough(["0 0", "600 -60", "250 120", "0 0"], 40)}</ellipse>`
        + rows + vignette(tint).body,
    };
  },
};

// A thin wedge from a point, `angle` degrees off straight down and `spread` degrees wide.
function wedge(originX: number, originY: number, angle: number, spread: number, length: number): string {
  const corner = (degrees: number) => {
    const radians = (degrees * Math.PI) / 180;
    return `${round(originX + Math.sin(radians) * length)},${round(originY + Math.cos(radians) * length)}`;
  };
  return `${originX},${originY} ${corner(angle - spread / 2)} ${corner(angle + spread / 2)}`;
}

const rays: MotionDesign = {
  id: "rays", name: "Light Rays", tints: ["gold", "silver", "sapphire", "teal", "violet", "rose", "emerald", "crimson"],
  draw: (tint, random) => {
    const beams = Array.from({ length: 15 }, () => {
      const opacity = between(random, 0.3, 0.9);
      return `<polygon points="${wedge(800, -140, between(random, -62, 62), between(random, 2, 7), 1500)}" fill="url(#ray)" opacity="${opacity}">`
        + animate("opacity", [opacity, between(random, 0.1, 0.5), opacity], between(random, 5, 12), random() * 12) + "</polygon>";
    }).join("");
    const dust = Array.from({ length: 34 }, () =>
      `<circle cx="${between(random, 200, 1400)}" cy="${between(random, 50, 850)}" r="${between(random, 1, 2.6)}" fill="${tint.light}" opacity="${between(random, 0.2, 0.7)}">`
      + moveThrough(wander(random, 60), between(random, 14, 30), random() * 30) + "</circle>").join("");
    return {
      defs: radial("bg", stop(0, tint.mid) + stop(1, tint.deep), 'cx="50%" cy="0%" r="100%"')
        + radial("ray", stop(0, tint.light, 0.55) + stop(0.45, tint.glow, 0.22) + stop(1, tint.glow, 0), 'gradientUnits="userSpaceOnUse" cx="800" cy="-140" r="1250"'),
      body: fill("url(#bg)") + `<g>${beams}${turn([-7, 7, -7], 800, -140, 26)}</g>` + dust,
    };
  },
};

// A wavy band across the screen; the same random numbers give the same commands, so `d` can move between shapes.
function bandPath(random: Random, top: number, thickness: number): string {
  const points = Array.from({ length: 6 }, (_unused, index) => ({ x: -200 + index * 400, y: top + between(random, -110, 110) }));
  const edge = (offset: number, list: typeof points) => list.map((point, index) => {
    if (index === 0) return "";
    const previous = list[index - 1];
    const middle = round((previous.x + point.x) / 2);
    return ` C${middle},${previous.y + offset} ${middle},${point.y + offset} ${point.x},${point.y + offset}`;
  }).join("");
  const reversed = [...points].reverse();
  return `M${points[0].x},${points[0].y}${edge(0, points)} L${reversed[0].x},${reversed[0].y + thickness}${edge(thickness, reversed)} Z`;
}

const aurora: MotionDesign = {
  id: "aurora", name: "Aurora", tints: ["emerald", "teal", "violet", "sapphire", "rose", "gold", "crimson", "silver"],
  draw: (tint, random) => {
    const bands = [0, 1, 2].map((bandIndex) => {
      const top = 180 + bandIndex * 110;
      const thickness = between(random, 160, 260);
      const shapes = [0, 1, 2].map(() => bandPath(random, top, thickness));
      return `<path d="${shapes[0]}" fill="url(#${bandIndex === 1 ? "bandLight" : "band"})" opacity="${between(random, 0.45, 0.8)}">`
        + animate("d", [...shapes, shapes[0]], between(random, 16, 26), random() * 20)
        + animate("opacity", [0.7, 0.35, 0.8, 0.7], between(random, 9, 15), random() * 10) + "</path>";
    }).join("");
    const stars = Array.from({ length: 70 }, () =>
      `<circle cx="${between(random, 0, WIDTH)}" cy="${between(random, 0, HEIGHT)}" r="${between(random, 0.5, 1.8)}" fill="${tint.light}" opacity="${between(random, 0.2, 0.8)}"/>`).join("");
    return {
      defs: linear("bg", stop(0, tint.deep) + stop(0.55, tint.deep) + stop(1, tint.mid))
        + linear("band", stop(0, tint.glow, 0) + stop(0.45, tint.glow, 0.55) + stop(1, tint.glow, 0))
        + linear("bandLight", stop(0, tint.light, 0) + stop(0.5, tint.light, 0.35) + stop(1, tint.light, 0)),
      body: fill("url(#bg)") + stars + bands,
    };
  },
};

const bokeh: MotionDesign = {
  id: "bokeh", name: "Bokeh", tints: ["rose", "gold", "violet", "sapphire", "teal", "crimson", "emerald", "silver"],
  draw: (tint, random) => {
    const discs = Array.from({ length: 28 }, () => {
      const opacity = between(random, 0.3, 0.85);
      return `<circle cx="${between(random, -50, WIDTH + 50)}" cy="${between(random, -50, HEIGHT + 50)}" r="${round(30 + random() ** 1.5 * 150)}" fill="url(#${random() > 0.4 ? "disc" : "discLight"})" opacity="${opacity}">`
        + moveThrough(wander(random, 140), between(random, 18, 36), random() * 36)
        + animate("opacity", [opacity, between(random, 0.1, 0.5), opacity], between(random, 7, 14), random() * 14) + "</circle>";
    }).join("");
    const disc = (id: string, color: string) => radial(id, stop(0, color, 0.22) + stop(0.82, color, 0.34) + stop(0.95, color, 0.5) + stop(1, color, 0));
    return {
      defs: radial("bg", stop(0, tint.mid) + stop(1, tint.deep), 'cx="50%" cy="60%" r="80%"') + disc("disc", tint.glow) + disc("discLight", tint.light) + vignette(tint).defs,
      body: fill("url(#bg)") + discs + vignette(tint).body,
    };
  },
};

// A repeating wave from x = -wavelength across the screen and down past its bottom.
function wavePath(baseline: number, wavelength: number, height: number): string {
  let path = `M${-wavelength},${baseline} Q${-wavelength + wavelength / 4},${baseline - height} ${-wavelength / 2},${baseline}`;
  for (let x = 0; x <= WIDTH + wavelength; x += wavelength / 2) path += ` T${x},${baseline}`;
  return path + ` V${HEIGHT + 100} H${-wavelength} Z`;
}

const waves: MotionDesign = {
  id: "waves", name: "Waves", tints: ["teal", "sapphire", "violet", "emerald", "gold", "rose", "crimson", "silver"],
  draw: (tint, random) => {
    const layers = Array.from({ length: 5 }, (_unused, layerIndex) => {
      const wavelength = Math.round(between(random, 420, 760));
      const seconds = between(random, 9, 18) + layerIndex * 2;
      return `<path d="${wavePath(470 + layerIndex * 85, wavelength, between(random, 18, 48))}" fill="url(#water)" stroke="${tint.light}" stroke-opacity="0.25" stroke-width="1.5" opacity="${round(0.35 + layerIndex * 0.12)}">`
        + moveLinear(["0 0", `${layerIndex % 2 === 0 ? wavelength : -wavelength} 0`], seconds, random() * seconds) + "</path>";
    }).join("");
    return {
      defs: linear("bg", stop(0, tint.deep) + stop(0.5, tint.mid) + stop(1, tint.deep))
        + linear("water", stop(0, tint.glow, 0.5) + stop(0.4, tint.mid, 0.6) + stop(1, tint.deep, 0.95))
        + glowGradient("shine", tint.light, 0.3),
      body: fill("url(#bg)") + `<ellipse cx="800" cy="430" rx="700" ry="160" fill="url(#shine)">${animate("opacity", [0.7, 1, 0.7], 10)}</ellipse>` + layers,
    };
  },
};

// Calm water: a soft glow on the horizon and faint light drifting on the surface.
// Keeps the old Ripples id so songs that used it keep a background.
const ripples: MotionDesign = {
  id: "ripples", name: "Still Water", tints: ["sapphire", "teal", "silver", "violet", "gold", "emerald", "rose", "crimson"],
  draw: (tint, random) => {
    const horizon = 540;
    const glints = Array.from({ length: 16 }, () => {
      const y = between(random, horizon + 24, HEIGHT - 30);
      const depth = (y - horizon) / (HEIGHT - horizon);
      const opacity = between(random, 0.12, 0.32);
      return `<ellipse cx="${between(random, 160, 1440)}" cy="${y}" rx="${round(110 + depth * 380)}" ry="${round(1.5 + depth * 3.5)}" fill="${tint.light}" opacity="${opacity}">`
        + animate("opacity", [opacity, round(opacity * 0.3), opacity], between(random, 9, 18), random() * 18)
        + moveThrough(["0 0", `${between(random, -50, 50)} 0`, "0 0"], between(random, 22, 36), random() * 36) + "</ellipse>";
    }).join("");
    return {
      defs: linear("bg", stop(0, tint.deep) + stop(0.55, tint.mid) + stop(0.6, tint.mid) + stop(1, tint.deep))
        + glowGradient("horizon", tint.glow, 0.5, tint.light) + vignette(tint).defs,
      body: fill("url(#bg)")
        + `<ellipse cx="800" cy="${horizon}" rx="900" ry="120" fill="url(#horizon)" opacity="0.55">${animate("opacity", [0.45, 0.65, 0.45], 14)}</ellipse>`
        + glints + vignette(tint).body,
    };
  },
};

const cross: MotionDesign = {
  id: "cross", name: "Cross Light", tints: ["gold", "crimson", "silver", "sapphire", "violet", "teal", "rose", "emerald"],
  draw: (tint, random) => {
    const beams = Array.from({ length: 28 }, (_unused, beamIndex) =>
      `<polygon points="${wedge(800, 420, beamIndex * (360 / 28) + between(random, -3, 3), between(random, 1.5, 4), 1100)}" fill="url(#beam)" opacity="${between(random, 0.3, 0.9)}"/>`).join("");
    return {
      defs: radial("bg", stop(0, tint.mid) + stop(1, tint.deep), 'cx="50%" cy="47%" r="75%"') + glowGradient("halo", tint.glow, 0.55, tint.light)
        + radial("beam", stop(0, tint.light, 0.4) + stop(0.5, tint.glow, 0.12) + stop(1, tint.glow, 0), 'gradientUnits="userSpaceOnUse" cx="800" cy="420" r="1000"')
        + linear("wood", stop(0, tint.light, 0.85) + stop(1, tint.glow, 0.6)),
      body: fill("url(#bg)") + `<g>${beams}${turn([0, 360], 800, 420, 160, 0, false)}</g>`
        + `<ellipse cx="800" cy="420" rx="330" ry="330" fill="url(#halo)">${animate("opacity", [0.55, 1, 0.55], 7)}</ellipse>`
        + `<g opacity="0.32"><rect x="780" y="230" width="40" height="420" rx="4" fill="url(#wood)"/><rect x="680" y="320" width="240" height="40" rx="4" fill="url(#wood)"/></g>`,
    };
  },
};

const fireflies: MotionDesign = {
  id: "fireflies", name: "Fireflies", tints: ["emerald", "gold", "teal", "sapphire", "violet", "rose", "crimson", "silver"],
  draw: (tint, random) => {
    const flies = Array.from({ length: 42 }, () => {
      const x = between(random, 40, WIDTH - 40);
      const y = between(random, 120, HEIGHT - 20);
      return `<g transform="translate(0 0)"><circle cx="${x}" cy="${y}" r="${between(random, 16, 34)}" fill="url(#fly)"/><circle cx="${x}" cy="${y}" r="2" fill="${tint.light}"/>`
        + moveThrough(wander(random, 110), between(random, 14, 28), random() * 28)
        + animate("opacity", [0.2, 1, 0.3, 0.9, 0.2], between(random, 3, 7), random() * 7) + "</g>";
    }).join("");
    return {
      defs: radial("bg", stop(0, tint.mid) + stop(1, tint.deep), 'cx="50%" cy="100%" r="90%"') + glowGradient("fly", tint.glow, 0.6, tint.light),
      body: fill("url(#bg)") + flies,
    };
  },
};

const mist: MotionDesign = {
  id: "mist", name: "Mist", tints: ["silver", "sapphire", "violet", "teal", "emerald", "gold", "rose", "crimson"],
  draw: (tint, random) => {
    const clouds = Array.from({ length: 12 }, () => {
      const drift = between(random, 150, 320);
      return `<ellipse cx="${between(random, 0, WIDTH)}" cy="${between(random, 150, 850)}" rx="${between(random, 300, 700)}" ry="${between(random, 80, 200)}" fill="url(#mistGlow)" opacity="${between(random, 0.4, 0.9)}">`
        + moveThrough([`${-drift} 0`, `${drift} 0`, `${-drift} 0`], between(random, 30, 60), random() * 60)
        + animate("opacity", [0.4, 0.9, 0.4], between(random, 10, 20), random() * 20) + "</ellipse>";
    }).join("");
    return {
      defs: linear("bg", stop(0, tint.deep) + stop(1, tint.mid)) + glowGradient("mistGlow", tint.light, 0.22) + glowGradient("moon", tint.glow, 0.4),
      body: fill("url(#bg)") + `<ellipse cx="1150" cy="180" rx="360" ry="300" fill="url(#moon)"/>` + clouds,
    };
  },
};

const hexagons: MotionDesign = {
  id: "hexagons", name: "Hexagons", tints: ["teal", "sapphire", "violet", "gold", "emerald", "crimson", "rose", "silver"],
  draw: (tint, random) => {
    const size = 62;
    const across = Math.sqrt(3) * size;
    const cells: string[] = [];
    for (let row = -1; row * size * 1.5 < HEIGHT + size; row++) {
      for (let column = -1; column * across < WIDTH + across; column++) {
        const centerX = column * across + (row % 2 === 0 ? 0 : across / 2);
        const centerY = row * size * 1.5;
        const corners = Array.from({ length: 6 }, (_unused, cornerIndex) => {
          const radians = (Math.PI / 3) * cornerIndex + Math.PI / 6;
          return `${round(centerX + Math.cos(radians) * (size - 3))},${round(centerY + Math.sin(radians) * (size - 3))}`;
        }).join(" ");
        const lit = random() < 0.22;
        const glow = lit ? animate("fill-opacity", [0, between(random, 0.2, 0.45), 0], between(random, 4, 10), random() * 10) : "";
        cells.push(`<polygon points="${corners}" fill="${tint.glow}" fill-opacity="${lit && random() < 0.4 ? 0.25 : 0}">${glow}</polygon>`);
      }
    }
    return {
      defs: radial("bg", stop(0, tint.mid) + stop(1, tint.deep), 'cx="50%" cy="50%" r="75%"')
        + linear("sweep", stop(0, tint.light, 0) + stop(0.5, tint.light, 0.12) + stop(1, tint.light, 0), 'x1="0" y1="0" x2="1" y2="0"') + vignette(tint).defs,
      body: fill("url(#bg)") + `<g stroke="${tint.glow}" stroke-opacity="0.2" stroke-width="1.5">${cells.join("")}</g>`
        + `<rect x="-600" y="0" width="600" height="${HEIGHT}" fill="url(#sweep)">${moveLinear(["0 0", `${WIDTH + 600} 0`], 14)}</rect>`
        + vignette(tint).body,
    };
  },
};

const dust: MotionDesign = {
  id: "dust", name: "Dust in Light", tints: ["gold", "silver", "teal", "sapphire", "rose", "violet", "emerald", "crimson"],
  draw: (tint, random) => {
    const specks = Array.from({ length: 95 }, () => {
      const opacity = between(random, 0.2, 0.9);
      return `<circle cx="${between(random, 0, WIDTH)}" cy="${between(random, 0, HEIGHT)}" r="${between(random, 0.8, 2.8)}" fill="${tint.light}" opacity="${opacity}">`
        + moveThrough(wander(random, 50), between(random, 12, 30), random() * 30)
        + animate("opacity", [opacity, 0.1, opacity], between(random, 3, 8), random() * 8) + "</circle>";
    }).join("");
    return {
      defs: linear("bg", stop(0, tint.mid) + stop(1, tint.deep), 'x1="0" y1="0" x2="1" y2="1"')
        + linear("beam", stop(0, tint.light, 0.4) + stop(1, tint.glow, 0), 'x1="0" y1="0" x2="0.6" y2="1"'),
      body: fill("url(#bg)") + `<polygon points="150,-60 560,-60 1550,960 820,960" fill="url(#beam)" opacity="0.6">${animate("opacity", [0.4, 0.75, 0.4], 11)}</polygon>` + specks,
    };
  },
};

const sunrise: MotionDesign = {
  id: "sunrise", name: "Sunrise", tints: ["gold", "rose", "crimson", "violet", "teal", "sapphire", "emerald", "silver"],
  draw: (tint, random) => {
    const beams = Array.from({ length: 20 }, (_unused, beamIndex) =>
      `<polygon points="${wedge(800, 700, 90 + beamIndex * 9 + between(random, -2, 2), between(random, 2, 5), 1100)}" fill="url(#beam)" opacity="${between(random, 0.3, 0.8)}"/>`).join("");
    const streaks = Array.from({ length: 8 }, () =>
      `<ellipse cx="${between(random, 0, WIDTH)}" cy="${between(random, 420, 680)}" rx="${between(random, 260, 600)}" ry="${between(random, 6, 18)}" fill="${tint.light}" opacity="${between(random, 0.08, 0.22)}">`
      + moveThrough(["0 0", `${between(random, -200, 200)} 0`, "0 0"], between(random, 30, 60), random() * 60) + "</ellipse>").join("");
    return {
      defs: linear("bg", stop(0, tint.deep) + stop(0.55, tint.mid) + stop(0.78, tint.glow) + stop(1, tint.deep))
        + glowGradient("sun", tint.glow, 0.8, tint.light) + glowGradient("halo", tint.glow, 0.45)
        + radial("beam", stop(0, tint.light, 0.35) + stop(1, tint.glow, 0), 'gradientUnits="userSpaceOnUse" cx="800" cy="700" r="1000"')
        + linear("ground", stop(0, tint.mid) + stop(1, tint.deep)),
      body: fill("url(#bg)") + `<g>${beams}${turn([-4, 4, -4], 800, 700, 30)}</g>`
        + `<ellipse cx="800" cy="700" rx="620" ry="420" fill="url(#halo)">${animate("opacity", [0.6, 1, 0.6], 9)}</ellipse>`
        + `<circle cx="800" cy="710" r="150" fill="url(#sun)">${animate("cy", [720, 690, 720], 24)}</circle>`
        + streaks + `<rect x="0" y="735" width="${WIDTH}" height="${HEIGHT - 735}" fill="url(#ground)"/>`,
    };
  },
};

const glass: MotionDesign = {
  id: "glass", name: "Stained Glass", tints: ["crimson", "sapphire", "gold", "violet", "emerald", "teal", "rose", "silver"],
  draw: (tint, random) => {
    const size = 130;
    const height = round(size * 0.866);
    const tiles: string[] = [];
    for (let row = 0; row * height < HEIGHT + height; row++) {
      for (let column = -1; column * (size / 2) < WIDTH + size; column++) {
        const left = column * (size / 2);
        const top = row * height;
        const pointsUp = (row + column) % 2 === 0;
        const points = pointsUp
          ? `${left},${top + height} ${left + size / 2},${top} ${left + size},${top + height}`
          : `${left},${top} ${left + size},${top} ${left + size / 2},${top + height}`;
        const opacity = between(random, 0.18, 0.55);
        const shimmer = random() < 0.25 ? animate("fill-opacity", [opacity, between(random, 0.05, 0.75), opacity], between(random, 5, 12), random() * 12) : "";
        tiles.push(`<polygon points="${points}" fill="${pick(random, [tint.glow, tint.glow, tint.light, tint.mid])}" fill-opacity="${opacity}">${shimmer}</polygon>`);
      }
    }
    return {
      defs: glowGradient("sweep", tint.light, 0.3) + vignette(tint).defs,
      body: fill(tint.deep) + `<g stroke="${tint.deep}" stroke-width="4">${tiles.join("")}</g>`
        + `<ellipse cx="0" cy="450" rx="520" ry="520" fill="url(#sweep)">${moveThrough(["-200 -100", "1800 100", "-200 -100"], 36)}</ellipse>`
        + `<rect width="${WIDTH}" height="${HEIGHT}" fill="${tint.deep}" opacity="0.35"/>` + vignette(tint).body,
    };
  },
};

const beams: MotionDesign = {
  id: "beams", name: "Stage Beams", tints: ["violet", "sapphire", "crimson", "teal", "gold", "rose", "emerald", "silver"],
  draw: (tint, random) => {
    const lights = Array.from({ length: 7 }, (_unused, beamIndex) => {
      const x = 160 + beamIndex * 213;
      const swing = between(random, 14, 26);
      const seconds = between(random, 7, 13);
      return `<polygon points="${x},960 ${x - 150},-120 ${x + 150},-120" fill="url(#${beamIndex % 2 === 0 ? "beam" : "beamLight"})" opacity="${between(random, 0.5, 0.9)}">`
        + turn([-swing, swing, -swing], x, 960, seconds, random() * seconds) + "</polygon>";
    }).join("");
    const up = 'x1="0" y1="1" x2="0" y2="0"';
    return {
      defs: linear("bg", stop(0, tint.deep) + stop(1, tint.mid))
        + linear("beam", stop(0, tint.glow, 0.6) + stop(1, tint.glow, 0), up) + linear("beamLight", stop(0, tint.light, 0.45) + stop(1, tint.light, 0), up)
        + glowGradient("haze", tint.glow, 0.4),
      body: fill("url(#bg)") + `<ellipse cx="800" cy="900" rx="1000" ry="260" fill="url(#haze)"/>` + lights,
    };
  },
};

const snow: MotionDesign = {
  id: "snow", name: "Snowfall", tints: ["silver", "sapphire", "teal", "crimson", "emerald", "gold", "violet", "rose"],
  draw: (tint, random) => {
    const flakes = Array.from({ length: 90 }, () => {
      const size = round(0.8 + random() ** 2 * 4.5);
      const x = between(random, 0, WIDTH);
      const seconds = round(22 - size * 2.6 + random() * 4);
      return `<circle cx="${x}" cy="${between(random, 0, HEIGHT)}" r="${size}" fill="${tint.light}" opacity="${between(random, 0.45, 0.95)}">`
        + animateLinear("cy", [-20, HEIGHT + 20], seconds, random() * seconds)
        + animate("cx", [x, round(x + between(random, -40, 40)), x], between(random, 4, 8), random() * 8) + "</circle>";
    }).join("");
    return {
      defs: linear("bg", stop(0, tint.deep) + stop(1, tint.mid)) + glowGradient("glow", tint.glow, 0.35),
      body: fill("url(#bg)") + `<ellipse cx="800" cy="980" rx="1000" ry="320" fill="url(#glow)"/>` + flakes,
    };
  },
};

const clouds: MotionDesign = {
  id: "clouds", name: "Clouds", tints: ["sapphire", "gold", "rose", "violet", "teal", "silver", "emerald", "crimson"],
  draw: (tint, random) => {
    const puffs = Array.from({ length: 9 }, () => {
      const seconds = between(random, 90, 160);
      const parts = Array.from({ length: 5 }, () =>
        `<ellipse cx="${between(random, 0, 380)}" cy="${between(random, -40, 40)}" rx="${between(random, 110, 220)}" ry="${between(random, 50, 95)}" fill="url(#puff)"/>`).join("");
      const y = between(random, 120, 760);
      return `<g transform="translate(${between(random, -300, WIDTH)} ${y})">${parts}`
        + moveLinear([`-700 ${y}`, `${WIDTH + 300} ${y}`], seconds, random() * seconds) + "</g>";
    }).join("");
    return {
      defs: linear("bg", stop(0, tint.deep) + stop(0.6, tint.mid) + stop(1, tint.glow)) + glowGradient("puff", tint.light, 0.2),
      body: fill("url(#bg)") + puffs,
    };
  },
};

// A gentle curve repeating every 800 across, drawn from one period before the screen to one after.
function flowPath(baseline: number, height: number, phase: number): string {
  let path = `M${-800 + phase},${baseline}`;
  for (let x = -800 + phase; x < WIDTH + 800; x += 800) {
    path += ` C${x + 200},${baseline - height} ${x + 200},${baseline - height} ${x + 400},${baseline} S${x + 600},${baseline + height} ${x + 800},${baseline}`;
  }
  return path;
}

const flow: MotionDesign = {
  id: "flow", name: "Flow", tints: ["teal", "violet", "sapphire", "gold", "rose", "emerald", "crimson", "silver"],
  draw: (tint, random) => {
    const lines = Array.from({ length: 22 }, (_unused, lineIndex) => {
      const path = flowPath(80 + lineIndex * 36 + between(random, -10, 10), between(random, 30, 110), between(random, 0, 400));
      const seconds = between(random, 22, 40);
      const color = lineIndex % 3 === 0 ? tint.light : tint.glow;
      const runSeconds = between(random, 5, 10);
      return `<g><path d="${path}" fill="none" stroke="${color}" stroke-opacity="${between(random, 0.15, 0.35)}" stroke-width="${between(random, 1, 2.4)}"/>`
        + `<path d="${path}" fill="none" stroke="${tint.light}" stroke-opacity="0.8" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="140 3200" stroke-dashoffset="${between(random, 0, 3340)}">`
        + animateLinear("stroke-dashoffset", [3340, 0], runSeconds, random() * runSeconds) + "</path>"
        + moveLinear(["0 0", `${lineIndex % 2 === 0 ? -800 : 800} 0`], seconds, random() * seconds) + "</g>";
    }).join("");
    return {
      defs: radial("bg", stop(0, tint.mid) + stop(1, tint.deep), 'cx="30%" cy="40%" r="90%"') + vignette(tint).defs,
      body: fill("url(#bg)") + lines + vignette(tint).body,
    };
  },
};

// Soft clouds of color drifting slowly through a still field of stars.
// Keeps the old Orbits id so songs that used it keep a background.
const orbits: MotionDesign = {
  id: "orbits", name: "Nebula", tints: ["violet", "gold", "sapphire", "teal", "rose", "crimson", "emerald", "silver"],
  draw: (tint, random) => {
    const clouds = Array.from({ length: 6 }, (_unused, cloudIndex) => {
      const opacity = between(random, 0.35, 0.7);
      return `<ellipse cx="${between(random, 150, 1450)}" cy="${between(random, 120, 780)}" rx="${between(random, 280, 520)}" ry="${between(random, 170, 320)}" fill="url(#${cloudIndex % 3 === 0 ? "cloudLight" : "cloud"})" opacity="${opacity}">`
        + moveThrough(wander(random, 90), between(random, 32, 56), random() * 56)
        + animate("opacity", [opacity, round(opacity * 0.6), opacity], between(random, 14, 24), random() * 24) + "</ellipse>";
    }).join("");
    const stars = Array.from({ length: 90 }, (_unused, starIndex) => {
      const opacity = between(random, 0.2, 0.8);
      const twinkle = starIndex % 8 === 0 ? animate("opacity", [opacity, 0.1, opacity], between(random, 6, 11), random() * 11) : "";
      return `<circle cx="${between(random, 0, WIDTH)}" cy="${between(random, 0, HEIGHT)}" r="${between(random, 0.5, 1.8)}" fill="${tint.light}" opacity="${opacity}">${twinkle}</circle>`;
    }).join("");
    return {
      defs: radial("bg", stop(0, tint.mid) + stop(1, tint.deep), 'cx="50%" cy="50%" r="75%"')
        + glowGradient("cloud", tint.glow, 0.42) + glowGradient("cloudLight", tint.light, 0.22) + vignette(tint).defs,
      body: fill("url(#bg)") + stars + clouds + vignette(tint).body,
    };
  },
};

const sparkle: MotionDesign = {
  id: "sparkle", name: "Sparkle", tints: ["gold", "silver", "rose", "violet", "sapphire", "teal", "crimson", "emerald"],
  draw: (tint, random) => {
    const stars = Array.from({ length: 44 }, () => {
      const size = round(6 + random() ** 2 * 26);
      const seconds = between(random, 2.5, 6);
      return `<g transform="translate(${between(random, 0, WIDTH)} ${between(random, 0, HEIGHT)})">`
        + `<path d="M0,${-size} Q0,0 ${size},0 Q0,0 0,${size} Q0,0 ${-size},0 Q0,0 0,${-size} Z" fill="${tint.light}" opacity="${between(random, 0.5, 1)}">`
        + `<animateTransform attributeName="transform" type="scale" values="0;1;0;0" keyTimes="0;0.25;0.5;1" ${timing(seconds, random() * seconds)}/></path></g>`;
    }).join("");
    const dots = Array.from({ length: 60 }, () =>
      `<circle cx="${between(random, 0, WIDTH)}" cy="${between(random, 0, HEIGHT)}" r="${between(random, 0.8, 2)}" fill="${tint.glow}" opacity="${between(random, 0.3, 0.8)}"/>`).join("");
    return {
      defs: radial("bg", stop(0, tint.mid) + stop(1, tint.deep), 'cx="50%" cy="40%" r="80%"') + glowGradient("soft", tint.glow, 0.3),
      body: fill("url(#bg)") + `<ellipse cx="800" cy="380" rx="700" ry="420" fill="url(#soft)"/>` + dots + stars,
    };
  },
};

const rain: MotionDesign = {
  id: "rain", name: "Glory Rain", tints: ["gold", "sapphire", "silver", "teal", "violet", "rose", "emerald", "crimson"],
  draw: (tint, random) => {
    const drops = Array.from({ length: 70 }, () => {
      const length = between(random, 60, 220);
      const seconds = between(random, 2.5, 6);
      const x = between(random, 0, WIDTH);
      return `<rect x="${x}" y="${between(random, -200, HEIGHT)}" width="${between(random, 1, 2.6)}" height="${length}" fill="url(#drop)" opacity="${between(random, 0.3, 0.9)}">`
        + animateLinear("y", [-length, HEIGHT], seconds, random() * seconds) + "</rect>";
    }).join("");
    return {
      defs: linear("bg", stop(0, tint.mid) + stop(1, tint.deep)) + linear("drop", stop(0, tint.light, 0) + stop(1, tint.light, 0.9)) + glowGradient("top", tint.glow, 0.45),
      body: fill("url(#bg)") + `<ellipse cx="800" cy="-60" rx="1000" ry="380" fill="url(#top)">${animate("opacity", [0.6, 1, 0.6], 8)}</ellipse>` + drops,
    };
  },
};

// Soft colored light washing slowly along the top and bottom edges, leaving the middle calm for the words.
// Keeps the old Horizon Grid id so songs that used it keep a background.
const grid: MotionDesign = {
  id: "grid", name: "Neon Glow", tints: ["violet", "rose", "teal", "sapphire", "crimson", "gold", "emerald", "silver"],
  draw: (tint, random) => {
    const washes = Array.from({ length: 6 }, (_unused, washIndex) => {
      const atTop = washIndex % 2 === 1;
      return `<ellipse cx="${100 + washIndex * 280}" cy="${atTop ? -70 : HEIGHT + 50}" rx="${between(random, 340, 520)}" ry="${between(random, 230, 320)}" fill="url(#${washIndex % 3 === 0 ? "washLight" : "wash"})" opacity="${between(random, 0.6, 0.95)}">`
        + moveThrough(["0 0", `${between(random, -220, 220)} 0`, "0 0"], between(random, 18, 30), random() * 30) + "</ellipse>";
    }).join("");
    return {
      defs: linear("bg", stop(0, tint.deep) + stop(0.5, tint.deep) + stop(1, tint.mid))
        + glowGradient("wash", tint.glow, 0.6) + glowGradient("washLight", tint.light, 0.35) + vignette(tint).defs,
      body: fill("url(#bg)") + washes
        + `<rect x="0" y="${HEIGHT - 4}" width="${WIDTH}" height="4" fill="${tint.glow}" opacity="0.5">${animate("opacity", [0.35, 0.6, 0.35], 10)}</rect>`
        + vignette(tint).body,
    };
  },
};

export const MOTION_DESIGNS: MotionDesign[] = [
  ...SHADER_DESIGNS, embers, curtains, starfall, names, rays, aurora, bokeh, waves, ripples, cross, fireflies, mist,
  hexagons, dust, sunrise, glass, beams, snow, clouds, flow, orbits, sparkle, rain, grid,
];

const MOTION_PREFIX = "motion-";

export const motionLookId = (designId: string, tintId: string) => MOTION_PREFIX + designId + "-" + tintId;
export const isMotionLookId = (lookId: string) => lookId.startsWith(MOTION_PREFIX);

// The design and tint a moving background's id names, or null for any other background.
export function motionPartsOf(lookId: string | undefined): { design: MotionDesign; tint: MotionTint } | null {
  if (!lookId || !isMotionLookId(lookId)) return null;
  const rest = lookId.slice(MOTION_PREFIX.length);
  const tint = MOTION_TINTS.find((candidate) => rest.endsWith("-" + candidate.id));
  const design = tint && MOTION_DESIGNS.find((candidate) => candidate.id === rest.slice(0, -tint.id.length - 1));
  return design && tint ? { design, tint } : null;
}

// Single quotes and a few escapes keep the data URL small; only these characters break it.
const svgUrl = (svg: string) => `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/[<>#%{}\n&]/g, encodeURIComponent)}")`;
const withoutAnimation = (svg: string) => svg.replace(/<animate(Transform)?\b[^>]*\/>/g, "");

function seedOf(text: string): number {
  let hash = 2166136261;
  for (const character of text) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return hash >>> 0;
}

// A design drawn in a tint as an animated SVG; idPrefix keeps its gradients apart from others on the same page.
export function motionSvgOf(design: SvgMotionDesign, tint: MotionTint, idPrefix = ""): string {
  const parts = design.draw(tint, seededRandom(seedOf(design.id)));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="xMidYMid slice"><defs>${parts.defs}</defs>${parts.body}</svg>`;
  return idPrefix ? svg.replace(/ id="/g, ` id="${idPrefix}`).replace(/url\(#/g, `url(#${idPrefix}`) : svg;
}

// What a shader design shows before its first frame is drawn, or where it can't be.
const shaderFallback = (tint: MotionTint) =>
  `radial-gradient(ellipse at 50% 45%, ${tint.mid} 0%, ${tint.deep} 70%), ${tint.deep}`;

function motionLook(design: MotionDesign, tint: MotionTint): Look {
  const ownTint = design.tints[0] === tint.id;
  const name = ownTint ? design.name : design.name + " · " + tint.name;
  if (design.shader) {
    const fallback = shaderFallback(tint);
    return { id: motionLookId(design.id, tint.id), name, kind: "Motion", swatch: fallback, css: fallback, still: fallback };
  }
  const svg = motionSvgOf(design, tint);
  const css = (source: string) => `${svgUrl(source)} center / cover no-repeat, ${tint.deep}`;
  const still = css(withoutAnimation(svg));
  return { id: motionLookId(design.id, tint.id), name, kind: "Motion", swatch: still, css: css(svg), still };
}

// Every moving background in every tint; each design's own tint comes first.
export const MOTION_LOOKS: Look[] = MOTION_DESIGNS.flatMap((design) =>
  design.tints.map((tintId) => motionLook(design, MOTION_TINTS.find((tint) => tint.id === tintId)!)));

// A design in its own tint, the one the background pickers offer.
export const isOwnTintLookId = (lookId: string) => {
  const parts = motionPartsOf(lookId);
  return !parts || parts.design.tints[0] === parts.tint.id;
};
