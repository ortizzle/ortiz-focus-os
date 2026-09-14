// icon.js — recolors the app icon to match the selected accent, live.
// icons/icon-*.png ship pre-colored for the default accent (teal); this
// module retints them in a <canvas> so the browser-tab favicon and the
// iOS "Add to Home Screen" icon always match whatever accent is selected,
// with no build step and no extra image files to keep in sync.

const MASTER_SRC = './icons/icon-192.png';
const MASTER_RGB = [23, 147, 108]; // teal, must match icons/icon-192.png's background

// Light-mode accent hexes — mirrors the [data-accent] rules in styles.css.
// Icons use a fixed (light-mode) tint regardless of dark/light theme, same
// as the shipped master.
const ACCENT_HEX = {
  blue: '#1f6fbd',
  teal: '#17936c',
  indigo: '#534AB7',
  plum: '#993556',
  amber: '#854F0B',
};

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

let masterImg = null;
const cache = new Map(); // accent -> data URL

async function loadMaster() {
  if (masterImg) return masterImg;
  const img = new Image();
  const loaded = new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
  img.src = MASTER_SRC;
  await loaded;
  masterImg = img;
  return img;
}

// Blend-preserving recolor: assumes the source is a flat MASTER_RGB
// background behind a white glyph, and remaps the background hue while
// keeping the white glyph (and its anti-aliased edges) intact.
async function recolor(newRgb) {
  const img = await loadMaster();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const id = ctx.getImageData(0, 0, c.width, c.height);
  const d = id.data;
  const [or, og, ob] = MASTER_RGB;
  const [nr, ng, nb] = newRgb;
  for (let i = 0; i < d.length; i += 4) {
    const tr = or < 255 ? (255 - d[i]) / (255 - or) : 0;
    const tg = og < 255 ? (255 - d[i + 1]) / (255 - og) : 0;
    const tb = ob < 255 ? (255 - d[i + 2]) / (255 - ob) : 0;
    const t = Math.max(0, Math.min(1, (tr + tg + tb) / 3));
    d[i] = Math.round(255 * (1 - t) + nr * t);
    d[i + 1] = Math.round(255 * (1 - t) + ng * t);
    d[i + 2] = Math.round(255 * (1 - t) + nb * t);
  }
  ctx.putImageData(id, 0, 0);
  return c.toDataURL('image/png');
}

function setLinkHref(rel, href) {
  let link = document.querySelector(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    document.head.appendChild(link);
  }
  link.href = href;
}

// Retint the favicon + apple-touch-icon to match `accent`. Safe to call on
// every theme resolve; cached per accent after the first canvas pass.
export async function applyAccentIcon(accent) {
  const hex = ACCENT_HEX[accent] || ACCENT_HEX.blue;
  if (!cache.has(accent)) {
    cache.set(accent, await recolor(hexToRgb(hex)));
  }
  const dataUrl = cache.get(accent);
  setLinkHref('icon', dataUrl);
  setLinkHref('apple-touch-icon', dataUrl);
}
