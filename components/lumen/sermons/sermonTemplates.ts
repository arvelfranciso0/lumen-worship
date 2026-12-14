import type { LyricFontId, ParagraphFormat, Section, Sermon, SlideTextBox, TextRun } from "../data";
import { formatSermonDate } from "./sermons.ts";
import { linesFromTextBoxes, newTextBox, slideFromLayout } from "./slideDesign.ts";
import { tableText } from "./slideShapes.ts";
import { colorSchemeById } from "./themeColors.ts";

export type SermonDetails = Pick<Sermon, "title" | "preacher" | "date" | "series">;

// A template's colors and fonts, chosen to sit on its background; accent and card come from its color scheme.
type Palette = {
  lookId: string;
  colorScheme: string;
  heading: LyricFontId;
  body: LyricFontId;
  text: string;
  accent: string;
  soft: string;
  card: string;
};

export type SermonTemplate = {
  id: string;
  name: string;
  description: string;
  build: (details: SermonDetails) => Section[];
};

type BoxSpec = Partial<SlideTextBox> & Pick<SlideTextBox, "x" | "y" | "w" | "h">;

const textBox = (palette: Palette, spec: BoxSpec): SlideTextBox =>
  newTextBox({ text: "", fontSize: 4.5, align: "left", color: palette.text, font: palette.body, ...spec });

const accentBar = (palette: Palette, spec: BoxSpec): SlideTextBox =>
  newTextBox({ text: "", shape: "rect", fill: palette.accent, fontSize: 4, align: "center", color: palette.text, ...spec });

const eyebrow = (palette: Palette, text: string, spec: BoxSpec): SlideTextBox =>
  textBox(palette, { text, fontSize: 2.8, bold: true, spacing: 4, color: palette.accent, ...spec });

const bulleted = (count: number, bullet: ParagraphFormat["bullet"] = "disc"): ParagraphFormat[] =>
  Array.from({ length: count }, () => ({ bullet }));

function slide(palette: Palette, label: string, boxes: SlideTextBox[], note?: string): Section {
  return { label, lines: linesFromTextBoxes(boxes), lookId: palette.lookId, colorScheme: palette.colorScheme, textBoxes: boxes, ...(note ? { note } : {}) };
}

const subtitleOf = (details: SermonDetails) => [details.preacher, formatSermonDate(details.date)].filter(Boolean).join("  ·  ");

function titleSlide(palette: Palette, details: SermonDetails, kicker: string, note?: string): Section {
  return slide(palette, "Title", [
    eyebrow(palette, kicker.toUpperCase(), { x: 10, y: 22, w: 80, h: 7, align: "center" }),
    textBox(palette, {
      text: details.title, x: 8, y: 30, w: 84, h: 28, fontSize: 10, align: "center", bold: true, font: palette.heading,
      placeholder: "Sermon title",
    }),
    accentBar(palette, { x: 46, y: 60, w: 8, h: 0.8 }),
    textBox(palette, { text: subtitleOf(details), x: 14, y: 64, w: 72, h: 9, fontSize: 3.8, align: "center", color: palette.soft, placeholder: "Preacher · date" }),
  ], note);
}

// A statement's size: large for a short line, smaller as it grows.
function statementSize(text: string): number {
  const lineCount = text.split(/[\n\u000b]/).length;
  if (lineCount > 2 || text.length > 90) return 4.6;
  return text.length > 40 ? 6 : 8;
}

// A big centered statement under a small heading, like a sermon's main idea or a call to pray.
function statementSlide(palette: Palette, label: string, kicker: string, text: string, placeholder: string, note?: string): Section {
  return slide(palette, label, [
    eyebrow(palette, kicker.toUpperCase(), { x: 10, y: 24, w: 80, h: 7, align: "center" }),
    textBox(palette, { text, x: 10, y: 33, w: 80, h: 36, fontSize: statementSize(text), align: "center", bold: true, font: palette.heading, placeholder }),
    accentBar(palette, { x: 46, y: 72, w: 8, h: 0.8 }),
  ], note);
}

function scriptureSlide(palette: Palette, label: string, reference: string, verse: string, note?: string): Section {
  return slide(palette, label, [
    textBox(palette, { text: "“", x: 6, y: 4, w: 14, h: 26, fontSize: 24, color: palette.accent, font: palette.heading, bold: true }),
    textBox(palette, {
      text: verse, x: 12, y: 20, w: 76, h: 50, fontSize: 5.2, align: "center", italic: true, font: palette.heading,
      placeholder: "Paste the verse here (Insert → Bible Verses)",
    }),
    accentBar(palette, { x: 46, y: 73, w: 8, h: 0.8 }),
    textBox(palette, { text: reference, x: 20, y: 76, w: 60, h: 9, fontSize: 3.8, align: "center", bold: true, spacing: 2, color: palette.accent, placeholder: "Book 1:1" }),
  ], note);
}

function pointSlide(palette: Palette, number: number, note?: string): Section {
  return slide(palette, "Point " + number, [
    accentBar(palette, { x: 6, y: 12, w: 0.8, h: 76 }),
    textBox(palette, { text: String(number).padStart(2, "0"), x: 10, y: 10, w: 30, h: 16, fontSize: 10, bold: true, color: palette.accent, font: palette.heading }),
    textBox(palette, { x: 10, y: 28, w: 82, h: 16, fontSize: 7, bold: true, font: palette.heading, placeholder: "Main point " + number }),
    textBox(palette, {
      x: 10, y: 48, w: 82, h: 38, fontSize: 4.4, verticalAlign: "top", color: palette.soft, paragraphs: bulleted(1),
      placeholder: "Supporting scripture, illustration, or explanation",
    }),
  ], note);
}

// Bold "Label:" at the start of each item that has one.
function labelRuns(items: string[]): TextRun[] | undefined {
  const runs: TextRun[] = [];
  let offset = 0;
  for (const item of items) {
    const colon = item.indexOf(":");
    if (colon > 0) runs.push({ start: offset, end: offset + colon + 1, bold: true });
    offset += item.length + 1;
  }
  return runs.length > 0 ? runs : undefined;
}

// A heading with a list under it; with no items the list is left for the preacher to fill.
function listSlide(palette: Palette, label: string, kicker: string, heading: string, items: string[], placeholder: string, bullet: ParagraphFormat["bullet"] = "disc", note?: string): Section {
  return slide(palette, label, [
    eyebrow(palette, kicker.toUpperCase(), { x: 8, y: 8, w: 84, h: 6 }),
    textBox(palette, { text: heading, x: 8, y: 14, w: 84, h: 16, fontSize: 7.5, bold: true, font: palette.heading }),
    accentBar(palette, { x: 8, y: 31, w: 8, h: 0.8 }),
    textBox(palette, {
      text: items.join("\n"), runs: labelRuns(items), x: 8, y: 36, w: 84, h: 54, fontSize: 4.6, verticalAlign: "top",
      paragraphs: bulleted(Math.max(1, items.length), bullet).map((format) => ({ ...format, lineSpacing: 1.3 })), placeholder,
    }),
  ], note);
}

// Three side-by-side cards, each with a heading and a space to write in.
function cardsSlide(palette: Palette, label: string, heading: string, cards: { title: string; placeholder: string }[], note?: string): Section {
  const width = 27;
  const gap = (84 - width * cards.length) / Math.max(1, cards.length - 1);
  return slide(palette, label, [
    textBox(palette, { text: heading, x: 8, y: 8, w: 84, h: 14, fontSize: 7, bold: true, font: palette.heading, align: "center" }),
    ...cards.flatMap((card, cardIndex) => {
      const left = 8 + cardIndex * (width + gap);
      return [
        newTextBox({
          text: "", shape: "roundRect", fill: palette.card, outlineColor: palette.accent, outlineWidth: 1,
          x: left, y: 28, w: width, h: 60, fontSize: 4, align: "center", color: palette.text,
        }),
        textBox(palette, { text: card.title.toUpperCase(), x: left + 2, y: 32, w: width - 4, h: 9, fontSize: 3.4, bold: true, spacing: 2, align: "center", color: palette.accent }),
        textBox(palette, { x: left + 2, y: 43, w: width - 4, h: 42, fontSize: 3.8, align: "center", verticalAlign: "top", placeholder: card.placeholder }),
      ];
    }),
  ], note);
}

function tableSlide(palette: Palette, label: string, heading: string, table: string[][], note?: string): Section {
  const height = Math.min(64, table.length * 11);
  return slide(palette, label, [
    textBox(palette, { text: heading, x: 8, y: 8, w: 84, h: 14, fontSize: 7, bold: true, font: palette.heading }),
    accentBar(palette, { x: 8, y: 23, w: 8, h: 0.8 }),
    newTextBox({
      text: tableText(table), table, x: 8, y: 28, w: 84, h: height, fontSize: 3.6, align: "left", color: palette.text, font: palette.body,
      fill: palette.accent, tableLook: "medium", outlineColor: "#ffffff", tableBorders: "all",
    }),
  ], note);
}

// A palette whose accent is one of the scheme's accents and whose cards are its dark 2, so Design → Colors recolors them.
function palette(lookId: string, schemeId: string, accentIndex: number, fonts: Pick<Palette, "heading" | "body">, text: string, soft: string): Palette {
  const scheme = colorSchemeById(schemeId);
  return { lookId, colorScheme: scheme.id, ...fonts, text, soft, accent: scheme.accents[accentIndex], card: scheme.dark2 };
}

const SUNDAY = palette("navy", "gold", 3, { heading: "playfair", body: "inter" }, "#f8fafc", "#cbd5e1");
const STUDY = palette("dawn", "gold", 0, { heading: "merriweather", body: "sans" }, "#fdf6e3", "#e7d8b8");
const SERIES = palette("ember", "orange", 0, { heading: "bebas", body: "poppins" }, "#ffffff", "#fed7aa");
const COMMUNION = palette("maroon", "gold", 3, { heading: "playfair", body: "merriweather" }, "#fdf2f4", "#f3d6dc");
const WELCOME = palette("ocean", "ocean", 0, { heading: "poppins", body: "inter" }, "#ffffff", "#bae6fd");
const PRAYER = palette("twilight", "violet", 0, { heading: "playfair", body: "sans" }, "#f5f3ff", "#ddd6fe");

const KJV_NOTE = "Sample text is from the KJV; swap in your translation from Insert → Bible Verses.";

export const SERMON_TEMPLATES: SermonTemplate[] = [
  {
    id: "sunday", name: "Sunday Sermon", description: "Welcome, scripture, three points, application and prayer",
    build: (details) => [
      titleSlide(SUNDAY, details, "Sunday Worship"),
      statementSlide(SUNDAY, "Welcome", "Welcome", "We're glad you're here", "Welcome message", "Greet first-time guests and invite everyone to stand."),
      scriptureSlide(SUNDAY, "Scripture", "", "", "Read the passage aloud; invite the church to stand for the reading of God's Word."),
      statementSlide(SUNDAY, "Big Idea", "The Big Idea", "", "One sentence the church will remember"),
      pointSlide(SUNDAY, 1),
      pointSlide(SUNDAY, 2),
      pointSlide(SUNDAY, 3),
      listSlide(SUNDAY, "Application", "Live it out", "This week, let's…", [], "One practical step for each person"),
      statementSlide(SUNDAY, "Prayer", "Closing Prayer", "Let's pray", "Prayer"),
      scriptureSlide(SUNDAY, "Benediction", "Numbers 6:24–26",
        "The LORD bless thee, and keep thee: the LORD make his face shine upon thee, and be gracious unto thee: the LORD lift up his countenance upon thee, and give thee peace.",
        KJV_NOTE),
    ],
  },
  {
    id: "study", name: "Bible Study", description: "Walk through a passage: context, key words, questions",
    build: (details) => [
      titleSlide(STUDY, details, "Expository Study"),
      scriptureSlide(STUDY, "Passage", "", "", "The whole passage for today's study."),
      listSlide(STUDY, "Context", "Background", "Setting the scene", ["Author: ", "First readers: ", "Setting: "], "Who wrote it, to whom, and why"),
      tableSlide(STUDY, "Key Words", "Key words", [["Word", "Original", "Meaning"], ["", "", ""], ["", "", ""], ["", "", ""]]),
      cardsSlide(STUDY, "Study", "Read it closely", [
        { title: "Observe", placeholder: "What does it say?" },
        { title: "Interpret", placeholder: "What does it mean?" },
        { title: "Apply", placeholder: "How should we live?" },
      ]),
      listSlide(STUDY, "Discussion", "Talk it over", "Discussion questions", [], "Questions for small groups", "number"),
      statementSlide(STUDY, "Takeaway", "Takeaway", "", "The truth to carry into the week"),
    ],
  },
  {
    id: "series", name: "Sermon Series", description: "Series title, last week's recap, this week's message",
    build: (details) => [
      titleSlide(SERIES, details, details.series || "Sermon Series", "Change the series name in the small heading above the title."),
      listSlide(SERIES, "Recap", "Last week", "Where we've been", [], "A quick reminder of last week's message"),
      scriptureSlide(SERIES, "Scripture", "", ""),
      statementSlide(SERIES, "This Week", "This week", details.title, "This week's message"),
      pointSlide(SERIES, 1),
      pointSlide(SERIES, 2),
      pointSlide(SERIES, 3),
      statementSlide(SERIES, "Next Week", "Next week", "", "What's coming next week"),
    ],
  },
  {
    id: "communion", name: "Communion", description: "The Lord's Supper: the bread, the cup and thanksgiving",
    build: (details) => [
      titleSlide(COMMUNION, details, "The Lord's Supper"),
      scriptureSlide(COMMUNION, "Examine", "1 Corinthians 11:28",
        "But let a man examine himself, and so let him eat of that bread, and drink of that cup.", KJV_NOTE),
      scriptureSlide(COMMUNION, "The Bread", "1 Corinthians 11:23–24",
        "The Lord Jesus the same night in which he was betrayed took bread: and when he had given thanks, he brake it, and said, Take, eat: this is my body, which is broken for you: this do in remembrance of me.",
        KJV_NOTE),
      scriptureSlide(COMMUNION, "The Cup", "1 Corinthians 11:25",
        "After the same manner also he took the cup, when he had supped, saying, This cup is the new testament in my blood: this do ye, as oft as ye drink it, in remembrance of me.",
        KJV_NOTE),
      statementSlide(COMMUNION, "Proclaim", "Until he comes", "For as often as ye eat this bread, and drink this cup, ye do shew the Lord's death till he come.", "", "1 Corinthians 11:26. " + KJV_NOTE),
      statementSlide(COMMUNION, "Thanksgiving", "Prayer of thanksgiving", "Thank you, Jesus", "Prayer"),
    ],
  },
  {
    id: "welcome", name: "Welcome & Announcements", description: "Welcome, this week's events, giving and prayer",
    build: (details) => [
      titleSlide(WELCOME, details, "Welcome to church"),
      tableSlide(WELCOME, "This Week", "This week", [["Day", "Event", "Time"], ["", "", ""], ["", "", ""], ["", "", ""]]),
      listSlide(WELCOME, "Announcements", "Announcements", "What's happening", [], "Ministry news, events and sign-ups"),
      scriptureSlide(WELCOME, "Giving", "2 Corinthians 9:7",
        "Every man according as he purposeth in his heart, so let him give; not grudgingly, or of necessity: for God loveth a cheerful giver.",
        "Tithes and offerings. " + KJV_NOTE),
      listSlide(WELCOME, "Prayer Requests", "Pray with us", "Prayer requests", [], "Names and needs to pray for"),
      listSlide(WELCOME, "Connect", "Get connected", "Next steps", ["Join a small group", "Serve on a team", "Talk to us after the service"], ""),
      statementSlide(WELCOME, "See You", "See you next Sunday", "God bless you", "Closing words"),
    ],
  },
  {
    id: "prayer", name: "Prayer & Worship", description: "Call to worship, prayer focus, reflection and doxology",
    build: (details) => [
      titleSlide(PRAYER, details, "Prayer & Worship"),
      scriptureSlide(PRAYER, "Call to Worship", "Psalm 95:6", "O come, let us worship and bow down: let us kneel before the LORD our maker.", KJV_NOTE),
      listSlide(PRAYER, "Prayer Focus", "Let's pray for", "Prayer focus", ["Our church", "Our families", "Our city", "The nations"], ""),
      statementSlide(PRAYER, "Reflection", "Silent reflection", "Be still, and know that I am God", "", "Psalm 46:10. Give the room a few quiet minutes."),
      statementSlide(PRAYER, "Response", "Our response", "", "A song, a prayer, or a moment at the altar"),
      statementSlide(PRAYER, "Doxology", "Doxology",
        "Praise God, from whom all blessings flow;\u000bPraise Him, all creatures here below;\u000bPraise Him above, ye heavenly host;\u000bPraise Father, Son, and Holy Ghost.",
        ""),
    ],
  },
];

// A blank sermon's one title slide, in the editor's default colors.
function blankSermonSlides(details: SermonDetails, textColor: string): Section[] {
  const titleSlide = slideFromLayout("title", "Title", textColor);
  titleSlide.textBoxes = titleSlide.textBoxes?.map((box, boxIndex) => ({
    ...box, text: boxIndex === 0 ? details.title : boxIndex === 1 ? details.preacher : "",
  }));
  titleSlide.lines = [details.title, details.preacher].filter(Boolean);
  return [titleSlide];
}

// The slides a new sermon starts with; null or an unknown template is a blank sermon.
export function sermonTemplateSlides(templateId: string | null, details: SermonDetails, textColor: string): Section[] {
  const template = SERMON_TEMPLATES.find((candidate) => candidate.id === templateId);
  return template ? template.build(details) : blankSermonSlides(details, textColor);
}
