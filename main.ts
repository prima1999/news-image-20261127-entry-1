// The World - Friday 27 November 2026.
// A program that draws a newspaper front page summarising the day's
// world news, and writes it as a 1024x1024 PNG to the output directory.
// Node standard library only. The PNG encoder and the 5x7 bitmap font
// are implemented here from scratch; there is no network access and
// no external asset of any kind.
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

type RGB = [number, number, number];
const PAPER: RGB = [247, 242, 231];
const INK: RGB = [18, 18, 18];
const RED: RGB = [176, 32, 32];
const BLUE: RGB = [28, 74, 128];
const TEAL: RGB = [32, 110, 96];
const GRAY: RGB = [104, 98, 88];
const LIGHT: RGB = [216, 208, 192];
const GOLD: RGB = [176, 132, 32];
const SKY: RGB = [127, 168, 201];

const img = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) {
  img[i * 3] = PAPER[0];
  img[i * 3 + 1] = PAPER[1];
  img[i * 3 + 2] = PAPER[2];
}

function px(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3;
  img[o] = c[0];
  img[o + 1] = c[1];
  img[o + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) {
      px(i, j, c);
    }
  }
}

function hline(x: number, y: number, w: number, t: number, c: RGB): void {
  fillRect(x, y, w, t, c);
}

function vline(x: number, y: number, h: number, t: number, c: RGB): void {
  fillRect(x, y, t, h, c);
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  hline(x, y, w, 1, c);
  hline(x, y + h - 1, w, 1, c);
  vline(x, y, h, 1, c);
  vline(x + w - 1, y, h, 1, c);
}

function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    px(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = -r; y <= r; y++) {
    const hw = Math.floor(Math.sqrt(r * r - y * y));
    for (let x = -hw; x <= hw; x++) {
      px(cx + x, cy + y, c);
    }
  }
}

function circle(cx: number, cy: number, r: number, c: RGB): void {
  let x = r;
  let y = 0;
  let e = 1 - r;
  while (x >= y) {
    px(cx + x, cy + y, c);
    px(cx + y, cy + x, c);
    px(cx - y, cy + x, c);
    px(cx - x, cy + y, c);
    px(cx - x, cy - y, c);
    px(cx - y, cy - x, c);
    px(cx + y, cy - x, c);
    px(cx + x, cy - y, c);
    y++;
    if (e < 0) {
      e += 2 * y + 1;
    } else {
      x--;
      e += 2 * (y - x) + 1;
    }
  }
}

function fillPoly(pts: [number, number][], c: RGB): void {
  let minY = H;
  let maxY = 0;
  for (const p of pts) {
    minY = Math.min(minY, p[1]);
    maxY = Math.max(maxY, p[1]);
  }
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        const t = (y - a[1]) / (b[1] - a[1]);
        xs.push(Math.round(a[0] + t * (b[0] - a[0])));
      }
    }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = xs[k]; x <= xs[k + 1]; x++) {
        px(x, y, c);
      }
    }
  }
}

// A compact 5x7 bitmap font. Each glyph is seven rows; each row is a
// five-bit number where the highest bit is the leftmost pixel.
const FONT: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 6, 8, 16, 31],
  "3": [31, 2, 4, 2, 1, 17, 14],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [6, 8, 16, 30, 17, 17, 14],
  "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 2, 12],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 12, 12],
  ",": [0, 0, 0, 0, 12, 4, 8],
  ":": [0, 12, 12, 0, 12, 12, 0],
  ";": [0, 12, 12, 0, 12, 4, 8],
  "'": [4, 4, 8, 0, 0, 0, 0],
  "-": [0, 0, 0, 14, 0, 0, 0],
  "!": [4, 4, 4, 4, 4, 0, 4],
  "?": [14, 17, 1, 6, 4, 0, 4],
  "/": [1, 2, 2, 4, 8, 8, 16],
  "(": [2, 4, 8, 8, 8, 4, 2],
  ")": [8, 4, 2, 2, 2, 4, 8],
  "&": [12, 18, 20, 8, 21, 18, 13],
  "%": [25, 26, 2, 4, 8, 22, 19],
  "+": [0, 4, 4, 14, 4, 4, 0],
  "=": [0, 0, 31, 0, 31, 0, 0],
  '"': [10, 10, 0, 0, 0, 0, 0],
  "*": [0, 21, 14, 31, 14, 21, 0],
  $: [4, 15, 20, 14, 5, 30, 4],
};
const BLANK: number[] = [0, 0, 0, 0, 0, 0, 0];

function drawText(x: number, y: number, text: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of text) {
    const g = FONT[ch] || BLANK;
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if ((g[r] >> (4 - col)) & 1) {
          fillRect(cx + col * scale, y + r * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}

function textWidth(text: string, scale: number): number {
  return text.length * 6 * scale - scale;
}

function centerText(cx: number, y: number, text: string, scale: number, c: RGB): void {
  drawText(cx - Math.floor(textWidth(text, scale) / 2), y, text, scale, c);
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur.length === 0) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += " " + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur.length > 0) lines.push(cur);
  return lines;
}

// PNG encoding: CRC32 table, chunk writer, and the encoder itself.
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    img.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- Pictograms: small flat geometric motifs, one per main story. ----

function drawDrone(cx: number, cy: number): void {
  line(cx - 34, cy - 16, cx + 34, cy + 16, INK);
  line(cx + 34, cy - 16, cx - 34, cy + 16, INK);
  fillRect(cx - 26, cy - 7, 52, 14, INK);
  fillRect(cx - 10, cy - 3, 20, 6, PAPER);
  fillCircle(cx - 40, cy - 20, 9, INK);
  fillCircle(cx + 40, cy - 20, 9, INK);
  fillCircle(cx - 40, cy + 20, 9, INK);
  fillCircle(cx + 40, cy + 20, 9, INK);
  fillCircle(cx - 40, cy - 20, 4, PAPER);
  fillCircle(cx + 40, cy - 20, 4, PAPER);
  fillCircle(cx - 40, cy + 20, 4, PAPER);
  fillCircle(cx + 40, cy + 20, 4, PAPER);
  fillCircle(cx, cy + 10, 3, RED);
}

function drawSkyline(x: number, y: number, w: number, h: number): void {
  fillRect(x, y + 12, 46, h - 12, INK);
  fillRect(x + 54, y + 2, 40, h - 2, INK);
  fillRect(x + 102, y + 16, 52, h - 16, INK);
  fillRect(x + 162, y + 8, 38, h - 8, GRAY);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      fillRect(x + 6 + c * 10, y + 16 + r * 8, 4, 4, LIGHT);
      fillRect(x + 60 + c * 9, y + 8 + r * 8, 4, 4, LIGHT);
    }
  }
  fillCircle(x + 74, y - 2, 6, GRAY);
  fillCircle(x + 82, y - 8, 8, GRAY);
  fillCircle(x + 92, y - 4, 5, GRAY);
}

function drawStorm(x: number, y: number, w: number, h: number): void {
  fillCircle(x + 30, y + 10, 12, BLUE);
  fillCircle(x + 52, y + 6, 15, BLUE);
  fillCircle(x + 76, y + 11, 11, BLUE);
  fillRect(x + 22, y + 10, 64, 10, BLUE);
  fillPoly(
    [
      [x + 100, y + 2],
      [x + 92, y + 14],
      [x + 100, y + 14],
      [x + 94, y + 26],
      [x + 108, y + 10],
      [x + 100, y + 10],
    ],
    GOLD
  );
  line(x + 30, y + 26, x + 24, y + 28, BLUE);
  line(x + 52, y + 26, x + 46, y + 28, BLUE);
  line(x + 74, y + 26, x + 68, y + 28, BLUE);
  line(x + 120, y + 22, x + 116, y + 28, BLUE);
  line(x + 136, y + 22, x + 132, y + 28, BLUE);
}

function drawBars(x: number, y: number, w: number, h: number): void {
  hline(x, y + h - 1, w, 2, INK);
  fillRect(x + 6, y + 2, 26, h - 3, BLUE);
  fillRect(x + 42, y + 12, 26, h - 13, TEAL);
  fillRect(x + 78, y + 22, 26, h - 23, RED);
  drawText(x + 118, y + 2, "77,000", 1, INK);
  drawText(x + 118, y + 12, "DOWN", 1, INK);
  drawText(x + 118, y + 22, "90%", 1, INK);
}

function drawChess(x: number, y: number, cell: number): void {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 0) {
        fillRect(x + c * cell, y + r * cell, cell, cell, INK);
      } else {
        fillRect(x + c * cell, y + r * cell, cell, cell, PAPER);
      }
    }
  }
  rect(x, y, 8 * cell, 8 * cell, INK);
  fillCircle(x + 3 * cell + 2, y + 2 * cell + 2, 3, PAPER);
  circle(x + 3 * cell + 2, y + 2 * cell + 2, 3, INK);
  fillCircle(x + 5 * cell + 2, y + 5 * cell + 2, 3, INK);
  fillRect(x + 8 * cell + 8, y + 2, 60, 30, LIGHT);
  drawText(x + 8 * cell + 12, y + 6, "1.5", 2, INK);
  drawText(x + 8 * cell + 12, y + 20, "1.5", 2, INK);
}

function drawCourt(x: number, y: number, w: number, h: number): void {
  fillPoly(
    [
      [x, y + 12],
      [x + Math.floor(w / 2), y],
      [x + w, y + 12],
    ],
    INK
  );
  fillRect(x + 6, y + 16, 8, h - 22, INK);
  fillRect(x + Math.floor(w / 2) - 4, y + 16, 8, h - 22, INK);
  fillRect(x + w - 14, y + 16, 8, h - 22, INK);
  fillRect(x, y + h - 6, w, 6, INK);
}

function drawShip(x: number, y: number, w: number, h: number): void {
  fillPoly(
    [
      [x, y + 16],
      [x + w, y + 16],
      [x + w - 14, y + h - 8],
      [x + 14, y + h - 8],
    ],
    BLUE
  );
  fillRect(x + 40, y + 4, 12, 12, RED);
  line(x + 78, y + 16, x + 78, y + 2, INK);
  line(x + 78, y + 2, x + 92, y + 6, RED);
  line(x + 92, y + 6, x + 78, y + 10, RED);
  hline(x, y + h - 2, w, 2, SKY);
  hline(x + 12, y + h - 5, w - 24, 1, SKY);
}

function drawAfrica(x: number, y: number): void {
  fillPoly(
    [
      [x + 8, y],
      [x + 26, y],
      [x + 34, y + 8],
      [x + 30, y + 24],
      [x + 20, y + 32],
      [x + 12, y + 20],
      [x + 6, y + 8],
    ],
    TEAL
  );
  fillRect(x + 46, y + 2, 6, 18, RED);
  fillRect(x + 40, y + 8, 18, 6, RED);
}

// ---- Simplified world map with story locations marked in red. ----
function drawWorldMap(): void {
  const dots: [number, number][] = [
    [286, 169],
    [485, 163],
    [501, 166],
    [489, 170],
    [578, 174],
    [614, 175],
    [552, 192],
    [692, 175],
  ];
  fillPoly(
    [
      [150, 160],
      [185, 152],
      [255, 152],
      [280, 160],
      [268, 170],
      [235, 174],
      [215, 184],
      [185, 186],
      [158, 178],
      [148, 168],
    ],
    TEAL
  );
  fillPoly(
    [
      [295, 150],
      [312, 150],
      [314, 158],
      [298, 158],
    ],
    TEAL
  );
  fillPoly(
    [
      [240, 186],
      [268, 186],
      [276, 196],
      [262, 212],
      [244, 206],
      [236, 194],
    ],
    TEAL
  );
  fillPoly(
    [
      [478, 156],
      [512, 150],
      [528, 158],
      [514, 168],
      [488, 168],
      [476, 162],
    ],
    TEAL
  );
  fillPoly(
    [
      [478, 170],
      [516, 168],
      [534, 178],
      [528, 200],
      [504, 214],
      [486, 202],
      [476, 184],
    ],
    TEAL
  );
  fillPoly(
    [
      [528, 150],
      [640, 146],
      [700, 152],
      [758, 158],
      [748, 172],
      [700, 180],
      [640, 184],
      [580, 182],
      [542, 172],
      [530, 160],
    ],
    TEAL
  );
  fillPoly(
    [
      [700, 196],
      [742, 192],
      [762, 198],
      [746, 210],
      [712, 210],
    ],
    TEAL
  );
  for (const d of dots) {
    fillCircle(d[0], d[1], 3, RED);
  }
  drawText(836, 202, "STORY SITES IN RED", 1, GRAY);
}

// ---- Front page layout. ----
const INDEX_ITEMS: string[] = [
  'TRUMP SEEKS PROBE INTO "FAKE" GDP DATA',
  "TRUMP TO PUTIN: PULL BACK IN EUROPE",
  "US PLANS NEW TARIFFS ON EU AND CHINA",
  "NATO CHIEF: RUSSIA MUST NOT EXPAND WAR",
  "ZELENSKYY: KYIV HIT SHIP IN LIBYA",
  "POPE FRANCIS DIARIES TELL OF VISIONS",
  "UN: 47,000 WOMEN KILLED BY RELATIVES",
  "BOMB THREATS HIT SCHOOLS IN GERMANY",
  "HOSTAGES SEIZED IN COLOMBIA MARKET",
  "CHINA EXECUTES OFFICIAL FOR SPYING",
  "SOLOMON ISLANDS EYES AUSTRALIA PACT",
  "NEPAL DECLARES 4,000 LANDSLIDE DEAD",
  "BELGIUM OPENS BIGGEST SATELLITE PLANT",
  "KIM JONG UN VOWS MORE NUCLEAR ARMS",
  "HOUTHI STRIKE HITS SAUDI REFINERY",
  "BANGKOK REFINERY BLAST INJURES NINE",
  "NEW ZEALAND FINAL VOTE COUNT IS OUT",
  "INDIA TOP COURT RULES ON PMLA CASES",
  "MUSK: US CHILDREN TO GET SPACEX SHARES",
  "UK TRAIN KNIFEMAN GUILTY OF MURDER BIDS",
  "BLACK FRIDAY: HALF OF DEALS NO CHEAPER",
  "GAZA MENINGITIS CASES SURGE, UN WARNS",
  "GUARDIOLA CALLS FOR END TO GAZA HORROR",
  "INDIA CABINET BACKS FACTORY SCHEME",
];

function drawFrontPage(): void {
  // Masthead.
  hline(28, 10, 968, 2, INK);
  centerText(512, 22, "THE WORLD", 13, INK);
  drawText(28, 120, "EST. 2026", 2, GRAY);
  centerText(512, 120, "FRIDAY 27 NOVEMBER 2026", 2, INK);
  drawText(996 - textWidth("ONE DAY ONLY", 2), 120, "ONE DAY ONLY", 2, GRAY);
  hline(28, 140, 968, 2, INK);
  hline(28, 144, 968, 1, INK);

  // World map band.
  drawWorldMap();

  // Lead story: Kuwait drone strike.
  drawText(28, 226, "GULF CRISIS", 2, RED);
  const leadHead = wrapText("TWO ITALIANS KILLED IN KUWAIT DRONE STRIKE", 22);
  for (let i = 0; i < leadHead.length; i++) {
    drawText(28, 246 + i * 28, leadHead[i], 4, INK);
  }
  const leadDeck = wrapText(
    "ITALY AND KUWAIT BLAME IRAN FOR THE ATTACK ON AN AIR DEFENCE SITE. TEHRAN DENIES ANY ROLE.",
    52
  );
  for (let i = 0; i < leadDeck.length; i++) {
    drawText(28, 310 + i * 16, leadDeck[i], 2, INK);
  }
  rect(680, 222, 316, 130, INK);
  rect(684, 226, 308, 122, LIGHT);
  drawDrone(838, 278);
  centerText(838, 332, "DRONES HIT AN AIR DEFENCE SITE", 1, GRAY);

  hline(28, 360, 968, 2, INK);

  // Row two: Gaza and the Thanksgiving storm.
  drawText(28, 372, "GAZA", 2, RED);
  drawText(28, 392, "ISRAEL KILLS 10 IN GAZA", 3, INK);
  drawText(28, 416, "AS HAMAS WEIGHS REPLY", 3, INK);
  drawText(28, 444, "STRIKES KILL 10 AS TRUCE TALKS STALL.", 2, INK);
  drawText(28, 460, "16 SCHOOLCHILDREN DEAD SINCE NOVEMBER.", 2, INK);
  drawSkyline(28, 478, 200, 22);
  vline(508, 372, 128, 1, LIGHT);
  drawText(524, 372, "UNITED STATES", 2, RED);
  drawText(524, 392, "STORMS SNARL THANKSGIVING", 3, INK);
  drawText(524, 416, "800,000 LOSE POWER", 3, INK);
  drawText(524, 444, "NEW YORK POSTPONES ITS 100TH MACY", 2, INK);
  drawText(524, 460, "PARADE AS FLIGHTS ARE GROUNDED.", 2, INK);
  drawStorm(524, 478, 200, 22);

  hline(28, 508, 968, 2, INK);

  // Row three: Britain, chess, Depardieu.
  drawText(28, 518, "BRITAIN", 2, RED);
  drawText(28, 538, "UK NET MIGRATION", 3, INK);
  drawText(28, 562, "FALLS TO 77,000", 3, INK);
  drawText(28, 590, "LOWEST SINCE 1997 OUTSIDE", 2, INK);
  drawText(28, 606, "THE PANDEMIC.", 2, INK);
  drawBars(28, 624, 180, 28);
  vline(348, 518, 134, 1, LIGHT);
  drawText(356, 518, "SPORT", 2, RED);
  drawText(356, 538, "CHESS: THIRD DRAW", 3, INK);
  drawText(356, 562, "IN A ROW", 3, INK);
  drawText(356, 590, "GUKESH AND SINDAROV TIED", 2, INK);
  drawText(356, 606, "1.5-1.5 AFTER GAME 3.", 2, INK);
  drawChess(356, 624, 4);
  vline(676, 518, 134, 1, LIGHT);
  drawText(684, 518, "FRANCE", 2, RED);
  drawText(684, 538, "DEPARDIEU TO FACE", 3, INK);
  drawText(684, 562, "RAPE TRIAL", 3, INK);
  drawText(684, 590, "PARIS COURT RULES ON", 2, INK);
  drawText(684, 606, "2018 CASE.", 2, INK);
  drawCourt(684, 624, 120, 28);

  hline(28, 660, 968, 2, INK);

  // Row four: Ibiza tanker and Congo Ebola.
  drawText(28, 672, "MEDITERRANEAN", 2, RED);
  drawText(28, 692, "TANKER CAPSIZES OFF", 3, INK);
  drawText(28, 716, "IBIZA, ONE DEAD", 3, INK);
  drawText(28, 744, "DIESEL SHIP HELD UP TO 7,000 TONNES.", 2, INK);
  drawText(28, 760, "ONE CREW MEMBER KILLED.", 2, INK);
  drawShip(28, 776, 180, 22);
  vline(508, 672, 128, 1, LIGHT);
  drawText(524, 672, "HEALTH", 2, RED);
  drawText(524, 692, "EBOLA IN CONGO TOPS", 3, INK);
  drawText(524, 716, "12,000 CASES", 3, INK);
  drawText(524, 744, "NEARLY 6,000 DEAD AS FIGHTING", 2, INK);
  drawText(524, 760, "HITS THE RESPONSE.", 2, INK);
  drawAfrica(880, 764);

  hline(28, 800, 968, 2, INK);

  // Also today: index of 24 more stories in two columns.
  drawText(28, 808, "ALSO TODAY - 24 MORE STORIES", 3, INK);
  hline(28, 834, 968, 1, INK);
  for (let i = 0; i < INDEX_ITEMS.length; i++) {
    const col = i < 12 ? 0 : 1;
    const row = i % 12;
    const x = col === 0 ? 28 : 524;
    const y = 842 + row * 15;
    fillRect(x, y + 4, 6, 6, RED);
    drawText(x + 12, y, INDEX_ITEMS[i], 2, INK);
  }
}

function main(): void {
  drawFrontPage();
  const png = encodePNG();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png);
  console.log("Wrote " + outPath + " (" + png.length + " bytes, " + W + "x" + H + ")");
}

main();
