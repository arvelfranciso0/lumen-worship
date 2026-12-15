import type { Section, SlideTextBox } from "../data";
import { newTextBox } from "./slideDesign.ts";
import { tableText } from "./slideShapes.ts";
import { colorSchemeById } from "./themeColors.ts";
import {
  accentBar, bulleted, circleAt, eyebrow, KJV_NOTE, palette, rule, shapeBox, slide, subtitleOf, textBox, verseSize,
  type BoxSpec, type SermonDetails, type SermonTemplate,
} from "./templateParts.ts";

const VERSE_PLACEHOLDER = "Paste the verse here (Insert → Bible Verses)";
const REFERENCE_PLACEHOLDER = "Book 1:1";
const PHOTO_NOTE = "Add a photo with Insert → Picture and drag it over the frame.";

// ---- Youth Night: big type, a slanted color block, numbers in circles and tilted cards ----

const YOUTH = palette("midnight", "yellow", 0, { heading: "bebas", body: "poppins" }, "#ffffff", "#d4d4d8");
const ON_YELLOW = "#141414";

function youthTitle(details: SermonDetails): Section {
  return slide(YOUTH, "Title", [
    shapeBox(YOUTH, "parallelogram", { x: 56, y: 0, w: 44, h: 100, fill: YOUTH.accent }),
    shapeBox(YOUTH, "star", { ...circleAt(80, 50, 18), fill: ON_YELLOW, rotation: 12 }),
    eyebrow(YOUTH, "YOUTH NIGHT", { x: 6, y: 24, w: 48, h: 6 }),
    textBox(YOUTH, { text: details.title, x: 6, y: 31, w: 52, h: 36, fontSize: 16, font: YOUTH.heading, verticalAlign: "top", placeholder: "Sermon title" }),
    accentBar(YOUTH, { x: 6, y: 69, w: 12, h: 1.2 }),
    textBox(YOUTH, { text: subtitleOf(details), x: 6, y: 73, w: 50, h: 8, fontSize: 3.4, color: YOUTH.soft, placeholder: "Preacher · date" }),
  ]);
}

function youthQuestion(label: string, kicker: string, placeholder: string): Section {
  return slide(YOUTH, label, [
    textBox(YOUTH, { text: "?", x: 2, y: 0, w: 34, h: 100, fontSize: 60, align: "center", font: YOUTH.heading, color: YOUTH.accent }),
    eyebrow(YOUTH, kicker.toUpperCase(), { x: 40, y: 26, w: 54, h: 6 }),
    textBox(YOUTH, { x: 40, y: 33, w: 54, h: 40, fontSize: 7.5, font: YOUTH.heading, verticalAlign: "top", placeholder }),
  ]);
}

// A tilted yellow band across the slide with the line on it.
function youthBand(label: string, kicker: string, placeholder: string): Section {
  return slide(YOUTH, label, [
    eyebrow(YOUTH, kicker.toUpperCase(), { x: 10, y: 20, w: 80, h: 6, align: "center" }),
    shapeBox(YOUTH, "rect", { x: 0, y: 31, w: 100, h: 38, fill: YOUTH.accent, rotation: -2 }),
    textBox(YOUTH, { x: 6, y: 33, w: 88, h: 34, fontSize: 9, align: "center", font: YOUTH.heading, color: ON_YELLOW, rotation: -2, placeholder }),
  ]);
}

function youthPoint(number: number): Section {
  return slide(YOUTH, "Point " + number, [
    shapeBox(YOUTH, "ellipse", { ...circleAt(17, 42, 22), fill: YOUTH.accent, text: String(number), fontSize: 16, font: YOUTH.heading, color: ON_YELLOW }),
    eyebrow(YOUTH, "POINT " + number, { x: 34, y: 22, w: 60, h: 6 }),
    textBox(YOUTH, { x: 34, y: 29, w: 60, h: 20, fontSize: 8, font: YOUTH.heading, verticalAlign: "top", placeholder: "Main point " + number }),
    textBox(YOUTH, { x: 34, y: 52, w: 60, h: 32, fontSize: 3.8, color: YOUTH.soft, verticalAlign: "top", paragraphs: bulleted(1), placeholder: "Scripture, a story or an example" }),
  ]);
}

function youthGroups(): Section {
  const cards = [
    { title: "TALK", placeholder: "A question to discuss", fill: YOUTH.accent, rotation: -4 },
    { title: "PRAY", placeholder: "What to pray for together", fill: "#ffffff", rotation: 3 },
    { title: "DO", placeholder: "One thing to try this week", fill: YOUTH.accent, rotation: -2 },
  ];
  return slide(YOUTH, "Small Groups", [
    textBox(YOUTH, { text: "SMALL GROUPS", x: 6, y: 7, w: 88, h: 14, fontSize: 8, font: YOUTH.heading }),
    ...cards.flatMap((card, cardIndex) => {
      const left = 6 + cardIndex * 31;
      return [
        shapeBox(YOUTH, "roundRect", { x: left, y: 28, w: 26, h: 60, fill: card.fill, rotation: card.rotation }),
        textBox(YOUTH, { text: card.title, x: left + 2, y: 32, w: 22, h: 12, fontSize: 7, align: "center", font: YOUTH.heading, color: ON_YELLOW, rotation: card.rotation }),
        textBox(YOUTH, { x: left + 2, y: 46, w: 22, h: 38, fontSize: 3.4, align: "center", verticalAlign: "top", color: ON_YELLOW, rotation: card.rotation, placeholder: card.placeholder }),
      ];
    }),
  ]);
}

function youthVerse(label: string, tag: string, reference: string, verse: string, note?: string): Section {
  return slide(YOUTH, label, [
    shapeBox(YOUTH, "parallelogram", { x: 6, y: 14, w: 22, h: 8, fill: YOUTH.accent, text: tag, fontSize: 3, bold: true, spacing: 3, color: ON_YELLOW }),
    textBox(YOUTH, { text: verse, x: 6, y: 27, w: 66, h: 46, fontSize: verseSize(verse, 4.8), placeholder: VERSE_PLACEHOLDER }),
    accentBar(YOUTH, { x: 6, y: 76, w: 1, h: 10 }),
    textBox(YOUTH, { text: reference, x: 9, y: 76, w: 60, h: 10, fontSize: 4.4, font: YOUTH.heading, color: YOUTH.accent, placeholder: REFERENCE_PLACEHOLDER }),
    shapeBox(YOUTH, "star", { ...circleAt(86, 40, 16), fill: YOUTH.accent, rotation: 15 }),
  ], note);
}

function youthEnd(): Section {
  return slide(YOUTH, "See You", [
    ...[6, 15, 24].map((left) => shapeBox(YOUTH, "chevron", { x: left, y: 40, w: 9, h: 20, fill: YOUTH.accent })),
    textBox(YOUTH, { text: "SEE YOU NEXT WEEK", x: 38, y: 34, w: 58, h: 20, fontSize: 10, font: YOUTH.heading }),
    textBox(YOUTH, { x: 38, y: 56, w: 58, h: 10, fontSize: 3.8, color: YOUTH.soft, placeholder: "Next week's date, time or event" }),
  ]);
}

// ---- Baptism Sunday: ripples of rings, circles in a row and lots of calm space ----

const BAPTISM = palette("glacier", "ocean", 1, { heading: "poppins", body: "inter" }, "#f0fdfa", "#a5f3fc");
const ON_CYAN = "#062a33";

function ripples(centerX: number, centerY: number, widths: number[]): SlideTextBox[] {
  return widths.map((width, ringIndex) => shapeBox(BAPTISM, "ellipse", {
    ...circleAt(centerX, centerY, width), outlineColor: BAPTISM.accent, outlineWidth: Math.max(0.3, 1.2 - ringIndex * 0.35),
    ...(ringIndex === widths.length - 1 ? { outlineDash: "dot" as const } : {}),
  }));
}

function baptismTitle(details: SermonDetails): Section {
  return slide(BAPTISM, "Title", [
    shapeBox(BAPTISM, "ellipse", { ...circleAt(78, 50, 10), fill: BAPTISM.accent, effect: "glow" }),
    ...ripples(78, 50, [22, 33, 44]),
    eyebrow(BAPTISM, "BAPTISM SUNDAY", { x: 8, y: 28, w: 52, h: 6 }),
    textBox(BAPTISM, { text: details.title, x: 8, y: 35, w: 52, h: 26, fontSize: 8.5, bold: true, font: BAPTISM.heading, verticalAlign: "top", placeholder: "Sermon title" }),
    textBox(BAPTISM, { text: subtitleOf(details), x: 8, y: 64, w: 52, h: 8, fontSize: 3.4, color: BAPTISM.soft, placeholder: "Preacher · date" }),
  ]);
}

function baptismVerse(label: string, reference: string, verse: string, note?: string): Section {
  return slide(BAPTISM, label, [
    shapeBox(BAPTISM, "ellipse", {
      ...circleAt(24, 50, 32), fill: BAPTISM.card, outlineColor: BAPTISM.accent, outlineWidth: 1,
      text: reference, fontSize: 4.4, bold: true, font: BAPTISM.heading, color: BAPTISM.accent, placeholder: REFERENCE_PLACEHOLDER,
    }),
    ...ripples(24, 50, [38]),
    textBox(BAPTISM, { text: verse, x: 48, y: 20, w: 46, h: 60, fontSize: verseSize(verse, 4.4), italic: true, font: BAPTISM.heading, placeholder: VERSE_PLACEHOLDER }),
  ], note);
}

function baptismMeaning(): Section {
  const steps = [
    { word: "Buried", caption: "The old life is laid down with Christ." },
    { word: "Raised", caption: "We rise to walk in newness of life." },
    { word: "Made new", caption: "We belong to Jesus and His family." },
  ];
  return slide(BAPTISM, "Meaning", [
    textBox(BAPTISM, { text: "What baptism pictures", x: 8, y: 8, w: 84, h: 12, fontSize: 6.5, bold: true, align: "center", font: BAPTISM.heading }),
    rule(BAPTISM, { x: 20, y: 46, w: 60, h: 0, outlineWidth: 0.6 }),
    ...steps.flatMap((step, stepIndex) => {
      const center = 20 + stepIndex * 30;
      return [
        shapeBox(BAPTISM, "ellipse", {
          ...circleAt(center, 46, 19), fill: BAPTISM.card, outlineColor: BAPTISM.accent, outlineWidth: 1,
          text: step.word, fontSize: 4, bold: true, font: BAPTISM.heading,
        }),
        textBox(BAPTISM, { text: step.caption, x: center - 13, y: 66, w: 26, h: 16, fontSize: 3.2, align: "center", verticalAlign: "top", color: BAPTISM.soft }),
      ];
    }),
  ]);
}

function baptismNames(): Section {
  return slide(BAPTISM, "Being Baptized", [
    eyebrow(BAPTISM, "TODAY", { x: 8, y: 14, w: 34, h: 6 }),
    textBox(BAPTISM, { text: "Being baptized today", x: 8, y: 20, w: 34, h: 30, fontSize: 7, bold: true, font: BAPTISM.heading, verticalAlign: "top" }),
    ...ripples(16, 79, [12, 20]),
    rule(BAPTISM, { x: 47, y: 14, w: 0, h: 72, outlineWidth: 0.5 }),
    textBox(BAPTISM, { x: 52, y: 14, w: 42, h: 72, fontSize: 4.4, verticalAlign: "top", columns: 2, placeholder: "The names of those being baptized, one per line" }),
  ]);
}

function baptismTestimony(): Section {
  return slide(BAPTISM, "Testimony", [
    shapeBox(BAPTISM, "roundRect", { x: 38, y: 20, w: 24, h: 8, fill: BAPTISM.accent, text: "TESTIMONY", fontSize: 2.8, bold: true, spacing: 3, color: ON_CYAN }),
    textBox(BAPTISM, { x: 10, y: 34, w: 80, h: 18, fontSize: 7.5, bold: true, align: "center", font: BAPTISM.heading, placeholder: "Their name" }),
    textBox(BAPTISM, { x: 15, y: 56, w: 70, h: 20, fontSize: 4, align: "center", verticalAlign: "top", color: BAPTISM.soft, placeholder: "A line of their story" }),
  ], "Duplicate this slide (Ctrl+D) for each person.");
}

function baptismCelebrate(): Section {
  return slide(BAPTISM, "Celebrate", [
    ...ripples(50, 50, [40, 54]),
    eyebrow(BAPTISM, "WELCOME TO THE FAMILY", { x: 10, y: 36, w: 80, h: 6, align: "center" }),
    textBox(BAPTISM, { text: "Let's celebrate!", x: 10, y: 43, w: 80, h: 18, fontSize: 9, bold: true, align: "center", font: BAPTISM.heading }),
  ]);
}

// ---- Missions Sunday: a light editorial page split by a dark panel, with icons and a photo spot ----

const MISSIONS = palette("style-green-2", "green", 3, { heading: "merriweather", body: "inter" }, "#1f2d24", "#4b5d50");
const MISSIONS_DARK = palette("style-green-3", "green", 1, { heading: "merriweather", body: "inter" }, "#f7f5ef", "#d6d3c4");

function missionsTitle(details: SermonDetails): Section {
  return slide(MISSIONS, "Title", [
    shapeBox(MISSIONS, "rect", { x: 0, y: 0, w: 38, h: 100, fill: MISSIONS.card }),
    shapeBox(MISSIONS, "diamond", { ...circleAt(19, 42, 14), outlineColor: MISSIONS_DARK.text, outlineWidth: 0.8 }),
    shapeBox(MISSIONS, "diamond", { ...circleAt(19, 42, 4), fill: MISSIONS_DARK.accent }),
    eyebrow(MISSIONS, "MISSIONS SUNDAY", { x: 4, y: 64, w: 30, h: 6, align: "center", color: MISSIONS_DARK.text }),
    textBox(MISSIONS, { text: details.title, x: 44, y: 28, w: 50, h: 32, fontSize: 8.5, bold: true, font: MISSIONS.heading, verticalAlign: "bottom", placeholder: "Sermon title" }),
    accentBar(MISSIONS, { x: 44, y: 63, w: 10, h: 1 }),
    textBox(MISSIONS, { text: subtitleOf(details), x: 44, y: 67, w: 50, h: 8, fontSize: 3.4, color: MISSIONS.soft, placeholder: "Preacher · date" }),
  ]);
}

function missionsVerse(label: string, kicker: string, reference: string, verse: string, note?: string): Section {
  return slide(MISSIONS, label, [
    eyebrow(MISSIONS, kicker.toUpperCase(), { x: 6, y: 32, w: 38, h: 6 }),
    textBox(MISSIONS, { text: reference, x: 6, y: 38, w: 38, h: 16, fontSize: 6, bold: true, font: MISSIONS.heading, verticalAlign: "top", placeholder: REFERENCE_PLACEHOLDER }),
    shapeBox(MISSIONS, "arrowRight", { x: 6, y: 58, w: 12, h: 8, fill: MISSIONS.accent }),
    shapeBox(MISSIONS, "rect", { x: 48, y: 0, w: 52, h: 100, fill: MISSIONS.card }),
    textBox(MISSIONS, {
      text: verse, x: 53, y: 14, w: 42, h: 72, fontSize: verseSize(verse, 4.2), italic: true, font: MISSIONS.heading, color: MISSIONS_DARK.text, placeholder: VERSE_PLACEHOLDER,
    }),
  ], note);
}

function missionsQuote(label: string, quote: string, source: string, note?: string): Section {
  return slide(MISSIONS, label, [
    textBox(MISSIONS, { text: "“", x: 6, y: 6, w: 14, h: 30, fontSize: 26, bold: true, font: MISSIONS.heading, color: MISSIONS.accent }),
    textBox(MISSIONS, { text: quote, x: 14, y: 30, w: 72, h: 30, fontSize: 7, italic: true, font: MISSIONS.heading }),
    rule(MISSIONS, { x: 14, y: 66, w: 30, h: 0 }),
    eyebrow(MISSIONS, source.toUpperCase(), { x: 14, y: 69, w: 50, h: 6 }),
  ], note);
}

function missionsPartners(): Section {
  const table = [["Missionary", "Field", "Pray for"], ["", "", ""], ["", "", ""], ["", "", ""]];
  return slide(MISSIONS, "Our Partners", [
    eyebrow(MISSIONS, "OUR PARTNERS", { x: 6, y: 8, w: 60, h: 6 }),
    textBox(MISSIONS, { text: "Who we send", x: 6, y: 14, w: 60, h: 12, fontSize: 6.5, bold: true, font: MISSIONS.heading }),
    shapeBox(MISSIONS, "ellipse", { ...circleAt(88, 16, 9), outlineColor: MISSIONS.accent, outlineWidth: 0.8 }),
    shapeBox(MISSIONS, "diamond", { ...circleAt(88, 16, 3), fill: MISSIONS.accent }),
    newTextBox({
      text: tableText(table), table, x: 6, y: 32, w: 88, h: 44, fontSize: 3.6, align: "left", color: MISSIONS.text, font: MISSIONS.body,
      fill: MISSIONS.accent, tableLook: "medium", outlineColor: "#ffffff", tableBorders: "all",
    }),
  ]);
}

function missionsUpdate(): Section {
  return slide(MISSIONS, "Field Update", [
    shapeBox(MISSIONS, "rect", {
      x: 6, y: 12, w: 44, h: 76, fill: "#d9d3c3", outlineColor: MISSIONS.soft, outlineWidth: 0.6, outlineDash: "dash",
    }),
    eyebrow(MISSIONS, "FROM THE FIELD", { x: 56, y: 14, w: 38, h: 6 }),
    textBox(MISSIONS, { text: "Field update", x: 56, y: 20, w: 38, h: 14, fontSize: 6.5, bold: true, font: MISSIONS.heading }),
    textBox(MISSIONS, { x: 56, y: 38, w: 38, h: 48, fontSize: 3.8, verticalAlign: "top", paragraphs: bulleted(1), placeholder: "News and stories from a missionary" }),
  ], PHOTO_NOTE);
}

function missionsHelp(): Section {
  const ways = [
    { title: "Pray", icon: "heart" as const, placeholder: "Who and what to pray for" },
    { title: "Give", icon: "diamond" as const, placeholder: "How to give to missions" },
    { title: "Go", icon: "arrowRight" as const, placeholder: "Upcoming trips and how to join" },
  ];
  return slide(MISSIONS, "Get Involved", [
    textBox(MISSIONS, { text: "How you can help", x: 8, y: 8, w: 84, h: 12, fontSize: 6.5, bold: true, align: "center", font: MISSIONS.heading }),
    rule(MISSIONS, { x: 35, y: 36, w: 0, h: 50, outlineWidth: 0.4, outlineColor: MISSIONS.soft }),
    rule(MISSIONS, { x: 65, y: 36, w: 0, h: 50, outlineWidth: 0.4, outlineColor: MISSIONS.soft }),
    ...ways.flatMap((way, wayIndex) => {
      const center = 20 + wayIndex * 30;
      return [
        shapeBox(MISSIONS, way.icon, { ...circleAt(center, 38, 8), fill: MISSIONS.accent }),
        textBox(MISSIONS, { text: way.title, x: center - 13, y: 50, w: 26, h: 9, fontSize: 4.6, bold: true, align: "center", font: MISSIONS.heading }),
        textBox(MISSIONS, { x: center - 13, y: 60, w: 26, h: 26, fontSize: 3.4, align: "center", verticalAlign: "top", color: MISSIONS.soft, placeholder: way.placeholder }),
      ];
    }),
  ]);
}

function missionsPrayer(): Section {
  return slide(MISSIONS_DARK, "Prayer", [
    eyebrow(MISSIONS_DARK, "LET'S PRAY", { x: 10, y: 34, w: 80, h: 6, align: "center" }),
    textBox(MISSIONS_DARK, { text: "For the nations", x: 10, y: 41, w: 80, h: 18, fontSize: 9, bold: true, align: "center", font: MISSIONS_DARK.heading }),
    shapeBox(MISSIONS_DARK, "diamond", { ...circleAt(50, 66, 3), fill: MISSIONS_DARK.accent }),
    rule(MISSIONS_DARK, { x: 36, y: 66, w: 11, h: 0, outlineWidth: 0.5 }),
    rule(MISSIONS_DARK, { x: 53, y: 66, w: 11, h: 0, outlineWidth: 0.5 }),
  ]);
}

// ---- New Morning: a warm light page with a sun rising over the horizon, sun numbers and arrow steps ----

const MORNING = palette("style-gold-2", "gold", 1, { heading: "playfair", body: "poppins" }, "#3a2a0a", "#6b5a3a");
const MORNING_DARK = palette("style-gold-3", "gold", 3, { heading: "playfair", body: "poppins" }, "#fdf3d7", "#e9d9b0");
const SUN = colorSchemeById("gold").accents[0];

const horizon = (top = 92): SlideTextBox => shapeBox(MORNING, "rect", { x: 0, y: top, w: 100, h: 100 - top, fill: MORNING.card });

function morningTitle(details: SermonDetails): Section {
  return slide(MORNING, "Title", [
    shapeBox(MORNING, "ellipse", { ...circleAt(50, 72, 30), fill: SUN, effect: "glow" }),
    horizon(74),
    eyebrow(MORNING, "SUNDAY WORSHIP", { x: 10, y: 10, w: 80, h: 6, align: "center" }),
    textBox(MORNING, { text: details.title, x: 8, y: 17, w: 84, h: 24, fontSize: 9, bold: true, align: "center", font: MORNING.heading, placeholder: "Sermon title" }),
    textBox(MORNING, { text: subtitleOf(details), x: 10, y: 82, w: 80, h: 8, fontSize: 3.4, align: "center", color: MORNING_DARK.text, placeholder: "Preacher · date" }),
  ]);
}

function morningWelcome(): Section {
  return slide(MORNING, "Welcome", [
    shapeBox(MORNING, "ellipse", { ...circleAt(50, 20, 8), fill: SUN, effect: "glow" }),
    textBox(MORNING, { text: "Good morning!", x: 8, y: 34, w: 84, h: 24, fontSize: 11, bold: true, align: "center", font: MORNING.heading }),
    textBox(MORNING, { text: "We're glad you're here", x: 10, y: 60, w: 80, h: 9, fontSize: 4.4, italic: true, align: "center", color: MORNING.accent, font: MORNING.heading }),
    horizon(),
  ], "Greet first-time guests and invite everyone to stand.");
}

// A verse beside the sun coming up over the horizon.
function morningSunVerse(label: string, reference: string, verse: string, note?: string): Section {
  return slide(MORNING, label, [
    shapeBox(MORNING, "ellipse", { ...circleAt(24, 76, 26), fill: SUN, effect: "glow" }),
    horizon(82),
    textBox(MORNING, { text: verse, x: 50, y: 14, w: 44, h: 52, fontSize: verseSize(verse, 4.6), italic: true, font: MORNING.heading, placeholder: VERSE_PLACEHOLDER }),
    textBox(MORNING, { text: reference, x: 50, y: 68, w: 44, h: 7, fontSize: 3.6, bold: true, spacing: 2, color: MORNING.accent, placeholder: REFERENCE_PLACEHOLDER }),
  ], note);
}

function morningVerse(label: string, reference: string, verse: string, note?: string): Section {
  return slide(MORNING, label, [
    textBox(MORNING, { text: verse, x: 12, y: 18, w: 76, h: 48, fontSize: verseSize(verse, 5), italic: true, align: "center", font: MORNING.heading, placeholder: VERSE_PLACEHOLDER }),
    rule(MORNING, { x: 18, y: 74, w: 12, h: 0 }),
    textBox(MORNING, { text: reference, x: 30, y: 70.5, w: 40, h: 7, fontSize: 3.4, bold: true, align: "center", spacing: 2, color: MORNING.accent, placeholder: REFERENCE_PLACEHOLDER }),
    rule(MORNING, { x: 70, y: 74, w: 12, h: 0 }),
    horizon(),
  ], note);
}

function morningPoint(number: number): Section {
  return slide(MORNING, "Point " + number, [
    shapeBox(MORNING, "ellipse", { ...circleAt(16, 42, 18), fill: SUN, effect: "glow", text: String(number), fontSize: 9, bold: true, font: MORNING.heading, color: MORNING.card }),
    textBox(MORNING, { x: 32, y: 24, w: 62, h: 20, fontSize: 7, bold: true, font: MORNING.heading, verticalAlign: "bottom", placeholder: "Main point " + number }),
    textBox(MORNING, { x: 32, y: 48, w: 62, h: 38, fontSize: 4, color: MORNING.soft, verticalAlign: "top", paragraphs: bulleted(1), placeholder: "Scripture, a story or an example" }),
    horizon(),
  ]);
}

function morningBigIdea(): Section {
  return slide(MORNING_DARK, "Big Idea", [
    eyebrow(MORNING_DARK, "THE BIG IDEA", { x: 10, y: 18, w: 80, h: 6, align: "center" }),
    textBox(MORNING_DARK, { x: 10, y: 26, w: 80, h: 34, fontSize: 6.5, italic: true, align: "center", font: MORNING_DARK.heading, placeholder: "One sentence the church will remember" }),
    shapeBox(MORNING_DARK, "ellipse", { ...circleAt(50, 80, 12), fill: SUN, effect: "glow" }),
  ]);
}

function morningResponse(): Section {
  const steps = [
    { title: "Listen", placeholder: "What God is saying" },
    { title: "Pray", placeholder: "What to bring to Him" },
    { title: "Go", placeholder: "One step to take this week" },
  ];
  return slide(MORNING, "Response", [
    eyebrow(MORNING, "RESPOND", { x: 6, y: 10, w: 60, h: 6 }),
    textBox(MORNING, { text: "This week, let's…", x: 6, y: 16, w: 88, h: 14, fontSize: 7, bold: true, font: MORNING.heading }),
    ...steps.flatMap((step, stepIndex) => {
      const left = 6 + stepIndex * 30;
      return [
        shapeBox(MORNING, "chevron", { x: left, y: 38, w: 30, h: 24, fill: stepIndex === 1 ? MORNING.accent : SUN }),
        textBox(MORNING, { text: step.title, x: left + 8, y: 38, w: 17, h: 24, fontSize: 3.4, bold: true, align: "center", color: "#ffffff" }),
        textBox(MORNING, { x: left + 4, y: 66, w: 22, h: 20, fontSize: 3.2, align: "center", verticalAlign: "top", color: MORNING.soft, placeholder: step.placeholder }),
      ];
    }),
    horizon(),
  ]);
}

// ---- Christmas Service: a night sky of stars, Advent candles, a framed verse and hanging ornaments ----

const CHRISTMAS = palette("ink", "gold", 3, { heading: "serif", body: "inter" }, "#fefce8", "#d6d3d1");
const STARFIELD: [number, number, number][] = [[8, 12, 2.2], [18, 30, 1.4], [84, 14, 2.6], [92, 38, 1.4], [12, 70, 1.6], [88, 76, 2], [72, 8, 1.2], [30, 86, 1.2]];

const stars = (points: [number, number, number][]): SlideTextBox[] =>
  points.map(([centerX, centerY, width]) => shapeBox(CHRISTMAS, "star", { ...circleAt(centerX, centerY, width), fill: CHRISTMAS.accent, ...(width > 2 ? { effect: "glow" as const } : {}) }));

function christmasTitle(details: SermonDetails): Section {
  return slide(CHRISTMAS, "Title", [
    ...stars(STARFIELD),
    shapeBox(CHRISTMAS, "star", { ...circleAt(50, 22, 10), fill: CHRISTMAS.accent, effect: "glow" }),
    textBox(CHRISTMAS, { text: details.title, x: 8, y: 38, w: 84, h: 24, fontSize: 12, align: "center", font: CHRISTMAS.heading, placeholder: "Sermon title" }),
    rule(CHRISTMAS, { x: 44, y: 64, w: 12, h: 0 }),
    textBox(CHRISTMAS, { text: subtitleOf(details), x: 14, y: 67, w: 72, h: 8, fontSize: 3.4, align: "center", color: CHRISTMAS.soft, placeholder: "Preacher · date" }),
  ]);
}

function christmasAdvent(): Section {
  const candles = [
    { name: "Hope", wax: "#6d28d9" }, { name: "Peace", wax: "#6d28d9" }, { name: "Joy", wax: "#f472b6" }, { name: "Love", wax: "#6d28d9" },
  ];
  return slide(CHRISTMAS, "Advent", [
    textBox(CHRISTMAS, { text: "The Advent candles", x: 8, y: 6, w: 84, h: 12, fontSize: 7, align: "center", font: CHRISTMAS.heading }),
    ...candles.flatMap((candle, candleIndex) => {
      const center = 23 + candleIndex * 18;
      return [
        shapeBox(CHRISTMAS, "ellipse", { ...circleAt(center, 37, 3.2), fill: CHRISTMAS.accent, effect: "glow" }),
        shapeBox(CHRISTMAS, "rect", { x: center - 4, y: 43, w: 8, h: 37, fill: candle.wax }),
        textBox(CHRISTMAS, { text: candle.name, x: center - 9, y: 84, w: 18, h: 8, fontSize: 4.2, align: "center", font: CHRISTMAS.heading }),
      ];
    }),
    shapeBox(CHRISTMAS, "rect", { x: 12, y: 80, w: 76, h: 1.6, fill: CHRISTMAS.accent }),
  ], "Light one more candle each Sunday of Advent; read a verse as it's lit.");
}

function christmasStarVerse(label: string, reference: string, verse: string, note?: string): Section {
  return slide(CHRISTMAS, label, [
    shapeBox(CHRISTMAS, "star", { ...circleAt(17, 46, 18), fill: CHRISTMAS.accent, effect: "glow" }),
    textBox(CHRISTMAS, { text: verse, x: 34, y: 18, w: 60, h: 54, fontSize: verseSize(verse, 6), font: CHRISTMAS.heading, placeholder: VERSE_PLACEHOLDER }),
    textBox(CHRISTMAS, { text: reference, x: 34, y: 76, w: 60, h: 7, fontSize: 3.4, bold: true, spacing: 2, color: CHRISTMAS.accent, placeholder: REFERENCE_PLACEHOLDER }),
  ], note);
}

function christmasFramedVerse(label: string, reference: string, verse: string, note?: string): Section {
  return slide(CHRISTMAS, label, [
    shapeBox(CHRISTMAS, "rect", { x: 6, y: 8, w: 88, h: 84, outlineColor: CHRISTMAS.accent, outlineWidth: 0.8 }),
    shapeBox(CHRISTMAS, "rect", { x: 8, y: 11.5, w: 84, h: 77, outlineColor: CHRISTMAS.accent, outlineWidth: 0.4, outlineDash: "dot" }),
    shapeBox(CHRISTMAS, "star", { ...circleAt(50, 8, 4), fill: CHRISTMAS.accent, effect: "glow" }),
    textBox(CHRISTMAS, { text: verse, x: 14, y: 22, w: 72, h: 46, fontSize: verseSize(verse, 6), align: "center", font: CHRISTMAS.heading, placeholder: VERSE_PLACEHOLDER }),
    textBox(CHRISTMAS, { text: reference, x: 20, y: 74, w: 60, h: 7, fontSize: 3.4, bold: true, align: "center", spacing: 2, color: CHRISTMAS.accent, placeholder: REFERENCE_PLACEHOLDER }),
  ], note);
}

function christmasStatement(label: string, kicker: string, text: string, placeholder: string, note?: string): Section {
  return slide(CHRISTMAS, label, [
    ...stars(STARFIELD),
    eyebrow(CHRISTMAS, kicker.toUpperCase(), { x: 10, y: 28, w: 80, h: 6, align: "center" }),
    textBox(CHRISTMAS, { text, x: 10, y: 35, w: 80, h: 30, fontSize: text.length > 40 ? 7.5 : 10, align: "center", font: CHRISTMAS.heading, placeholder }),
    shapeBox(CHRISTMAS, "star", { ...circleAt(50, 72, 3), fill: CHRISTMAS.accent }),
  ], note);
}

function christmasPoint(number: number): Section {
  return slide(CHRISTMAS, "Point " + number, [
    shapeBox(CHRISTMAS, "star", { ...circleAt(16, 42, 20), fill: CHRISTMAS.accent, effect: "glow", text: String(number), fontSize: 7, bold: true, color: "#1c1917", font: CHRISTMAS.body }),
    textBox(CHRISTMAS, { x: 32, y: 24, w: 62, h: 20, fontSize: 7.5, font: CHRISTMAS.heading, verticalAlign: "bottom", placeholder: "Main point " + number }),
    textBox(CHRISTMAS, { x: 32, y: 48, w: 62, h: 38, fontSize: 4, color: CHRISTMAS.soft, verticalAlign: "top", paragraphs: bulleted(1), placeholder: "Scripture, a story or an example" }),
  ]);
}

function christmasEnd(): Section {
  const ornaments: [number, number, string][] = [[20, 14, CHRISTMAS.accent], [34, 24, "#dc2626"], [66, 20, CHRISTMAS.accent], [80, 10, "#dc2626"]];
  return slide(CHRISTMAS, "Merry Christmas", [
    ...ornaments.flatMap(([centerX, length, color]) => [
      rule(CHRISTMAS, { x: centerX, y: 0, w: 0, h: length, outlineWidth: 0.4, outlineColor: CHRISTMAS.soft }),
      shapeBox(CHRISTMAS, "ellipse", { ...circleAt(centerX, length + 5, 5.6), fill: color, effect: "glow" }),
    ]),
    textBox(CHRISTMAS, { text: "Merry Christmas", x: 8, y: 46, w: 84, h: 22, fontSize: 12, align: "center", font: CHRISTMAS.heading }),
    eyebrow(CHRISTMAS, "FROM OUR FAMILY TO YOURS", { x: 10, y: 70, w: 80, h: 6, align: "center" }),
  ]);
}

// ---- Wedding Ceremony: a light blush page, a fine double frame, wedding rings and hearts ----

const WEDDING = palette("style-rose-5", "rose", 4, { heading: "playfair", body: "inter" }, "#3f2a2e", "#7a5a60");
const BLUSH = colorSchemeById("rose").light2;

const weddingFrame = (): SlideTextBox[] => [
  shapeBox(WEDDING, "rect", { x: 4, y: 6, w: 92, h: 88, outlineColor: WEDDING.accent, outlineWidth: 0.6 }),
  shapeBox(WEDDING, "rect", { x: 5.5, y: 8.5, w: 89, h: 83, outlineColor: WEDDING.accent, outlineWidth: 0.3 }),
];

const divider = (centerY: number): SlideTextBox[] => [
  rule(WEDDING, { x: 38, y: centerY, w: 10, h: 0, outlineWidth: 0.4 }),
  shapeBox(WEDDING, "diamond", { ...circleAt(50, centerY, 1.8), fill: WEDDING.accent }),
  rule(WEDDING, { x: 52, y: centerY, w: 10, h: 0, outlineWidth: 0.4 }),
];

const weddingRings = (centerX: number, centerY: number, width: number, outlineWidth: number): SlideTextBox[] =>
  [-0.3, 0.3].map((offset) => shapeBox(WEDDING, "ellipse", { ...circleAt(centerX + width * offset, centerY, width), outlineColor: WEDDING.accent, outlineWidth }));

function weddingTitle(details: SermonDetails): Section {
  return slide(WEDDING, "Title", [
    ...weddingFrame(),
    ...weddingRings(50, 22, 7, 0.8),
    eyebrow(WEDDING, "THE WEDDING OF", { x: 10, y: 33, w: 80, h: 6, align: "center" }),
    textBox(WEDDING, { text: details.title, x: 8, y: 40, w: 84, h: 20, fontSize: 9, align: "center", font: WEDDING.heading, placeholder: "The couple's names" }),
    ...divider(64),
    textBox(WEDDING, { text: subtitleOf(details), x: 14, y: 69, w: 72, h: 7, fontSize: 3.2, align: "center", color: WEDDING.soft, placeholder: "Officiant · date" }),
  ], "Put the couple's names in the title.");
}

function weddingStatement(label: string, kicker: string, text: string, placeholder: string): Section {
  return slide(WEDDING, label, [
    ...weddingFrame(),
    eyebrow(WEDDING, kicker.toUpperCase(), { x: 10, y: 32, w: 80, h: 6, align: "center" }),
    textBox(WEDDING, { text, x: 10, y: 39, w: 80, h: 22, fontSize: 7.5, italic: true, align: "center", font: WEDDING.heading, placeholder }),
    ...divider(66),
  ]);
}

function weddingSplitVerse(label: string, reference: string, verse: string, note?: string): Section {
  return slide(WEDDING, label, [
    shapeBox(WEDDING, "rect", { x: 0, y: 0, w: 36, h: 100, fill: BLUSH }),
    shapeBox(WEDDING, "heart", { ...circleAt(18, 34, 4), fill: WEDDING.accent }),
    textBox(WEDDING, { text: reference, x: 4, y: 42, w: 28, h: 18, fontSize: 5, italic: true, align: "center", font: WEDDING.heading, color: WEDDING.accent, placeholder: REFERENCE_PLACEHOLDER }),
    textBox(WEDDING, { text: verse, x: 42, y: 18, w: 52, h: 64, fontSize: verseSize(verse, 4.6), font: WEDDING.heading, placeholder: VERSE_PLACEHOLDER }),
  ], note);
}

function weddingVerse(label: string, reference: string, verse: string, note?: string): Section {
  return slide(WEDDING, label, [
    ...weddingFrame(),
    shapeBox(WEDDING, "heart", { ...circleAt(50, 20, 4), fill: WEDDING.accent }),
    textBox(WEDDING, { text: verse, x: 12, y: 28, w: 76, h: 40, fontSize: verseSize(verse, 5), italic: true, align: "center", font: WEDDING.heading, placeholder: VERSE_PLACEHOLDER }),
    ...divider(72),
    textBox(WEDDING, { text: reference, x: 20, y: 76, w: 60, h: 7, fontSize: 3.2, bold: true, align: "center", spacing: 2, color: WEDDING.accent, placeholder: REFERENCE_PLACEHOLDER }),
  ], note);
}

function weddingVows(): Section {
  return slide(WEDDING, "Vows", [
    textBox(WEDDING, { text: "The vows", x: 8, y: 8, w: 84, h: 12, fontSize: 6.5, italic: true, align: "center", font: WEDDING.heading }),
    ...[8, 52].flatMap((left) => [
      shapeBox(WEDDING, "roundRect", { x: left, y: 26, w: 40, h: 62, outlineColor: WEDDING.accent, outlineWidth: 0.5 }),
      textBox(WEDDING, { x: left + 2, y: 30, w: 36, h: 8, fontSize: 4, bold: true, align: "center", color: WEDDING.accent, placeholder: "Name" }),
      textBox(WEDDING, { x: left + 3, y: 40, w: 34, h: 44, fontSize: 3.6, align: "center", verticalAlign: "top", placeholder: "Their vows" }),
    ]),
    shapeBox(WEDDING, "heart", { ...circleAt(50, 57, 3.4), fill: WEDDING.accent }),
  ]);
}

function weddingRingsSlide(): Section {
  return slide(WEDDING, "Rings", [
    ...weddingRings(50, 40, 22, 1.2),
    textBox(WEDDING, { text: "With this ring", x: 10, y: 66, w: 80, h: 12, fontSize: 6, italic: true, align: "center", font: WEDDING.heading }),
    textBox(WEDDING, { x: 15, y: 79, w: 70, h: 8, fontSize: 3.4, align: "center", color: WEDDING.soft, placeholder: "Ring words" }),
  ]);
}

function weddingCord(reference: string, verse: string, note?: string): Section {
  return slide(WEDDING, "Threefold Cord", [
    ...[[44, 24], [56, 24], [50, 34]].map(([centerX, centerY]) => shapeBox(WEDDING, "ellipse", { ...circleAt(centerX, centerY, 12), outlineColor: WEDDING.accent, outlineWidth: 0.8 })),
    textBox(WEDDING, { text: verse, x: 12, y: 50, w: 76, h: 26, fontSize: verseSize(verse, 4.6), italic: true, align: "center", font: WEDDING.heading }),
    textBox(WEDDING, { text: reference, x: 20, y: 79, w: 60, h: 7, fontSize: 3.2, bold: true, align: "center", spacing: 2, color: WEDDING.accent }),
  ], note);
}

function weddingIntroduction(): Section {
  return slide(WEDDING, "Introduction", [
    ...weddingFrame(),
    eyebrow(WEDDING, "INTRODUCING", { x: 10, y: 30, w: 80, h: 6, align: "center" }),
    textBox(WEDDING, { x: 8, y: 37, w: 84, h: 22, fontSize: 9.5, align: "center", font: WEDDING.heading, placeholder: "The newly married couple" }),
    ...[[46, 2.6], [50, 3.4], [54, 2.6]].map(([centerX, width]) => shapeBox(WEDDING, "heart", { ...circleAt(centerX, 66, width), fill: WEDDING.accent })),
  ]);
}

// ---- Memorial Service: quiet and photo-led, with a timeline for the order of service ----

const MEMORIAL = palette("charcoal", "violet", 0, { heading: "merriweather", body: "sans" }, "#f5f5f4", "#c7c3c0");

const photoFrame = (spec: BoxSpec): SlideTextBox => shapeBox(MEMORIAL, "roundRect", {
  fill: "#26262a", outlineColor: MEMORIAL.soft, outlineWidth: 0.5, ...spec,
});

function memorialTitle(details: SermonDetails): Section {
  return slide(MEMORIAL, "Title", [
    photoFrame({ x: 8, y: 14, w: 30, h: 72 }),
    eyebrow(MEMORIAL, "IN LOVING MEMORY", { x: 46, y: 22, w: 48, h: 6 }),
    textBox(MEMORIAL, { text: details.title, x: 46, y: 29, w: 48, h: 26, fontSize: 8, font: MEMORIAL.heading, verticalAlign: "bottom", placeholder: "Their name" }),
    textBox(MEMORIAL, { x: 46, y: 56, w: 48, h: 7, fontSize: 3.8, color: MEMORIAL.accent, placeholder: "1948 – 2026" }),
    rule(MEMORIAL, { x: 46, y: 66, w: 20, h: 0, outlineWidth: 0.4, outlineColor: MEMORIAL.soft }),
    textBox(MEMORIAL, { text: subtitleOf(details), x: 46, y: 69, w: 48, h: 7, fontSize: 3.2, color: MEMORIAL.soft, placeholder: "Officiant · date" }),
  ], "Put their name in the title and their years under it. " + PHOTO_NOTE);
}

function memorialOrder(items: string[]): Section {
  return slide(MEMORIAL, "Order of Service", [
    textBox(MEMORIAL, { text: "Order of service", x: 8, y: 12, w: 40, h: 14, fontSize: 6.5, font: MEMORIAL.heading }),
    textBox(MEMORIAL, { text: "Celebrating a life", x: 8, y: 26, w: 40, h: 7, fontSize: 3.6, italic: true, color: MEMORIAL.soft }),
    rule(MEMORIAL, { x: 56, y: 14, w: 0, h: 72, outlineWidth: 0.4, outlineColor: MEMORIAL.soft }),
    ...items.flatMap((item, itemIndex) => {
      const top = 14 + itemIndex * (72 / Math.max(1, items.length));
      return [
        shapeBox(MEMORIAL, "ellipse", { ...circleAt(56, top + 3.2, 1.6), fill: MEMORIAL.accent }),
        textBox(MEMORIAL, { text: item, x: 60, y: top, w: 34, h: 6.5, fontSize: 3.8 }),
      ];
    }),
  ]);
}

function memorialVerse(label: string, reference: string, verse: string, note?: string): Section {
  return slide(MEMORIAL, label, [
    accentBar(MEMORIAL, { x: 10, y: 20, w: 0.5, h: 60 }),
    textBox(MEMORIAL, { text: verse, x: 14, y: 20, w: 72, h: 48, fontSize: verseSize(verse, 4.6), italic: true, font: MEMORIAL.heading, placeholder: VERSE_PLACEHOLDER }),
    textBox(MEMORIAL, { text: reference, x: 14, y: 72, w: 72, h: 7, fontSize: 3.4, bold: true, spacing: 2, color: MEMORIAL.accent, placeholder: REFERENCE_PLACEHOLDER }),
  ], note);
}

function memorialCenteredVerse(label: string, reference: string, verse: string, note?: string): Section {
  return slide(MEMORIAL, label, [
    rule(MEMORIAL, { x: 35, y: 16, w: 30, h: 0, outlineWidth: 0.4, outlineColor: MEMORIAL.soft }),
    textBox(MEMORIAL, { text: verse, x: 12, y: 22, w: 76, h: 48, fontSize: verseSize(verse, 4.8), italic: true, align: "center", font: MEMORIAL.heading, placeholder: VERSE_PLACEHOLDER }),
    textBox(MEMORIAL, { text: reference, x: 20, y: 73, w: 60, h: 7, fontSize: 3.4, bold: true, align: "center", spacing: 2, color: MEMORIAL.accent, placeholder: REFERENCE_PLACEHOLDER }),
    rule(MEMORIAL, { x: 35, y: 84, w: 30, h: 0, outlineWidth: 0.4, outlineColor: MEMORIAL.soft }),
  ], note);
}

function memorialTribute(): Section {
  return slide(MEMORIAL, "Tribute", [
    eyebrow(MEMORIAL, "REMEMBERING", { x: 8, y: 22, w: 48, h: 6 }),
    textBox(MEMORIAL, { x: 8, y: 29, w: 48, h: 44, fontSize: 5, italic: true, font: MEMORIAL.heading, verticalAlign: "top", placeholder: "A memory, a favorite saying or a photo caption" }),
    textBox(MEMORIAL, { x: 8, y: 77, w: 48, h: 7, fontSize: 3.4, color: MEMORIAL.soft, placeholder: "Shared by" }),
    photoFrame({ x: 62, y: 14, w: 30, h: 72 }),
  ], "Duplicate this slide (Ctrl+D) for each tribute. " + PHOTO_NOTE);
}

function memorialStatement(label: string, kicker: string, text: string, placeholder: string, details?: string, note?: string): Section {
  return slide(MEMORIAL, label, [
    rule(MEMORIAL, { x: 35, y: 28, w: 30, h: 0, outlineWidth: 0.4, outlineColor: MEMORIAL.soft }),
    eyebrow(MEMORIAL, kicker.toUpperCase(), { x: 10, y: 33, w: 80, h: 6, align: "center" }),
    textBox(MEMORIAL, { text, x: 10, y: 40, w: 80, h: 22, fontSize: 6.5, align: "center", font: MEMORIAL.heading, placeholder }),
    rule(MEMORIAL, { x: 35, y: 66, w: 30, h: 0, outlineWidth: 0.4, outlineColor: MEMORIAL.soft }),
    ...(details ? [textBox(MEMORIAL, { x: 15, y: 72, w: 70, h: 10, fontSize: 3.4, align: "center", color: MEMORIAL.soft, placeholder: details })] : []),
  ], note);
}

// Templates with their own layouts and shapes, not just the classic slides in new colors.
export const DESIGNED_TEMPLATES: SermonTemplate[] = [
  {
    id: "youth", label: "Youth", name: "Youth Night", description: "Bold type and color blocks: icebreaker, message, small groups, challenge",
    build: (details) => [
      youthTitle(details),
      youthQuestion("Icebreaker", "Icebreaker", "A fun question to get everyone talking"),
      youthVerse("Scripture", "SCRIPTURE", "", ""),
      youthBand("Big Idea", "Tonight", "Tonight's big idea in one sentence"),
      youthPoint(1),
      youthPoint(2),
      youthGroups(),
      youthVerse("Challenge", "CHALLENGE", "1 Timothy 4:12",
        "Let no man despise thy youth; but be thou an example of the believers, in word, in conversation, in charity, in spirit, in faith, in purity.",
        KJV_NOTE),
      youthEnd(),
    ],
  },
  {
    id: "baptism", label: "Special Services", name: "Baptism Sunday", description: "Ripples and circles: what baptism means, names, testimonies",
    build: (details) => [
      baptismTitle(details),
      baptismVerse("Scripture", "Romans 6:4",
        "Therefore we are buried with him by baptism into death: that like as Christ was raised up from the dead by the glory of the Father, even so we also should walk in newness of life.",
        KJV_NOTE),
      baptismMeaning(),
      baptismNames(),
      baptismTestimony(),
      baptismVerse("New Creation", "2 Corinthians 5:17",
        "Therefore if any man be in Christ, he is a new creature: old things are passed away; behold, all things are become new.",
        KJV_NOTE),
      baptismCelebrate(),
    ],
  },
  {
    id: "missions", label: "Church Life", name: "Missions Sunday", description: "A light split layout: the Great Commission, partners, field news, how to help",
    build: (details) => [
      missionsTitle(details),
      missionsVerse("Great Commission", "The Great Commission", "Matthew 28:19–20",
        "Go ye therefore, and teach all nations, baptizing them in the name of the Father, and of the Son, and of the Holy Ghost: teaching them to observe all things whatsoever I have commanded you: and, lo, I am with you alway, even unto the end of the world.",
        KJV_NOTE),
      missionsQuote("Why We Go", "How shall they hear without a preacher?", "Romans 10:14", KJV_NOTE),
      missionsPartners(),
      missionsUpdate(),
      missionsHelp(),
      missionsPrayer(),
    ],
  },
  {
    id: "morning", label: "Sunday Service", name: "New Morning", description: "A warm sunrise: welcome, scripture, three points, the big idea and a response",
    build: (details) => [
      morningTitle(details),
      morningWelcome(),
      morningSunVerse("Scripture", "", "", "Read the passage aloud; invite the church to stand for the reading of God's Word."),
      morningPoint(1),
      morningPoint(2),
      morningPoint(3),
      morningBigIdea(),
      morningResponse(),
      morningVerse("Blessing", "Lamentations 3:22–23",
        "It is of the LORD's mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness.",
        KJV_NOTE),
    ],
  },
  {
    id: "christmas", label: "Seasonal", name: "Christmas Service", description: "A starry night: Advent candles, the Christmas story, carols",
    build: (details) => [
      christmasTitle(details),
      christmasAdvent(),
      christmasStarVerse("Prophecy", "Isaiah 9:6",
        "For unto us a child is born, unto us a son is given: and the government shall be upon his shoulder: and his name shall be called Wonderful, Counsellor, The mighty God, The everlasting Father, The Prince of Peace.",
        KJV_NOTE),
      christmasFramedVerse("Good Tidings", "Luke 2:10–11",
        "Fear not: for, behold, I bring you good tidings of great joy, which shall be to all people. For unto you is born this day in the city of David a Saviour, which is Christ the Lord.",
        KJV_NOTE),
      christmasStatement("Glory", "The angels sang", "Glory to God in the highest, and on earth peace, good will toward men.", "", "Luke 2:14. " + KJV_NOTE),
      christmasPoint(1),
      christmasPoint(2),
      christmasPoint(3),
      christmasStatement("Carols", "Let's sing", "", "Carol title"),
      christmasEnd(),
    ],
  },
  {
    id: "wedding", label: "Special Services", name: "Wedding Ceremony", description: "Light and framed, with rings: readings, vows, rings, introduction",
    build: (details) => [
      weddingTitle(details),
      weddingStatement("Welcome", "Welcome", "Welcome, family and friends", "Welcome words"),
      weddingSplitVerse("Reading", "Genesis 2:24",
        "Therefore shall a man leave his father and his mother, and shall cleave unto his wife: and they shall be one flesh.",
        KJV_NOTE),
      weddingVerse("Love", "1 Corinthians 13:13", "And now abideth faith, hope, charity, these three; but the greatest of these is charity.", KJV_NOTE),
      weddingVows(),
      weddingRingsSlide(),
      weddingCord("Ecclesiastes 4:12", "And if one prevail against him, two shall withstand him; and a threefold cord is not quickly broken.", KJV_NOTE),
      weddingIntroduction(),
    ],
  },
  {
    id: "memorial", label: "Special Services", name: "Memorial Service", description: "Quiet and photo-led: order of service, scripture, tributes",
    build: (details) => [
      memorialTitle(details),
      memorialOrder(["Welcome", "Hymn", "Scripture reading", "Tributes", "Message", "Prayer", "Committal"]),
      memorialVerse("Psalm 23", "Psalm 23:1–3",
        "The LORD is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters. He restoreth my soul: he leadeth me in the paths of righteousness for his name's sake.",
        KJV_NOTE),
      memorialCenteredVerse("Comfort", "John 14:1–2",
        "Let not your heart be troubled: ye believe in God, believe also in me. In my Father's house are many mansions: if it were not so, I would have told you. I go to prepare a place for you.",
        KJV_NOTE),
      memorialTribute(),
      memorialStatement("Hope", "Our hope", "", "The message's main thought"),
      memorialVerse("Promise", "Revelation 21:4",
        "And God shall wipe away all tears from their eyes; and there shall be no more death, neither sorrow, nor crying, neither shall there be any more pain: for the former things are passed away.",
        KJV_NOTE),
      memorialStatement("Thank You", "Thank you", "Thank you for celebrating with us", "Closing words", "Reception or burial details"),
    ],
  },
];
