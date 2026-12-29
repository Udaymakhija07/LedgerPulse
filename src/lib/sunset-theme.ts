/**
 * Smooth scroll-reactive Sunset -> Rose Dusk -> Twilight -> Midnight interpolator.
 * Computes high-contrast CSS custom properties for every scroll progress t in [0, 1].
 */

type RGB = [number, number, number];

interface Stop {
  t: number;
  skyTop: RGB;
  skyMid: RGB;
  skyBot: RGB;
  text: RGB;
  muted: RGB;
  cardBg: RGB;
  cardAlpha: number;
  cardBorder: RGB;
  borderAlpha: number;
  navBg: RGB;
  navAlpha: number;
  accent: RGB;
  accentText: RGB;
  sunCore: RGB;
  sunGlow: RGB;
  ridgeNear: RGB;
  ridgeFar: RGB;
}

const STOPS: Stop[] = [
  // 0.00 — Golden Hour (warm cream, peach, apricot sunlight)
  {
    t: 0,
    skyTop: [253, 244, 232],     // #FDF4E8
    skyMid: [251, 224, 198],     // #FBE0C6
    skyBot: [244, 195, 162],     // #F4C3A2
    text: [38, 24, 20],          // #261814 (very high contrast!)
    muted: [108, 76, 62],        // #6C4C3E
    cardBg: [255, 251, 246],     // warm ivory glass
    cardAlpha: 0.72,
    cardBorder: [180, 128, 96],
    borderAlpha: 0.22,
    navBg: [253, 244, 232],
    navAlpha: 0.78,
    accent: [204, 88, 56],       // burnt sunset terracotta
    accentText: [255, 250, 245],
    sunCore: [255, 214, 130],    // warm golden sun
    sunGlow: [255, 152, 92],     // apricot halo
    ridgeFar: [224, 154, 124],
    ridgeNear: [194, 118, 94],
  },
  // 0.35 — Coral Sunset / Amber Horizon
  {
    t: 0.35,
    skyTop: [242, 186, 158],     // #F2BA9E
    skyMid: [219, 138, 128],     // #DB8A80
    skyBot: [152, 96, 114],      // #986072
    text: [40, 18, 22],          // deep warm plum-espresso
    muted: [92, 48, 56],
    cardBg: [255, 242, 236],
    cardAlpha: 0.68,
    cardBorder: [148, 78, 86],
    borderAlpha: 0.24,
    navBg: [238, 178, 152],
    navAlpha: 0.76,
    accent: [164, 58, 62],       // deep rose-crimson
    accentText: [255, 248, 244],
    sunCore: [255, 156, 98],     // tangerine setting sun
    sunGlow: [232, 94, 96],      // coral halo
    ridgeFar: [146, 82, 98],
    ridgeNear: [98, 54, 72],
  },
  // 0.68 — Deep Twilight / Velvet Dusk
  {
    t: 0.68,
    skyTop: [68, 48, 78],        // #44304E
    skyMid: [42, 34, 64],        // #2A2240
    skyBot: [24, 24, 48],        // #181830
    text: [248, 238, 228],       // warm moonlight ivory
    muted: [204, 184, 198],      // dusty lavender-sand
    cardBg: [52, 40, 72],        // smoked dusk glass
    cardAlpha: 0.62,
    cardBorder: [236, 186, 174],
    borderAlpha: 0.16,
    navBg: [52, 38, 66],
    navAlpha: 0.76,
    accent: [244, 148, 110],     // warm ember glow
    accentText: [30, 18, 26],
    sunCore: [238, 108, 96],     // fading crimson ember
    sunGlow: [184, 74, 108],     // magenta twilight glow
    ridgeFar: [48, 36, 66],
    ridgeNear: [28, 22, 46],
  },
  // 1.00 — Midnight Starlight
  {
    t: 1.0,
    skyTop: [18, 20, 38],        // #121426
    skyMid: [11, 13, 27],        // #0B0D1B
    skyBot: [6, 7, 15],          // #06070F
    text: [245, 240, 236],       // crisp starlight white
    muted: [168, 174, 198],      // calm slate-silver
    cardBg: [20, 23, 42],        // obsidian glass
    cardAlpha: 0.74,
    cardBorder: [196, 182, 224],
    borderAlpha: 0.14,
    navBg: [13, 15, 30],
    navAlpha: 0.8,
    accent: [244, 162, 112],     // warm amber moonlight
    accentText: [18, 14, 24],
    sunCore: [220, 110, 96],
    sunGlow: [92, 62, 128],
    ridgeFar: [20, 22, 42],
    ridgeNear: [10, 11, 22],
  },
];

function lerp(a: number, b: number, f: number) {
  return a + (b - a) * f;
}

function lerpRGB(a: RGB, b: RGB, f: number): RGB {
  return [
    Math.round(lerp(a[0], b[0], f)),
    Math.round(lerp(a[1], b[1], f)),
    Math.round(lerp(a[2], b[2], f)),
  ];
}

function rgbStr(c: RGB) {
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function rgbaStr(c: RGB, a: number) {
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a.toFixed(3)})`;
}

export function getPhaseLabel(progress: number): {
  label: string;
  phase: "golden" | "sunset" | "twilight" | "midnight";
} {
  if (progress < 0.28) return { label: "Golden Hour", phase: "golden" };
  if (progress < 0.56) return { label: "Sunset Dusk", phase: "sunset" };
  if (progress < 0.82) return { label: "Twilight", phase: "twilight" };
  return { label: "Midnight", phase: "midnight" };
}

export function computeSunsetVars(rawProgress: number): {
  vars: Record<string, string>;
  isDark: boolean;
  starOpacity: number;
  sunTranslateY: number;
  sunScale: number;
} {
  const t = Math.max(0, Math.min(1, rawProgress));
  let s0 = STOPS[0];
  let s1 = STOPS[STOPS.length - 1];

  for (let i = 0; i < STOPS.length - 1; i++) {
    if (t >= STOPS[i].t && t <= STOPS[i + 1].t) {
      s0 = STOPS[i];
      s1 = STOPS[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, s1.t - s0.t);
  const f = (t - s0.t) / span;

  const skyTop = lerpRGB(s0.skyTop, s1.skyTop, f);
  const skyMid = lerpRGB(s0.skyMid, s1.skyMid, f);
  const skyBot = lerpRGB(s0.skyBot, s1.skyBot, f);
  const text = lerpRGB(s0.text, s1.text, f);
  const muted = lerpRGB(s0.muted, s1.muted, f);
  const cardBg = lerpRGB(s0.cardBg, s1.cardBg, f);
  const cardAlpha = lerp(s0.cardAlpha, s1.cardAlpha, f);
  const cardBorder = lerpRGB(s0.cardBorder, s1.cardBorder, f);
  const borderAlpha = lerp(s0.borderAlpha, s1.borderAlpha, f);
  const navBg = lerpRGB(s0.navBg, s1.navBg, f);
  const navAlpha = lerp(s0.navAlpha, s1.navAlpha, f);
  const accent = lerpRGB(s0.accent, s1.accent, f);
  const accentText = lerpRGB(s0.accentText, s1.accentText, f);
  const sunCore = lerpRGB(s0.sunCore, s1.sunCore, f);
  const sunGlow = lerpRGB(s0.sunGlow, s1.sunGlow, f);
  const ridgeFar = lerpRGB(s0.ridgeFar, s1.ridgeFar, f);
  const ridgeNear = lerpRGB(s0.ridgeNear, s1.ridgeNear, f);

  const isDark = t >= 0.5;
  const starOpacity = t <= 0.45 ? 0 : Math.min(1, (t - 0.45) / 0.42);
  const sunTranslateY = t * 340; // physically sets below horizon ridge!
  const sunScale = 1 - t * 0.14;

  const vars: Record<string, string> = {
    "--sky-top": rgbStr(skyTop),
    "--sky-mid": rgbStr(skyMid),
    "--sky-bot": rgbStr(skyBot),
    "--sun-text": rgbStr(text),
    "--sun-muted": rgbStr(muted),
    "--sun-card": rgbaStr(cardBg, cardAlpha),
    "--sun-card-strong": rgbaStr(cardBg, Math.min(0.92, cardAlpha + 0.16)),
    "--sun-border": rgbaStr(cardBorder, borderAlpha),
    "--sun-divider": rgbaStr(cardBorder, borderAlpha * 0.72),
    "--sun-nav": rgbaStr(navBg, navAlpha),
    "--sun-accent": rgbStr(accent),
    "--sun-accent-soft": rgbaStr(accent, isDark ? 0.18 : 0.13),
    "--sun-accent-text": rgbStr(accentText),
    "--sun-core": rgbStr(sunCore),
    "--sun-glow": rgbaStr(sunGlow, 0.58),
    "--ridge-far": rgbStr(ridgeFar),
    "--ridge-near": rgbStr(ridgeNear),
    "--sun-input": rgbaStr(cardBg, isDark ? 0.52 : 0.85),
    "--sun-track": rgbaStr(text, isDark ? 0.14 : 0.1),
  };

  return { vars, isDark, starOpacity, sunTranslateY, sunScale };
}
