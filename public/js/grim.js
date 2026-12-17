// Dark theme colour grading for the procedural SVG art, done once when the SVG string is built
// (instead of a CSS filter on every portrait, which made phones repaint them during animations).
// Same chain as the old CSS filter: sepia → saturate → contrast → brightness, in sRGB.
export const GRIM = typeof document === 'undefined' || document.documentElement.dataset.theme !== 'kids';

function chain(sep, sat, con, bri) {
  const a = 1 - sep;
  const S = [
    [0.393 + 0.607 * a, 0.769 - 0.769 * a, 0.189 - 0.189 * a],
    [0.349 - 0.349 * a, 0.686 + 0.314 * a, 0.168 - 0.168 * a],
    [0.272 - 0.272 * a, 0.534 - 0.534 * a, 0.131 + 0.869 * a],
  ];
  const T = [
    [0.213 + 0.787 * sat, 0.715 - 0.715 * sat, 0.072 - 0.072 * sat],
    [0.213 - 0.213 * sat, 0.715 + 0.285 * sat, 0.072 - 0.072 * sat],
    [0.213 - 0.213 * sat, 0.715 - 0.715 * sat, 0.072 + 0.928 * sat],
  ];
  const mul = (M, v) => M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
  const cache = new Map();
  return (hex) => {
    let out = cache.get(hex);
    if (out) return out;
    let h = hex.slice(1);
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    let v = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    v = mul(T, mul(S, v)).map((x) => ((x - 0.5) * con + 0.5) * bri);
    out = '#' + v.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('');
    cache.set(hex, out);
    return out;
  };
}
const ART = chain(0.7, 0.5, 1.25, 0.68);      // card portraits, heroes, the merchant
const AVATAR = chain(0.8, 0.45, 1.3, 0.55);   // avatars: a little darker, they sit on dark medallions
const HEX = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;

export const grimArt = (svg) => (GRIM ? svg.replace(HEX, ART) : svg);
export const grimAvatar = (svg) => (GRIM ? svg.replace(HEX, AVATAR) : svg);
