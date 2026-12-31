/* ==========================================================================
   CATLOFT · 绘制引擎
   一个纯函数场景模型：同一份 state 可以输出
   ① 可交互的 SMIL 预览 SVG；② 逐帧静态 SVG（用于 GIF）；③ 独立导出的 SMIL SVG。
   ========================================================================== */
'use strict';

/* ------------------------------- helpers -------------------------------- */

const NS = (value) => Math.round(value * 100) / 100;
const R = (x, y, w, h, fill, opacity = 1) =>
  `<rect x="${NS(x)}" y="${NS(y)}" width="${NS(w)}" height="${NS(h)}" fill="${fill}"${opacity < 1 ? ` opacity="${NS(opacity)}"` : ''}/>`;
const xmlEscape = (value) =>
  String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const frac = (value) => value - Math.floor(value);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** 0 → 1 → 0 的线性往返；t=0 时是最大值。 */
function swing(phase) {
  return 2 * Math.abs(frac(phase) * 2 - 1) - 1;
}

/** 关键帧线性插值，用于让静态帧和 SMIL 动画逐帧对齐。 */
function kf(phase, values, keyTimes = [0, 0.5, 1]) {
  const p = frac(phase);
  for (let i = 0; i < keyTimes.length - 1; i += 1) {
    if (p <= keyTimes[i + 1]) {
      const span = keyTimes[i + 1] - keyTimes[i] || 1;
      return values[i] + (values[i + 1] - values[i]) * ((p - keyTimes[i]) / span);
    }
  }
  return values[values.length - 1];
}

function animT(type, values, dur, offset = 0, keyTimes = null) {
  return `<animateTransform attributeName="transform" type="${type}" values="${values}" dur="${dur}s" begin="${(-offset * dur).toFixed(2)}s"${keyTimes ? ` keyTimes="${keyTimes}"` : ''} repeatCount="indefinite"/>`;
}

function animA(attr, values, dur, offset = 0, keyTimes = null) {
  return `<animate attributeName="${attr}" values="${values}" dur="${dur}s" begin="${(-offset * dur).toFixed(2)}s"${keyTimes ? ` keyTimes="${keyTimes}"` : ''} repeatCount="indefinite"/>`;
}

function twinkleAt(time, offset, lo, hi, period) {
  return kf(frac(time / period + offset), [lo, hi, lo], [0, 0.5, 1]);
}

/* ------------------------------- geometry ------------------------------- */

function windowGeom(shapeId) {
  const shape = byId(WINDOW_SHAPES, shapeId);
  const { w, h } = shape;
  const b = 12;
  const cx = w / 2;
  const r = w / 2;
  if (shapeId === 'round') {
    return { shape, kind: 'round', w, h, cx, cy: h / 2, r, inner: { cx, cy: h / 2, r: r - b }, b };
  }
  if (shapeId === 'arch') {
    const ri = r - b;
    return {
      shape, kind: 'arch', w, h, cx, r, b,
      inner: { x: b, y: 0, w: w - 2 * b, h: h - b, cx, r: ri },
      outerPath: `M${cx} 0A${r} ${r} 0 0 1 ${w} ${r}V${h}H0V${r}A${r} ${r} 0 0 1 ${cx} 0Z`,
      innerPath: `M${cx} ${b}A${ri} ${ri} 0 0 1 ${w - b} ${r}V${h - b}H${b}V${r}A${ri} ${ri} 0 0 1 ${cx} ${b}Z`,
    };
  }
  return { shape, kind: 'rect', w, h, cx, b, inner: { x: b, y: b, w: w - 2 * b, h: h - 2 * b, cx, cy: h / 2 } };
}

function innerShape(geom, fill, extra = '') {
  const i = geom.inner;
  if (geom.kind === 'round') return `<circle cx="${i.cx}" cy="${i.cy}" r="${i.r}" fill="${fill}"${extra}/>`;
  if (geom.kind === 'arch') return `<path d="${geom.innerPath}" fill="${fill}"${extra}/>`;
  return `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" fill="${fill}"${extra}/>`;
}

function outerShape(geom, fill, extra = '') {
  if (geom.kind === 'round') return `<circle cx="${geom.cx}" cy="${geom.cy}" r="${geom.r}" fill="${fill}"${extra}/>`;
  if (geom.kind === 'arch') return `<path d="${geom.outerPath}" fill="${fill}"${extra}/>`;
  return `<rect x="0" y="0" width="${geom.w}" height="${geom.h}" fill="${fill}"${extra}/>`;
}

function windowClipDef(geom, prefix) {
  const i = geom.inner;
  let shape;
  if (geom.kind === 'round') shape = `<circle cx="${i.cx}" cy="${i.cy}" r="${i.r}"/>`;
  else if (geom.kind === 'arch') shape = `<path d="${geom.innerPath}"/>`;
  else shape = `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}"/>`;
  return `<clipPath id="${prefix}-win-clip">${shape}</clipPath>`;
}

/* --------------------------- window & sky view -------------------------- */

function pixelDisc(cx, cy, radius, fill, opacity = 1, step = 4) {
  let out = '';
  const start = -Math.floor(radius / step) * step;
  for (let dy = start; dy < radius; dy += step) {
    const mid = dy + step / 2;
    const half = Math.sqrt(Math.max(0, radius * radius - mid * mid));
    const x0 = Math.floor((cx - half) / step) * step;
    const x1 = Math.ceil((cx + half) / step) * step;
    if (x1 > x0) out += R(x0, cy + dy, x1 - x0, step, fill, opacity);
  }
  return out;
}

function cloudBlocks(x, y, width, theme, heavy = false) {
  const h = Math.round(width * 0.3);
  const cloud = heavy ? theme.cloudShade : theme.cloud;
  const shade = heavy ? theme.sky[1] : theme.cloudShade;
  return [
    R(x + width * 0.14, y, width * 0.46, 6, cloud),
    R(x + width * 0.3, y - 6, width * 0.32, 6, cloud),
    R(x, y + 6, width, 8, cloud),
    R(x + width * 0.08, y + 14, width * 0.82, 5, shade),
    heavy ? R(x + width * 0.2, y + 4, width * 0.24, 4, theme.cloud) : '',
  ].join('');
}

/** Clouds drift a few pixels over the full 10-second loop, so even a napping-cat scene keeps a long arc. */
function driftingCloud(x, y, width, theme, heavy, time, mode, offset = 0, travel = 8) {
  const blocks = cloudBlocks(x, y, width, theme, heavy);
  if (mode === 'animated') {
    return `<g>${animT('translate', `0 0;${travel} 0;0 0`, 10, offset)}${blocks}</g>`;
  }
  const dx = kf(frac(time / 10 + offset), [0, travel, 0], [0, 0.5, 1]);
  return `<g transform="translate(${NS(dx)} 0)">${blocks}</g>`;
}

function hillMarkup(w, h, horizon, theme) {
  const far = [12, 16, 22, 18, 24, 28, 22, 18, 24, 30, 26, 20, 16, 22, 28, 24, 18, 14, 20, 26, 22, 16, 12, 16, 22, 28, 24, 18, 14, 12];
  const near = [10, 14, 18, 12, 16, 20, 14, 10, 14, 18, 12, 8, 12, 16, 20, 14, 10, 14, 18, 22, 16, 12, 10, 14, 18, 12, 10, 14];
  const s = [];
  for (let i = 0, x = 0; x < w; x += 12, i += 1) {
    const fh = far[i % far.length];
    s.push(R(x, horizon - fh, 12, fh + 12, theme.hills[0]));
  }
  s.push(R(0, horizon + 6, w, h - horizon, theme.hills[1]));
  for (let i = 0, x = 0; x < w; x += 12, i += 1) {
    const nh = near[(i + 3) % near.length];
    s.push(R(x, horizon + 8 - nh, 12, nh + 4, theme.hills[1]));
  }
  // Tiny tree silhouettes make the horizon read as a view, not a wall stripe.
  for (let i = 0; i < 5; i += 1) {
    const tx = (w * (0.1 + i * 0.19)) % w;
    const th = 10 + ((i * 7) % 9);
    s.push(R(tx, horizon - th, 4, th + 2, theme.silhouette));
    s.push(R(tx - 3, horizon - th + 5, 10, 4, theme.silhouette));
  }
  return s.join('');
}

function starMarkup(w, horizon, theme, time, opts) {
  const stars = [
    [0.12, 0.15, 3, 0.12, 2.5], [0.22, 0.3, 3, 0.57, 5], [0.33, 0.12, 2, 0.31, 2.5],
    [0.42, 0.24, 3, 0.78, 5], [0.55, 0.16, 2, 0.46, 2.5], [0.68, 0.1, 3, 0.08, 5],
    [0.84, 0.18, 3, 0.64, 2.5], [0.92, 0.34, 2, 0.26, 5], [0.76, 0.4, 2, 0.87, 2.5],
    [0.16, 0.48, 2, 0.39, 5],
  ];
  return stars.map(([fx, fy, size, offset, period]) => {
    const x = Math.round(w * fx);
    const y = Math.round(horizon * fy);
    if (opts.mode === 'animated') {
      return `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${theme.sun}" opacity="${twinkleAt(time, offset, 0.3, 1, period)}">${animA('opacity', '0.3;1;0.3', period, offset)}</rect>`;
    }
    return R(x, y, size, size, theme.sun, twinkleAt(time, offset, 0.3, 1, period));
  }).join('');
}

function skyMarkup(w, h, theme, time, opts) {
  const animated = opts.mode === 'animated';
  const horizon = Math.round(h * 0.68);
  const s = [];
  const bands = [0, 0.16, 0.33, 0.5, 0.66, 1];
  for (let i = 0; i < 5; i += 1) {
    const y0 = Math.round(horizon * bands[i]);
    const y1 = i === 4 ? horizon + 4 : Math.round(horizon * bands[i + 1]);
    s.push(R(0, y0, w, y1 - y0 + 1, theme.sky[i]));
  }

  if (theme.id === 'night') {
    s.push(starMarkup(w, horizon, theme, time, opts));
    const mx = Math.round(w * 0.72);
    const my = Math.round(h * 0.24);
    s.push(pixelDisc(mx, my, 25, theme.sunGlow, 0.12));
    s.push(pixelDisc(mx, my, 16, theme.sun));
    s.push(pixelDisc(mx + 6, my - 3, 14, theme.sky[1]));
    s.push(R(mx - 9, my - 3, 4, 4, theme.sky[2], 0.45));
    s.push(R(mx - 4, my + 5, 3, 3, theme.sky[2], 0.4));
    s.push(driftingCloud(Math.round(w * 0.08), Math.round(h * 0.34), Math.round(w * 0.34), theme, false, time, opts.mode, 0.12, 7));
  } else if (theme.id === 'rain') {
    s.push(driftingCloud(Math.round(w * 0.04), Math.round(h * 0.16), Math.round(w * 0.46), theme, true, time, opts.mode, 0.04, 6));
    s.push(driftingCloud(Math.round(w * 0.42), Math.round(h * 0.28), Math.round(w * 0.42), theme, true, time, opts.mode, 0.38, 6));
    s.push(driftingCloud(Math.round(w * 0.2), Math.round(h * 0.05), Math.round(w * 0.3), theme, true, time, opts.mode, 0.68, 6));
    s.push(R(0, horizon - 2, w, 12, theme.cloudShade, 0.22));
  } else if (theme.id === 'sunset') {
    s.push(pixelDisc(Math.round(w * 0.68), Math.round(h * 0.46), 44, theme.sunGlow, 0.24));
    s.push(pixelDisc(Math.round(w * 0.68), Math.round(h * 0.46), 29, theme.sun));
    s.push(driftingCloud(Math.round(w * 0.06), Math.round(h * 0.27), Math.round(w * 0.42), theme, false, time, opts.mode, 0.06, 8));
    s.push(driftingCloud(Math.round(w * 0.58), Math.round(h * 0.15), Math.round(w * 0.33), theme, false, time, opts.mode, 0.44, 8));
    s.push(R(Math.round(w * 0.52), Math.round(h * 0.43), Math.round(w * 0.3), 5, theme.cloud, 0.6));
  } else if (theme.id === 'dawn') {
    s.push(pixelDisc(Math.round(w * 0.68), Math.round(h * 0.49), 36, theme.sunGlow, 0.24));
    s.push(pixelDisc(Math.round(w * 0.68), Math.round(h * 0.49), 19, theme.sun));
    s.push(driftingCloud(Math.round(w * 0.06), Math.round(h * 0.22), Math.round(w * 0.38), theme, false, time, opts.mode, 0.2, 8));
    s.push(driftingCloud(Math.round(w * 0.6), Math.round(h * 0.32), Math.round(w * 0.32), theme, false, time, opts.mode, 0.58, 8));
    s.push(R(0, horizon - 11, w, 6, theme.sun, 0.32));
  } else {
    s.push(pixelDisc(Math.round(w * 0.73), Math.round(h * 0.24), 32, theme.sunGlow, 0.28));
    s.push(pixelDisc(Math.round(w * 0.73), Math.round(h * 0.24), 18, theme.sun));
    s.push(driftingCloud(Math.round(w * 0.08), Math.round(h * 0.27), Math.round(w * 0.37), theme, false, time, opts.mode, 0.1, 8));
    s.push(driftingCloud(Math.round(w * 0.55), Math.round(h * 0.1), Math.round(w * 0.31), theme, false, time, opts.mode, 0.42, 8));
  }

  // Distant birds in fair weather.
  if (!theme.rain && theme.id !== 'night') {
    const bx = Math.round(w * 0.26);
    const by = Math.round(h * 0.37);
    s.push(R(bx, by, 7, 2, theme.silhouette, 0.65), R(bx + 7, by - 3, 7, 2, theme.silhouette, 0.65));
    s.push(R(bx + 18, by + 8, 5, 2, theme.silhouette, 0.55), R(bx + 23, by + 6, 5, 2, theme.silhouette, 0.55));
  }

  s.push(hillMarkup(w, h, horizon, theme));

  if (theme.rain) {
    const drops = [];
    const count = Math.max(6, Math.round(w / 22));
    for (let i = 0; i < count; i += 1) {
      const x = (i * 31 + 9) % (w + 10) - 8;
      const yBase = ((i * 47 + 11) % (horizon + 50)) - 30;
      const offset = (i * 0.173) % 1;
      const threeRows = R(0, 0, 2, 5, theme.cloud, 0.55) + R(-3, 7, 2, 5, theme.cloud, 0.48) + R(-6, 14, 2, 5, theme.cloud, 0.4);
      if (animated) {
        drops.push(`<g transform="translate(${x} ${yBase})"><g>${animT('translate', '0 0;-12 70', 1, offset)}${threeRows}</g></g>`);
      } else {
        const p = frac(time + offset);
        drops.push(`<g transform="translate(${NS(x - 12 * p)} ${NS(yBase + 70 * p)})">${threeRows}</g>`);
      }
    }
    s.push(`<g>${drops.join('')}</g>`);
    s.push(R(0, h - 18, w, 18, theme.cloudShade, 0.32));
  }

  // A restrained glass reflection.
  s.push(`<path d="M${NS(w * 0.07)} ${NS(h * 0.02)}H${NS(w * 0.25)}L${NS(w * 0.09)} ${NS(h * 0.43)}H${NS(w * 0.03)}Z" fill="#FFFFFF" opacity=".07"/>`);
  s.push(`<path d="M${NS(w * 0.3)} ${NS(h * 0.02)}H${NS(w * 0.35)}L${NS(w * 0.19)} ${NS(h * 0.43)}H${NS(w * 0.15)}Z" fill="#FFFFFF" opacity=".04"/>`);
  return s.join('');
}

function curtainsMarkup(geom, theme) {
  const { w, h } = geom;
  const foldY = Math.round(h * 0.58);
  const s = [];
  s.push(R(-34, -14, 8, 12, theme.rod), R(w + 26, -14, 8, 12, theme.rod));
  s.push(R(-28, -11, w + 56, 4, theme.rod));
  s.push(R(-28, -7, w + 56, 2, '#000000', 0.2));
  // Left curtain
  s.push(R(-25, -6, 25, h - 4, theme.curtainDark));
  s.push(R(-20, -4, 7, h - 8, theme.curtain));
  s.push(R(-11, -4, 4, h - 10, theme.curtainLight, 0.62));
  s.push(R(-18, h - 15, 14, 5, theme.curtain), R(-9, h - 12, 8, 4, theme.curtainDark));
  s.push(R(-25, foldY, 25, 7, theme.curtainDark), R(-23, foldY + 1, 21, 2, theme.curtainLight, 0.55));
  // Right curtain
  s.push(R(w, -6, 25, h - 4, theme.curtainDark));
  s.push(R(w + 13, -4, 7, h - 8, theme.curtain));
  s.push(R(w + 7, -4, 4, h - 10, theme.curtainLight, 0.48));
  s.push(R(w + 4, h - 15, 14, 5, theme.curtain), R(w + 1, h - 12, 8, 4, theme.curtainDark));
  s.push(R(w, foldY, 25, 7, theme.curtainDark), R(w + 2, foldY + 1, 21, 2, theme.curtainLight, 0.45));
  s.push(R(-25, -6, 3, h - 4, '#000000', 0.16), R(w + 22, -6, 3, h - 4, '#000000', 0.14));
  return s.join('');
}

function mullionsMarkup(geom, frame) {
  const s = [];
  const i = geom.inner;
  const bar = (x, y, w, h) => {
    s.push(R(x, y, w, h, frame.base));
    s.push(R(x, y, w, 2, frame.light, 0.78));
    s.push(R(x, y, 2, h, frame.light, 0.42));
    s.push(R(x + w - 2, y + 2, 2, h - 2, frame.dark, 0.72));
  };
  if (geom.kind === 'rect') {
    const vertical = geom.shape.id === 'wide' ? [0.333, 0.667] : [0.5];
    for (const ratio of vertical) {
      const x = Math.round(i.x + i.w * ratio) - 3;
      bar(x, i.y, 6, i.h);
    }
    const horizontalRatio = geom.shape.id === 'wide' ? 0.62 : 0.5;
    const y = Math.round(i.y + i.h * horizontalRatio) - 3;
    bar(i.x, y, i.w, 6);
  } else if (geom.kind === 'round') {
    s.push(`<line x1="${i.cx}" y1="${i.cy - i.r + 2}" x2="${i.cx}" y2="${i.cy + i.r - 2}" stroke="${frame.base}" stroke-width="6"/>`);
    s.push(`<line x1="${i.cx - i.r + 2}" y1="${i.cy}" x2="${i.cx + i.r - 2}" y2="${i.cy}" stroke="${frame.base}" stroke-width="6"/>`);
    s.push(`<line x1="${i.cx - 1}" y1="${i.cy - i.r + 6}" x2="${i.cx - 1}" y2="${i.cy + i.r - 6}" stroke="${frame.light}" stroke-width="2" opacity=".65"/>`);
    s.push(`<line x1="${i.cx - i.r + 6}" y1="${i.cy - 1}" x2="${i.cx + i.r - 6}" y2="${i.cy - 1}" stroke="${frame.light}" stroke-width="2" opacity=".55"/>`);
    s.push(`<line x1="${i.cx + 2}" y1="${i.cy - i.r + 6}" x2="${i.cx + 2}" y2="${i.cy + i.r - 6}" stroke="${frame.dark}" stroke-width="2" opacity=".5"/>`);
  } else {
    const midY = Math.round(i.y + i.h * 0.62) - 3;
    bar(i.x, midY, i.w, 6);
    bar(Math.round(i.x + i.w / 2) - 3, i.y + i.r - 4, 6, i.h - i.r + 4);
  }
  return s.join('');
}

function windowGroupMarkup(state, opts) {
  const theme = byId(THEMES, state.theme);
  const geom = windowGeom(state.window.shape);
  const frame = byId(WINDOW_FRAMES, state.window.frame);
  const { w, h, b } = geom;
  const cx = opts.cx ?? WINDOW_SLOTS[state.window.slot] ?? WINDOW_SLOTS.center;
  const top = opts.top ?? geom.shape.top;
  const prefix = opts.prefix;
  const s = [];

  s.push(curtainsMarkup(geom, theme));
  s.push(outerShape(geom, frame.base));
  s.push(`<g clip-path="url(#${prefix}-win-clip)">${skyMarkup(w, h, theme, opts.time || 0, opts)}</g>`);
  s.push(innerShape(geom, 'none', ` stroke="${frame.dark}" stroke-width="3"`));

  // Beveled frame edges, built from blocks rather than gradients.
  if (geom.kind === 'rect') {
    s.push(R(2, 2, w - 4, 3, frame.light, 0.88), R(2, 2, 3, h - 4, frame.light, 0.62));
    s.push(R(w - 5, 4, 3, h - 6, frame.dark, 0.8), R(4, h - 5, w - 6, 3, frame.dark, 0.8));
  } else if (geom.kind === 'round') {
    const r = geom.r;
    s.push(R(geom.cx - r + 5, geom.cy - r * 0.58, 4, Math.round(r * 0.76), frame.light, 0.68));
    s.push(R(geom.cx - r * 0.58, geom.cy - r + 5, Math.round(r * 0.65), 4, frame.light, 0.72));
    s.push(R(geom.cx + r - 9, geom.cy - r * 0.4, 4, Math.round(r * 0.82), frame.dark, 0.7));
    s.push(R(geom.cx - r * 0.3, geom.cy + r - 9, Math.round(r * 0.85), 4, frame.dark, 0.7));
  } else {
    s.push(R(b + 2, b + 2, w - 2 * b - 4, 3, frame.light, 0.78));
    s.push(R(2, Math.round(w * 0.5), 3, h - Math.round(w * 0.5) - 2, frame.light, 0.6));
    s.push(R(w - 5, Math.round(w * 0.5), 3, h - Math.round(w * 0.5) - 2, frame.dark, 0.8));
    s.push(R(b + 2, h - 5, w - 2 * b - 4, 3, frame.dark, 0.8));
  }

  s.push(mullionsMarkup(geom, frame));

  // Sill and its little cast shadow.
  s.push(R(-12, h, w + 24, 6, frame.light), R(-12, h + 6, w + 24, 4, frame.base));
  s.push(R(-10, h + 10, w + 20, 4, theme.shadow, 0.16));
  s.push(R(-12, h, w + 24, 2, '#FFFFFF', 0.18));
  return `<g transform="translate(${NS(cx - w / 2)} ${top})">${s.join('')}</g>`;
}

function windowThumbSvg(shapeId, frameId, themeId, prefix) {
  const geom = windowGeom(shapeId);
  const { w, h } = geom;
  const state = { theme: themeId, window: { shape: shapeId, frame: frameId, slot: 'center' } };
  const markup = windowGroupMarkup(state, { mode: 'frame', time: 0, prefix, cx: 0, top: 0 });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${NS(-(w / 2) - 40)} -26 ${w + 80} ${h + 52}" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><defs>${windowClipDef(geom, prefix)}</defs>${markup}</svg>`;
}

/* ------------------------------- the room ------------------------------- */

function roomMarkup(theme) {
  const s = [];
  const W = WORLD.width;
  const H = WORLD.height;
  const wallBottom = 203;
  const wainscotY = 209;
  const wainscotBottom = 240;
  const floorY = WORLD.floorY;
  s.push(R(0, 0, W, H, theme.wall));
  // Block-printed wallpaper: wide stripes and small repeating diamonds.
  for (let x = 24; x < W; x += 64) {
    s.push(R(x, 0, 22, wallBottom, theme.wallAlt, 0.56));
    s.push(R(x, 0, 3, wallBottom, theme.wallLine, 0.3));
  }
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 19; col += 1) {
      const x = 44 + col * 64 + (row % 2 ? 20 : 0);
      const y = 26 + row * 42;
      if (x > W - 24) continue;
      s.push(R(x, y, 6, 6, theme.wallLine, 0.52));
      s.push(R(x - 4, y + 6, 14, 3, theme.wallLine, 0.28));
      s.push(R(x, y + 9, 6, 3, theme.wallAlt, 0.58));
    }
  }
  // Subtle wall shading in the top corners.
  s.push(R(0, 0, 32, wallBottom, theme.shadow, 0.07), R(W - 32, 0, 32, wallBottom, theme.shadow, 0.07));
  s.push(R(0, 0, W, 6, theme.shadow, 0.12));

  // Picture rail, wainscot, skirting.
  s.push(R(0, wallBottom, W, 4, theme.trim, 0.92));
  s.push(R(0, wallBottom + 4, W, 2, theme.shadow, 0.2));
  s.push(R(0, wainscotY, W, wainscotBottom - wainscotY, theme.wainscot));
  s.push(R(0, wainscotY, W, 3, theme.trim, 0.32));
  for (let x = 28; x < W; x += 118) {
    s.push(R(x, wainscotY + 7, 5, wainscotBottom - wainscotY - 12, theme.trim, 0.26));
    s.push(R(x + 8, wainscotY + 7, 2, wainscotBottom - wainscotY - 12, theme.shadow, 0.16));
  }
  s.push(R(0, wainscotBottom, W, 7, theme.baseboard));
  s.push(R(0, wainscotBottom, W, 2, theme.trim, 0.4));
  s.push(R(0, wainscotBottom + 7, W, 3, theme.shadow, 0.2));

  // Wooden floorboards: three narrow rows leave room in front for rugs and paws.
  s.push(R(0, floorY, W, H - floorY, theme.floor));
  s.push(R(0, floorY, W, 4, theme.floorLight, 0.48));
  for (let i = 0; i < 4; i += 1) {
    const y = 252 + i * 12;
    s.push(R(0, y, W, 12, i % 2 ? theme.floorAlt : '#FFFFFF', i % 2 ? 0.26 : 0.03));
    s.push(R(0, y, W, 1.5, theme.floorLine, 0.55));
    const shift = i % 2 ? 84 : 30;
    for (let x = shift; x < W; x += 148) {
      s.push(R(x, y + 1.5, 1.5, 10.5, theme.floorLine, 0.45));
      s.push(R(x + 8, y + 4, 50, 1.5, theme.floorLight, 0.3));
      s.push(R(x + 78, y + 8, 28, 1.5, theme.floorLight, 0.2));
    }
  }
  s.push(R(0, H - 3, W, 3, theme.shadow, 0.16));
  return s.join('');
}

function garlandMarkup(theme, time, mode) {
  const animated = mode === 'animated';
  const s = [];
  const W = WORLD.width;
  const startX = 22;
  const endX = W - 22;
  const span = endX - startX;
  const count = 19;
  s.push(`<path d="M${startX} 8 Q${W / 2} 26 ${endX} 8" fill="none" stroke="${theme.rod}" stroke-width="2"/>`);
  s.push(R(12, 4, 12, 8, theme.rod), R(W - 24, 4, 12, 8, theme.rod));
  for (let i = 0; i < count; i += 1) {
    const x = 46 + i * ((W - 92) / (count - 1));
    const t = (x - startX) / span;
    const y = 8 + 36 * t * (1 - t);
    const color = theme.bunting[i % theme.bunting.length];
    if (theme.night) {
      const period = i % 2 === 0 ? 5 : 2.5;
      const offset = frac(i * 0.173);
      const glowLo = 0.08;
      const glowHi = 0.24;
      const glowAt = twinkleAt(time, offset, glowLo, glowHi, period);
      const glowAnim = animated ? animA('opacity', `${glowLo};${glowHi};${glowLo}`, period, offset) : '';
      s.push(R(x - 1, y, 2, 6, theme.rod));
      s.push(`<g opacity="${NS(glowAt)}"><rect x="${NS(x - 11)}" y="${NS(y + 3)}" width="22" height="24" fill="${color}" opacity=".55"/>${glowAnim}</g>`);
      s.push(R(x - 5, y + 6, 10, 12, color), R(x - 4, y + 6, 8, 3, theme.sun, 0.78), R(x - 5, y + 17, 10, 3, theme.rod, 0.45));
      s.push(R(x - 2, y + 5, 4, 2, theme.rod));
    } else {
      s.push(R(x - 1, y, 2, 5, theme.rod));
      s.push(`<path d="M${NS(x - 8)} ${NS(y + 4)}H${NS(x + 8)}L${NS(x)} ${NS(y + 21)}Z" fill="${color}"/>`);
      s.push(R(x - 7, y + 4, 14, 3, '#FFFFFF', 0.22));
      s.push(R(x - 3, y + 10, 5, 7, '#000000', 0.12));
    }
  }
  // A cat-eared string-light motif at the centre of the wire.
  s.push(`<path d="M${W / 2 - 6} 18h6v-6h6v9h-6v6h-6z" fill="${theme.rod}" opacity=".75"/>`);
  return s.join('');
}

/* --------------------------------- rugs ---------------------------------- */

function drawRug(id, p) {
  const s = [];
  if (id === 'oval') {
    s.push(R(-130, 12, 260, 10, '#000000', 0.14));
    s.push(R(-96, -24, 192, 5, p.main), R(-118, -19, 236, 7, p.main));
    s.push(R(-134, -12, 268, 24, p.main), R(-118, 12, 236, 7, p.main), R(-96, 19, 192, 5, p.main));
    s.push(R(-104, -18, 208, 2.5, p.trim, 0.8), R(-126, -11, 252, 1.5, p.trim, 0.42));
    s.push(R(-126, 9.5, 252, 1.5, p.trim, 0.4), R(-104, 15.5, 208, 2.5, p.trim, 0.62));
    s.push(R(-130, -7, 260, 14, p.alt));
    for (const x of [-98, -66, -34, 0, 34, 66, 98]) {
      s.push(R(x - 5, -2, 10, 4, p.trim, 0.92), R(x - 2, -6, 4, 10, p.cream, 0.82));
    }
    for (let i = 0; i < 4; i += 1) {
      s.push(R(-149, -8 + i * 7, 12, 3, p.cream, 0.84), R(137, -8 + i * 7, 12, 3, p.cream, 0.84));
    }
    return s.join('');
  }
  if (id === 'runner') {
    s.push(R(-174, 10, 348, 8, '#000000', 0.12));
    s.push(R(-164, -14, 328, 5, p.main), R(-176, -9, 352, 18, p.main), R(-164, 9, 328, 5, p.main));
    s.push(R(-176, -9, 7, 18, p.trim, 0.86), R(169, -9, 7, 18, p.trim, 0.86));
    s.push(R(-166, -7, 332, 14, p.alt));
    s.push(R(-166, -6, 332, 1.5, p.trim, 0.55), R(-166, 4.5, 332, 1.5, p.cream, 0.35));
    for (let x = -148; x <= 122; x += 34) {
      s.push(R(x, -4, 22, 3, p.trim, 0.9), R(x + 8, 0, 22, 3, p.trim, 0.9), R(x + 16, 4, 14, 2, p.cream, 0.48));
    }
    for (let i = 0; i < 4; i += 1) {
      s.push(R(-191, -8 + i * 7, 15, 3, p.cream, 0.82), R(176, -8 + i * 7, 15, 3, p.cream, 0.82));
    }
    s.push(R(-160, -5, 3, 3, p.cream, 0.7), R(157, -5, 3, 3, p.cream, 0.7));
    return s.join('');
  }
  if (id === 'patchwork') {
    s.push(R(-158, -2, 316, 28, '#000000', 0.12), R(-164, 4, 328, 18, '#000000', 0.08));
    s.push(R(-148, -20, 296, 5, p.alt), R(-158, -15, 316, 30, p.alt), R(-148, 15, 296, 5, p.alt));
    const tiles = [p.main, p.alt, p.trim, p.cream, p.alt, p.main, p.cream, p.trim, p.main, p.alt];
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 10; col += 1) {
        const x = -150 + col * 30;
        const y = -15 + row * 15;
        const fill = tiles[(col + row * 3) % tiles.length];
        s.push(R(x, y, 30, 15, fill));
        s.push(R(x + 5, y + 4, 6, 6, fill === p.main || fill === p.alt ? p.trim : p.alt, 0.92));
        s.push(R(x + 5, y + 4, 6, 2, '#FFFFFF', 0.24));
        s.push(R(x, y, 30, 1, p.ink, 0.24));
      }
    }
    s.push(R(-150, -20, 300, 2.5, p.trim, 0.85), R(-150, 17.5, 300, 2.5, p.trim, 0.82));
    s.push(R(-158, -15, 2.5, 30, p.trim, 0.72), R(155.5, -15, 2.5, 30, p.trim, 0.72));
    for (let i = 0; i < 4; i += 1) {
      s.push(R(-175, -13 + i * 7, 15, 3, p.cream, 0.82), R(160, -13 + i * 7, 15, 3, p.cream, 0.82));
    }
    return s.join('');
  }
  if (id === 'starlight') {
    s.push(R(-158, 14, 316, 9, '#000000', 0.15));
    s.push(R(-144, -20, 288, 6, p.ink), R(-154, -14, 308, 28, p.ink), R(-144, 14, 288, 6, p.ink));
    s.push(R(-144, -20, 288, 2.5, p.trim, 0.9), R(-154, -14, 3, 28, p.trim, 0.72));
    s.push(R(151, -14, 3, 28, p.trim, 0.72), R(-144, 17.5, 288, 2.5, p.trim, 0.82));
    s.push(R(-150, -11, 300, 22, p.alt), R(-150, -10, 300, 1.5, p.ink, 0.32), R(-150, 9.5, 300, 1.5, p.ink, 0.25));
    s.push(pixelDisc(-112, -1, 12, p.trim), pixelDisc(-107, -4, 11, p.ink), R(-117, -7, 3, 3, p.cream, 0.8));
    for (const [x, y, size] of [[-58, -7, 5], [-24, 5, 4], [10, -9, 6], [44, 2, 4], [80, -7, 5], [110, 6, 4]]) {
      s.push(R(x - 1, y - size, 2, size * 2 + 2, p.cream, 0.9), R(x - size, y - 1, size * 2 + 2, 2, p.cream, 0.9));
    }
    s.push(R(126, -2, 7, 4, p.trim), R(128.5, -5, 2, 10, p.trim));
    for (let i = 0; i < 4; i += 1) {
      s.push(R(-169, -8 + i * 7, 12, 3, p.cream, 0.82), R(157, -8 + i * 7, 12, 3, p.cream, 0.82));
    }
    return s.join('');
  }
  // woven — the classic patterned rug
  s.push(R(-156, -2, 312, 30, '#000000', 0.12), R(-164, 4, 328, 20, '#000000', 0.08));
  s.push(R(-152, -16, 304, 7, p.main), R(-160, -9, 320, 26, p.main), R(-152, 17, 304, 7, p.main));
  s.push(R(-150, -16, 300, 2.5, p.trim, 0.85), R(-160, -9, 3, 26, p.trim, 0.75));
  s.push(R(157, -9, 3, 26, p.trim, 0.75), R(-150, 21.5, 300, 2.5, p.trim, 0.8));
  s.push(R(-153, -8, 306, 24, p.alt));
  s.push(R(-153, -5, 306, 1.5, p.trim, 0.46), R(-153, 14.5, 306, 1.5, p.trim, 0.34));
  for (const x of [-112, -56, 0, 56, 112]) {
    s.push(R(x - 7, -1, 14, 8, p.trim, 0.88), R(x - 3, -7, 6, 20, p.trim, 0.88));
    s.push(R(x - 2, -1, 4, 8, p.cream, 0.95));
    s.push(R(x - 13, -4, 4, 4, p.cream, 0.38), R(x + 9, 9, 4, 4, p.cream, 0.34));
  }
  for (let i = 0; i < 4; i += 1) {
    s.push(R(-176, -7 + i * 8, 15, 4, p.cream, 0.82), R(161, -7 + i * 8, 15, 4, p.cream, 0.82));
  }
  return s.join('');
}

/* ------------------------------ wall decor ------------------------------- */

// 20×20 dot-matrix glyphs for 猫 / 肥 / 家 / 润. Drawn as rects, so export never depends on a device font.
const CALLIGRAPHY_GLYPHS = [
  [
    '00000001000100010000', '00100001100100010000', '00010011000100010000', '00001110000100010010',
    '00001100111111111111', '00011100000100010000', '00010010000100010000', '00000010000100010000',
    '00000110000000000100', '00000110010001000110', '00001110010001000100', '00001010010001000100',
    '00010010011011111100', '00100010010001000100', '00000010010001000100', '00000010010001000100',
    '00000010010001000100', '00000110011111111100', '00011100010000000100', '00001100010000000000',
  ],
  [
    '00000000000000000000', '00011111001111111000', '00010001001001001100', '00010011001001001100',
    '00010001001001001100', '00011011001001001100', '00010011001001001100', '00010001001001001100',
    '00010011001111111100', '00010001001000001000', '00010011001000000000', '00011111001000000000',
    '00010001001000000000', '00110011001000000000', '00110011001000000000', '00110011001000000000',
    '00100001001000000100', '00100011001000000110', '01000110001111111110', '00000000000000000000',
  ],
  [
    '00000000110000000000', '00000000011000000000', '00010000001000000000', '00110111111111110110',
    '01100000000000000100', '01100000000001110000', '00000000110000000000', '00000001100000000000',
    '00000011010000110000', '00001100011001100000', '00010000111111000000', '00000001101101000000',
    '00000110001101100000', '00001100011100100000', '00010000110100110000', '00000011000110011000',
    '00000110000100001110', '00010000000100000000', '00000000111100000000', '00000000011000000000',
  ],
  [
    '00000000100000000000', '00010000010000000000', '00011000010011111110', '00001000000000000110',
    '00000001000000000110', '00000011000000010110', '01000011011111110110', '01100001000010000110',
    '00000001000010000110', '00000001000111110110', '00001001000111110110', '00011001000010000110',
    '00010001000010000110', '01110001000010000110', '00110001011111110110', '00110001000000000110',
    '00110001000000000110', '00110001000000000110', '00110001000000011100', '00000000000000001100',
  ],
];

function drawWallDecor(id, p, opts = {}) {
  const animated = opts.mode === 'animated';
  const time = opts.time || 0;
  const s = [];
  const ink = '#26303A';

  if (id === 'nightscape') {
    s.push(R(-38, -34, 88, 72, '#000000', 0.13));
    s.push(`<path d="M0 -46 L-22 -36 M0 -46 L22 -36" fill="none" stroke="${p.frameDark}" stroke-width="2"/>`);
    s.push(R(-2, -49, 4, 4, p.frameDark));
    s.push(R(-50, -36, 100, 70, p.frame), R(-50, -36, 100, 5, p.frameLight), R(43, -31, 7, 60, p.frameDark, 0.55), R(-50, 29, 100, 5, p.frameDark));
    s.push(R(-41, -28, 82, 56, p.paper), R(-35, -22, 70, 44, '#203A61'));
    s.push(R(-35, -22, 70, 10, '#1B3158'), R(-35, -12, 70, 10, '#315473'), R(-35, -2, 70, 8, '#486983'));
    s.push(pixelDisc(18, -7, 12, '#F4E8C3'), pixelDisc(22, -10, 10, '#1E385E'));
    for (const [x, y, size] of [[-28, -18, 2], [-18, -12, 2], [-8, -19, 2], [4, -14, 2], [-24, -5, 2], [8, -20, 2]]) s.push(R(x, y, size, size, '#EEDBA4', 0.9));
    s.push(R(-35, 7, 70, 4, '#13263F'), R(-35, 11, 70, 5, '#0F1E34'), R(-35, 16, 70, 6, '#0B182A'));
    for (const [x, h] of [[-27, 13], [-20, 9], [-2, 14], [7, 9], [23, 12]]) {
      s.push(R(x, 17 - h, 4, h + 3, '#0A1626'), R(x - 3, 18 - h, 10, 4, '#0A1626'), R(x - 1, 21 - h, 6, 4, '#0A1626'));
    }
    s.push(R(-34, -21, 3, 38, '#FFFFFF', 0.07));
    return s.join('');
  }

  if (id === 'calligraphy') {
    s.push(R(-106, -28, 214, 68, '#000000', 0.12));
    s.push(`<path d="M-28 -36 L0 -50 L28 -36" fill="none" stroke="${p.frameDark}" stroke-width="2"/>`);
    s.push(R(-2, -53, 4, 4, p.frameDark));
    s.push(R(-106, -35, 212, 8, p.frame), R(-106, -35, 212, 2, p.frameLight), R(-106, -29, 212, 2, p.frameDark, 0.65));
    s.push(R(-106, 27, 212, 8, p.frame), R(-106, 29, 212, 2, p.frameLight, 0.55), R(-106, 33, 212, 2, p.frameDark, 0.7));
    s.push(R(-117, -38, 11, 12, p.frameLight), R(106, -38, 11, 12, p.frameLight), R(-117, 27, 11, 12, p.frameLight), R(106, 27, 11, 12, p.frameLight));
    s.push(R(-117, -38, 11, 3, '#FFFFFF', 0.22), R(106, -38, 11, 3, '#FFFFFF', 0.22));
    s.push(R(-104, -27, 208, 54, p.paper), R(-104, -27, 208, 2, p.accent, 0.7), R(-104, 23, 208, 2, p.accent, 0.55));
    s.push(R(-104, -25, 3, 50, p.frameDark, 0.16), R(101, -25, 3, 50, p.frameDark, 0.18));
    CALLIGRAPHY_GLYPHS.forEach((grid, index) => {
      const gx = -92 + index * 48;
      const gy = -20;
      grid.forEach((row, ry) => {
        for (let rx = 0; rx < row.length; rx += 1) {
          if (row[rx] === '1') s.push(R(gx + rx * 2, gy + ry * 2, 2, 2, ink));
        }
      });
    });
    // Small red seal at the right edge of the scroll.
    s.push(R(95, 9, 8, 14, '#B94D3B'), R(97, 12, 4, 2, p.paper, 0.72), R(97, 17, 4, 2, p.paper, 0.72), R(99, 8, 1, 15, '#B94D3B'));
    return s.join('');
  }

  if (id === 'wallclock') {
    const clock = opts.clock || '10:10';
    const [hh, mm] = clock.split(':').map(Number);
    const hour = ((Number.isFinite(hh) ? hh : 10) % 12 + (Number.isFinite(mm) ? mm : 0) / 60) * 30 - 90;
    const minute = (Number.isFinite(mm) ? mm : 0) * 6 - 90;
    const cx = 0;
    const cy = -8;
    s.push(R(-10, -46, 20, 6, p.frameDark), R(-2, -50, 4, 5, p.frameDark), R(-2, -50, 4, 2, p.frameLight, 0.6));
    s.push(pixelDisc(cx, cy, 34, p.frameDark), pixelDisc(cx, cy, 31, p.frame), pixelDisc(cx, cy, 27, p.paper));
    s.push(R(-22, -31, 4, 8, p.frameLight, 0.55), R(-29, -22, 7, 4, p.frameLight, 0.45));
    s.push(pixelDisc(cx, cy, 25, p.paper));
    for (const [x, y, w, h] of [[-2, -29, 4, 4], [17, -10, 4, 4], [-2, 9, 4, 4], [-21, -10, 4, 4], [11, -23, 3, 3], [11, 1, 3, 3], [-14, -23, 3, 3], [-14, 1, 3, 3]]) s.push(R(x, y, w, h, p.frameDark, 0.9));
    const hand = (angle, length, width, opacity = 1) => {
      const rad = (angle * Math.PI) / 180;
      const x2 = cx + Math.cos(rad) * length;
      const y2 = cy + Math.sin(rad) * length;
      return `<line x1="${cx}" y1="${cy}" x2="${NS(x2)}" y2="${NS(y2)}" stroke="${ink}" stroke-width="${width}" stroke-linecap="square" opacity="${opacity}"/>`;
    };
    s.push(hand(hour, 12, 3.2), hand(minute, 18, 2.2));
    s.push(R(cx - 3, cy - 3, 6, 6, p.accent));
    const pendulum = [R(-1, 22, 2, 24, p.frameDark), R(-8, 44, 16, 16, p.frame), R(-6, 46, 12, 12, p.accent), R(-4, 48, 4, 4, p.thread, 0.6)];
    s.push(animated
      ? `<g>${animT('rotate', '-6 0 24;6 0 24;-6 0 24', 2.5)}${pendulum.join('')}</g>`
      : `<g transform="rotate(${NS(-6 * swing(time / 2.5))} 0 24)">${pendulum.join('')}</g>`);
    return s.join('');
  }

  if (id === 'shelf') {
    s.push(R(-50, 22, 102, 7, '#000000', 0.16));
    s.push(R(-45, 24, 5, 19, p.frameDark), R(40, 24, 5, 19, p.frameDark));
    s.push(R(-45, 24, 2, 16, p.frameLight, 0.55), R(40, 24, 2, 16, p.frameLight, 0.45));
    s.push(R(-46, 0, 7, 17, p.accent), R(-45, 2, 5, 2, '#FFFFFF', 0.28), R(-38, 3, 6, 14, p.thread), R(-31, 0, 7, 17, p.frameDark));
    s.push(R(-14, 4, 6, 13, p.thread), R(-15, 3, 8, 3, p.frameLight), R(-12, 1, 2, 3, '#F1C15C'));
    s.push(R(-2, 6, 16, 11, p.accent), R(-3, 5, 18, 4, p.accent), R(2, -1, 10, 6, '#4F7F5E'), R(8, -5, 5, 7, '#6C9A73'), R(-6, 0, 9, 5, '#6C9A73'));
    s.push(R(15, 8, 3, 19, '#4F7F5E'), R(18, 20, 3, 15, '#6C9A73'), R(14, 14, 8, 4, '#6C9A73'), R(18, 25, 8, 4, '#4F7F5E'));
    s.push(R(29, -6, 18, 23, p.frame), R(32, -3, 12, 17, p.paper), R(35, 0, 6, 8, p.accent));
    s.push(R(-54, 16, 108, 8, p.frame), R(-54, 16, 108, 3, p.frameLight), R(-54, 22, 108, 4, p.frameDark), R(-52, 18, 104, 1, '#FFFFFF', 0.18));
    return s.join('');
  }

  if (id === 'tapestry') {
    s.push(`<path d="M0 -68 L-28 -58 M0 -68 L28 -58" fill="none" stroke="${p.frameDark}" stroke-width="2"/>`);
    s.push(R(-2, -72, 4, 4, p.frameDark));
    s.push(R(-38, -62, 76, 7, p.frame), R(-38, -62, 76, 2, p.frameLight), R(-46, -64, 9, 11, p.frameLight), R(37, -64, 9, 11, p.frameLight));
    s.push(R(-44, -62, 9, 3, '#FFFFFF', 0.22), R(37, -62, 9, 3, '#FFFFFF', 0.22));
    s.push(R(-32, -52, 4, 78, p.thread, 0.85), R(28, -52, 4, 78, p.thread, 0.85));
    s.push(R(-28, -54, 56, 78, p.paper));
    s.push(R(-28, -54, 56, 7, p.accent), R(-28, -47, 56, 2, p.frameDark, 0.35));
    s.push(R(-28, -38, 56, 4, p.thread), R(-28, -16, 56, 4, p.thread), R(-28, 6, 56, 4, p.thread), R(-28, 17, 56, 7, p.accent));
    s.push(R(-4, -37, 8, 24, p.frame), R(-12, -30, 24, 11, p.frame), R(-2, -28, 4, 4, p.paper, 0.85));
    s.push(R(-3, -12, 6, 17, p.frameDark, 0.55), R(-8, -8, 16, 8, p.frameDark, 0.55), R(-2, -6, 4, 4, p.thread, 0.8));
    s.push(R(-3, 8, 6, 10, p.frame), R(-8, 11, 16, 6, p.frame), R(-2, 12, 4, 4, p.paper, 0.8));
    for (let x = -28; x < 28; x += 8) {
      s.push(R(x, 24, 4, 20, p.thread), R(x + 4, 24, 4, 15, p.accent, 0.86));
    }
    s.push(R(-30, -54, 2, 78, p.frameDark, 0.12), R(26, -54, 2, 78, p.frameDark, 0.16));
    return s.join('');
  }

  // portrait — the currently selected cat in a little gallery frame
  s.push(R(-38, -34, 84, 74, '#000000', 0.15));
  s.push(`<path d="M0 -46 L-22 -38 M0 -46 L22 -38" fill="none" stroke="${p.frameDark}" stroke-width="2"/>`);
  s.push(R(-2, -50, 4, 5, p.frameDark));
  s.push(R(-42, -38, 84, 74, p.frame), R(-42, -38, 84, 5, p.frameLight), R(35, -33, 7, 64, p.frameDark, 0.55), R(-42, 31, 84, 5, p.frameDark));
  s.push(R(-33, -29, 66, 56, p.paper), R(-33, -29, 66, 2, p.frameDark, 0.28), R(-33, 25, 66, 2, p.frameDark, 0.22));
  s.push(R(-28, -24, 56, 46, '#203C49'), R(-28, -24, 56, 7, '#315762'));
  s.push(R(-22, -19, 2, 2, '#EEDCA4', 0.85), R(20, -18, 2, 2, '#EEDCA4', 0.72), R(22, 12, 2, 2, '#EEDCA4', 0.75), R(-21, 10, 2, 2, '#EEDCA4', 0.65));
  s.push(pixelDisc(17, -8, 10, '#D8CCAA', 0.32));
  s.push(catHeadParts(byId(COATS, opts.coat || 'orange'), 0, 2, 0.75));
  s.push(R(-26, -22, 3, 40, '#FFFFFF', 0.1));
  return s.join('');
}

/* ------------------------------ furniture ------------------------------- */

function drawSofa(p) {
  const s = [];
  s.push(R(-114, 0, 228, 8, '#000000', 0.16));
  s.push(R(-102, -12, 12, 14, p.ink), R(90, -12, 12, 14, p.ink));
  s.push(R(-110, -94, 220, 52, p.main));
  s.push(R(-106, -94, 212, 8, p.light));
  s.push(R(-118, -102, 236, 10, p.light), R(-122, -92, 10, 24, p.main), R(112, -92, 10, 24, p.main));
  s.push(R(-56, -86, 4, 32, p.dark, 0.48), R(-2, -86, 4, 32, p.dark, 0.48), R(52, -86, 4, 32, p.dark, 0.48));
  s.push(R(-110, -46, 220, 8, p.dark));
  s.push(R(-104, -44, 208, 10, p.light));
  s.push(R(-92, -48, 88, 18, p.light), R(4, -48, 88, 18, p.light));
  s.push(R(-90, -34, 84, 8, p.main), R(6, -34, 84, 8, p.main), R(-6, -48, 6, 20, p.dark));
  s.push(R(-112, -24, 224, 22, p.dark), R(-112, -6, 224, 8, p.ink));
  s.push(R(-124, -80, 28, 64, p.main), R(-124, -80, 28, 10, p.light), R(-120, -68, 8, 46, p.dark, 0.55), R(-124, -22, 28, 8, p.dark));
  s.push(R(96, -80, 28, 64, p.main), R(96, -80, 28, 10, p.light), R(116, -68, 5, 46, p.dark, 0.4), R(96, -22, 28, 8, p.dark));
  // Two cushions and a folded throw.
  s.push(R(-56, -76, 32, 28, p.accent), R(-52, -72, 24, 4, '#FFF6E4', 0.48), R(-50, -64, 4, 10, p.ink, 0.22));
  s.push(R(46, -72, 28, 24, '#F3E7D3'), R(50, -68, 20, 4, p.accent), R(50, -58, 20, 3, p.accent, 0.65));
  s.push(R(-88, -52, 36, 10, p.accent), R(-88, -42, 36, 16, p.accent), R(-84, -36, 28, 3, '#FFF6E4', 0.36), R(-72, -42, 4, 16, p.ink, 0.2));
  return s.join('');
}

function drawBookshelf(p) {
  const s = [];
  const bookColors = ['#D7B57A', '#6F8F84', '#C76A4D', '#E8DDC6', '#8B789E', '#E2B561', '#F2E5D0', '#57747D'];
  s.push(R(-84, 0, 168, 8, '#000000', 0.16));
  s.push(R(-82, -170, 164, 170, p.main));
  s.push(R(-88, -176, 176, 10, p.light), R(-82, -166, 164, 6, p.dark));
  s.push(R(-72, -154, 144, 150, p.dark));
  s.push(R(-76, -114, 152, 7, p.main), R(-76, -61, 152, 7, p.main), R(-76, -8, 152, 7, p.main));
  s.push(R(-76, -114, 152, 2, p.light, 0.8), R(-76, -61, 152, 2, p.light, 0.8), R(-76, -8, 152, 2, p.light, 0.8));
  // Top shelf: a row of well-loved books.
  const topBooks = [8, 10, 8, 12, 9, 8, 11, 8, 9, 12, 9, 8, 11];
  let bx = -66;
  topBooks.forEach((bw, i) => {
    const bh = 24 + ((i * 7) % 9);
    const col = bookColors[i % bookColors.length];
    s.push(R(bx, -119 - bh, bw, bh, col));
    s.push(R(bx + 1, -114 - bh + 4, bw - 2, 2, '#FFFFFF', 0.24));
    s.push(R(bx + 2, -100, bw - 4, 5, '#000000', 0.13));
    bx += bw + 1;
  });
  s.push(R(-62, -136, 9, 22, bookColors[2]), R(-52, -131, 8, 17, bookColors[4]), R(-42, -139, 9, 25, bookColors[0]));
  // Middle shelf: stacked books, a little ceramic and a trailing plant.
  s.push(R(-66, -79, 46, 8, bookColors[5]), R(-62, -87, 40, 8, bookColors[3]), R(-58, -95, 32, 8, bookColors[2]));
  s.push(R(-8, -82, 32, 21, '#EDE1CE'), R(-4, -79, 24, 15, p.accent, 0.78), R(-4, -65, 24, 4, p.ink, 0.35));
  s.push(R(36, -73, 26, 12, '#E7D9C3'), R(40, -83, 18, 10, '#E7D9C3'), R(46, -94, 3, 12, '#547C5B'), R(36, -92, 12, 4, '#6E9774'), R(48, -98, 12, 4, '#547C5B'), R(49, -88, 10, 4, '#6E9774'));
  // Bottom shelf: woven baskets and a record crate.
  s.push(R(-66, -52, 44, 36, p.accent), R(-62, -48, 36, 5, p.ink, 0.24), R(-62, -35, 36, 3, p.ink, 0.16), R(-62, -22, 36, 3, p.ink, 0.16));
  s.push(R(-16, -52, 44, 36, p.light), R(-12, -48, 36, 5, p.dark, 0.3), R(-12, -30, 36, 3, p.dark, 0.2));
  for (let i = 0; i < 4; i += 1) {
    s.push(R(36 + i * 7, -50 - (i % 2) * 6, 6, 34 + (i % 2) * 6, bookColors[(i + 2) % bookColors.length]));
  }
  s.push(R(34, -40, 34, 24, p.main, 0.9), R(34, -40, 34, 3, p.light, 0.7), R(44, -34, 14, 4, p.ink, 0.3));
  // Side stiles.
  s.push(R(-84, -170, 8, 170, p.main), R(-82, -160, 3, 152, p.light, 0.4), R(76, -160, 3, 152, p.dark, 0.52));
  return s.join('');
}

function drawCabinet(p) {
  const s = [];
  const sleeveColors = ['#D7B57A', '#6F8F84', '#C76A4D', '#8B789E'];
  s.push(R(-86, 0, 172, 8, '#000000', 0.16));
  s.push(R(-82, -12, 10, 14, p.ink), R(72, -12, 10, 14, p.ink));
  s.push(R(-92, -86, 184, 76, p.main));
  s.push(R(-100, -94, 200, 9, p.light), R(-100, -85, 200, 4, p.dark));
  // Two doors with inset panels, pulls and soft shadows.
  s.push(R(-84, -76, 76, 56, p.dark), R(-4, -76, 76, 56, p.dark));
  s.push(R(-78, -70, 64, 44, p.main, 0.72), R(2, -70, 64, 44, p.main, 0.72));
  s.push(R(-78, -70, 64, 3, p.light, 0.35), R(2, -70, 64, 3, p.light, 0.35));
  s.push(R(-14, -58, 5, 14, p.accent), R(-14, -45, 5, 3, p.ink, 0.25), R(9, -58, 5, 14, p.accent), R(9, -45, 5, 3, p.ink, 0.25));
  // A record player on top.
  s.push(R(-76, -116, 86, 22, p.ink), R(-74, -116, 82, 4, p.light, 0.26), R(-70, -96, 74, 4, p.ink));
  s.push(pixelDisc(-46, -105, 15, '#161E27', 1, 3));
  s.push(pixelDisc(-46, -105, 9, '#33404C', 1, 3));
  s.push(pixelDisc(-46, -105, 3, p.accent, 1, 2));
  s.push(R(8, -113, 3, 20, '#E6D8BE'), R(4, -111, 10, 4, p.accent), R(5, -113, 4, 4, '#E6D8BE'));
  s.push(R(4, -100, 7, 7, p.light));
  // Speaker.
  s.push(R(24, -113, 32, 23, p.ink), R(28, -109, 24, 4, p.dark));
  s.push(R(30, -101, 20, 10, '#42505D'), R(34, -100, 12, 3, p.light, 0.25), R(38, -94, 4, 2, '#161E27'));
  // A leaning stack of records and a tiny plant on the right.
  s.push(R(64, -126, 26, 10, sleeveColors[2]), R(68, -132, 22, 6, sleeveColors[0]), R(64, -116, 26, 26, p.light, 0.92));
  s.push(pixelDisc(82, -103, 7, p.ink, 0.82, 2), pixelDisc(82, -103, 2, p.accent, 1, 2));
  // Cabinet plinth.
  s.push(R(-94, -8, 188, 8, p.ink));
  return s.join('');
}

function drawArmchair(p) {
  const s = [];
  s.push(R(-72, 0, 144, 8, '#000000', 0.16));
  s.push(R(-64, -15, 10, 17, p.ink), R(54, -15, 10, 17, p.ink));
  s.push(R(-62, -128, 124, 80, p.main), R(-58, -128, 116, 10, p.light));
  s.push(R(-50, -111, 100, 44, p.light, 0.22));
  s.push(R(-18, -110, 3, 42, p.dark, 0.35), R(15, -110, 3, 42, p.dark, 0.35));
  s.push(R(-80, -92, 26, 70, p.main), R(-80, -92, 26, 10, p.light), R(-80, -22, 26, 8, p.dark), R(-76, -76, 5, 48, p.dark, 0.36));
  s.push(R(54, -92, 26, 70, p.main), R(54, -92, 26, 10, p.light), R(54, -22, 26, 8, p.dark), R(71, -76, 5, 48, p.dark, 0.3));
  s.push(R(-60, -56, 120, 28, p.light), R(-60, -40, 120, 12, p.main), R(-60, -28, 120, 8, p.dark));
  s.push(R(-72, -20, 144, 12, p.dark), R(-72, -8, 144, 4, p.ink));
  s.push(R(22, -82, 28, 24, p.accent), R(26, -78, 20, 4, '#FFF5E6', 0.42), R(30, -70, 4, 8, p.ink, 0.2));
  s.push(R(-74, -98, 18, 62, p.accent), R(-74, -88, 18, 4, '#FFF5E6', 0.34), R(-74, -70, 18, 4, p.ink, 0.2));
  return s.join('');
}

function drawCattree(p) {
  const rope = '#CDB58A';
  const ropeShade = '#A98F65';
  const post = (x, top, width, bottom = -14) => {
    let out = R(x, top, width, bottom - top, rope) + R(x + width - 3, top + 2, 3, bottom - top - 2, ropeShade, 0.75);
    for (let y = top + 5; y < bottom - 2; y += 9) out += R(x, y, width, 2, ropeShade, 0.55);
    return out;
  };
  const s = [];
  s.push(R(-72, 0, 154, 10, '#000000', 0.16));
  s.push(R(-70, -10, 140, 10, p.main), R(-70, -14, 140, 5, p.light), R(-62, -4, 18, 4, p.dark));
  s.push(post(-52, -104, 12));
  s.push(post(-8, -58, 12, -14));
  s.push(post(26, -168, 14));
  // Lower platform and cubby.
  s.push(R(-66, -106, 66, 8, p.main), R(-62, -110, 58, 4, p.light));
  s.push(R(-62, -150, 50, 40, p.main), R(-68, -154, 62, 8, p.light), R(-58, -150, 4, 38, p.light, 0.28));
  s.push(R(-48, -132, 22, 24, p.ink), R(-46, -130, 18, 3, p.dark), R(-46, -108, 18, 3, p.dark));
  // Middle platform and dangling toy.
  s.push(R(-4, -120, 72, 8, p.main), R(0, -124, 64, 5, p.light));
  s.push(R(64, -116, 2, 22, p.dark), R(57, -96, 16, 16, p.accent), R(61, -92, 4, 4, '#FFF6E8', 0.5), R(62, -87, 6, 3, p.ink, 0.25));
  // Top perch and cushion.
  s.push(R(2, -170, 72, 8, p.main), R(8, -175, 62, 5, p.light));
  s.push(R(16, -184, 44, 9, p.accent), R(20, -184, 34, 3, '#FFF6E8', 0.34), R(42, -184, 4, 9, p.ink, 0.16));
  // A little cat-face plaque on the tallest post.
  s.push(R(29, -150, 8, 8, p.light), R(27, -146, 3, 3, p.light), R(36, -146, 3, 3, p.light), R(31, -144, 1.5, 1.5, p.ink), R(34, -144, 1.5, 1.5, p.ink));
  return s.join('');
}

function drawFurniture(id, palette) {
  switch (id) {
    case 'bookshelf': return drawBookshelf(palette);
    case 'cabinet': return drawCabinet(palette);
    case 'armchair': return drawArmchair(palette);
    case 'cattree': return drawCattree(palette);
    default: return drawSofa(palette);
  }
}

/* --------------------------------- plants -------------------------------- */

const LEAF = '#5B8B69';
const LEAF_LIGHT = '#82AC80';
const LEAF_DARK = '#3D6750';
const LEAF_DEEP = '#325844';

function potMarkup(p) {
  const s = [];
  s.push(R(-18, 0, 36, 5, '#000000', 0.17));
  s.push(R(-23, -42, 46, 10, p.potLight), R(-23, -33, 46, 4, p.potDark));
  s.push(`<path d="M-21 -34H21L17 0H-17Z" fill="${p.pot}"/>`);
  s.push(R(11, -30, 6, 28, p.potDark, 0.62), R(-14, -29, 5, 22, p.potLight, 0.6));
  s.push(R(-20, -42, 40, 3, '#FFF7EA', 0.24));
  s.push(R(-10, -30, 20, 3, p.potDark, 0.38));
  return s.join('');
}

function leafMarkup(cx, cy, w, h, rotation, fill = LEAF, light = LEAF_LIGHT, dark = LEAF_DARK, split = false) {
  const x = cx - w / 2;
  const y = cy - h / 2;
  const s = [];
  s.push(R(x + 4, y, w - 8, h, fill), R(x, y + 4, w, h - 8, fill));
  s.push(R(x + 6, y + 4, w * 0.38, 4, light, 0.76));
  s.push(R(x + w * 0.56, y + h - 8, w * 0.3, 4, dark, 0.42));
  s.push(R(cx - 1.5, y + 2, 3, h - 4, light, 0.54), R(cx - w * 0.24, cy - 1, w * 0.42, 2, dark, 0.32));
  if (split) {
    s.push(R(x - 1, cy - 9, 9, 4, dark, 0.72), R(x + w - 8, cy + 4, 9, 4, dark, 0.72));
    s.push(R(x + 1, cy + 8, 6, 3, dark, 0.55), R(x + w - 7, cy - 12, 6, 3, dark, 0.55));
  }
  return `<g transform="rotate(${rotation} ${NS(cx)} ${NS(cy)})">${s.join('')}</g>`;
}

function drawMonstera(p) {
  const s = [];
  s.push(potMarkup(p));
  s.push(`<path d="M0 -36V-74M0 -56L-30 -84M0 -60L28 -88M0 -48L-14 -64" fill="none" stroke="${LEAF_DEEP}" stroke-width="4"/>`);
  s.push(leafMarkup(-39, -98, 46, 40, -33), leafMarkup(39, -100, 46, 40, 32));
  s.push(leafMarkup(-20, -70, 38, 32, -48, LEAF_DEEP, LEAF, LEAF_DEEP, true), leafMarkup(23, -68, 36, 30, 46));
  s.push(leafMarkup(0, -123, 58, 50, -5, LEAF, LEAF_LIGHT, LEAF_DARK, true));
  s.push(R(-3, -110, 6, 26, LEAF_DEEP, 0.45));
  return s.join('');
}

function drawCactus(p) {
  const s = [];
  s.push(potMarkup(p));
  s.push(R(-34, -88, 22, 10, LEAF), R(-34, -100, 10, 24, LEAF), R(-31, -96, 3, 16, LEAF_LIGHT, 0.55), R(-34, -80, 16, 3, LEAF_DARK, 0.5));
  s.push(R(12, -75, 24, 10, LEAF), R(26, -91, 10, 27, LEAF), R(29, -87, 3, 18, LEAF_LIGHT, 0.45), R(16, -67, 16, 3, LEAF_DARK, 0.5));
  s.push(R(-15, -112, 30, 78, LEAF), R(-11, -122, 22, 11, LEAF));
  s.push(R(-11, -110, 6, 65, LEAF_LIGHT, 0.56), R(8, -106, 6, 62, LEAF_DARK, 0.45), R(-3, -117, 4, 70, LEAF_LIGHT, 0.22));
  for (let i = 0; i < 6; i += 1) {
    const y = -104 + i * 11;
    s.push(R(-19, y, 4, 2, '#F3E7C2', 0.8), R(15, y + 4, 4, 2, '#F3E7C2', 0.72));
  }
  s.push(R(-20, -103, 4, 2, '#F3E7C2', 0.7), R(-20, -81, 4, 2, '#F3E7C2', 0.7), R(39, -89, 4, 2, '#F3E7C2', 0.7), R(39, -71, 4, 2, '#F3E7C2', 0.7));
  s.push(R(-7, -132, 14, 9, '#F0AD9A'), R(-3, -139, 6, 7, '#F4C35F'), R(-10, -131, 20, 3, '#F8D6C6', 0.7), R(2, -133, 3, 3, '#E68B78'));
  return s.join('');
}

function drawFiddle(p) {
  const s = [];
  s.push(potMarkup(p));
  s.push(R(-3, -132, 6, 96, '#7D6244'), R(-3, -128, 2, 86, '#AD8E63', 0.55));
  s.push(leafMarkup(-25, -68, 42, 27, -28, LEAF_DARK, LEAF, LEAF_DEEP));
  s.push(leafMarkup(24, -83, 42, 27, 24, LEAF, LEAF_LIGHT, LEAF_DARK));
  s.push(leafMarkup(-27, -98, 44, 29, -20, LEAF, LEAF_LIGHT, LEAF_DARK));
  s.push(leafMarkup(25, -111, 42, 28, 21, LEAF_DARK, LEAF, LEAF_DEEP));
  s.push(leafMarkup(-2, -140, 41, 35, -2, LEAF, LEAF_LIGHT, LEAF_DARK));
  s.push(leafMarkup(0, -118, 24, 18, 8, LEAF_LIGHT, '#A6C496', LEAF_DARK));
  s.push(R(-4, -72, 3, 28, LEAF_DEEP, 0.5), R(2, -88, 3, 22, LEAF_DEEP, 0.45));
  return s.join('');
}

function drawSnake(p) {
  const s = [];
  s.push(potMarkup(p));
  const blade = (x, top, width, tilt, fill, light, stripe) => {
    const hw = width / 2;
    const tip = x + tilt;
    let out = `<path d="M${NS(x - hw)} -42L${NS(x - hw + tilt * 0.7)} ${NS(top + 14)}L${NS(tip)} ${NS(top)}L${NS(x + hw + tilt * 0.7)} ${NS(top + 16)}L${NS(x + hw)} -42Z" fill="${fill}"/>`;
    out += `<path d="M${NS(x - hw + 3)} -42L${NS(tip - 2)} ${NS(top + 8)}L${NS(tip + 2)} ${NS(top + 9)}L${NS(x + 1)} -42Z" fill="${light}" opacity=".38"/>`;
    for (let y = top + 24; y < -48; y += 18) {
      out += `<path d="M${NS(x - hw + 2 + (y - top) * 0.13)} ${NS(y)}H${NS(x + hw - 2 - (y - top) * 0.1)}L${NS(x + hw - 5 - (y - top) * 0.1)} ${NS(y + 4)}H${NS(x - hw + 5 + (y - top) * 0.13)}Z" fill="${stripe}" opacity=".58"/>`;
    }
    return out;
  };
  s.push(blade(-25, -94, 19, -8, LEAF_DARK, LEAF, LEAF_LIGHT));
  s.push(blade(-11, -114, 20, -3, LEAF, LEAF_LIGHT, '#D6C27A'));
  s.push(blade(4, -106, 20, 5, LEAF, LEAF_LIGHT, LEAF_DARK));
  s.push(blade(18, -90, 18, 9, LEAF_DARK, LEAF, '#D6C27A'));
  s.push(blade(30, -78, 15, 12, LEAF, LEAF_LIGHT, LEAF_DARK));
  return s.join('');
}

function flowerHead(cx, cy, radius, petal, center) {
  const s = [];
  const r = radius;
  const p = 5;
  s.push(R(cx - r - p, cy - p, 2 * p, 2 * p, petal), R(cx + r - p, cy - p, 2 * p, 2 * p, petal));
  s.push(R(cx - p, cy - r - p, 2 * p, 2 * p, petal), R(cx - p, cy + r - p, 2 * p, 2 * p, petal));
  s.push(R(cx - r * 0.72 - 4, cy - r * 0.72 - 4, 8, 8, petal), R(cx + r * 0.72 - 4, cy - r * 0.72 - 4, 8, 8, petal));
  s.push(R(cx - r * 0.72 - 4, cy + r * 0.72 - 4, 8, 8, petal), R(cx + r * 0.72 - 4, cy + r * 0.72 - 4, 8, 8, petal));
  s.push(R(cx - 7, cy - 7, 14, 14, center), R(cx - 4, cy - 5, 5, 4, '#FFF2B8', 0.62));
  return s.join('');
}

function drawDaisy(p) {
  const s = [];
  s.push(potMarkup(p));
  s.push(R(-13, -100, 2, 60, LEAF_DARK), R(0, -111, 2, 71, LEAF_DEEP), R(13, -93, 2, 53, LEAF_DARK));
  s.push(leafMarkup(-19, -66, 26, 13, -31, LEAF, LEAF_LIGHT, LEAF_DARK), leafMarkup(19, -61, 26, 13, 29, LEAF_DARK, LEAF, LEAF_DEEP));
  s.push(leafMarkup(-5, -80, 22, 11, 12, LEAF_LIGHT, '#A9C79B', LEAF_DARK), leafMarkup(8, -73, 18, 10, 28, LEAF, LEAF_LIGHT, LEAF_DARK));
  s.push(flowerHead(-14, -107, 10, '#FFF8E8', '#EBC15A'));
  s.push(flowerHead(1, -119, 11, '#FFF8E8', '#EBC15A'));
  s.push(flowerHead(16, -98, 9, '#F9D7CB', '#EBC15A'));
  s.push(R(-18, -111, 4, 3, '#FFFFFF', 0.6), R(2, -123, 4, 3, '#FFFFFF', 0.6));
  return s.join('');
}

function drawPlant(id, palette) {
  switch (id) {
    case 'cactus': return drawCactus(palette);
    case 'fiddle': return drawFiddle(palette);
    case 'snake': return drawSnake(palette);
    case 'daisy': return drawDaisy(palette);
    default: return drawMonstera(palette);
  }
}

/* ---------------------------------- cat ---------------------------------- */

const CAT_WALK_START = 170;
const CAT_WALK_DISTANCE = 860;
const CAT_WALK_Y = 271;

// These three coats are solid: shading stays in the same colour family and no tabby
// patches, stripes or white bib/paws are painted on them.
const CAT_SOLID_COATS = new Set(['white', 'black', 'blue']);

function catLook(coat) {
  const solid = CAT_SOLID_COATS.has(coat.id);
  return {
    solid,
    orangeWhite: coat.id === 'orangeWhite',
    trim: solid ? coat.base : coat.cream,
    mark: solid ? null : coat.stripe,
    patch: solid ? null : coat.patch2,
  };
}

function catHeadParts(coat, cx, cy, scale = 1.2) {
  const look = catLook(coat);
  const s = [];
  // Front-facing head for the coat-picker thumbnails. Stepped ears replace the old box ears.
  const X = (v) => NS(cx + (v - 32) * scale);
  const Y = (v) => NS(cy + (v - 32) * scale);
  const W = (v) => NS(v * scale);
  const rect = (x, y, w, h, fill, opacity = 1) => R(X(x), Y(y), W(w), W(h), fill, opacity);
  s.push(rect(9, 13, 14, 17, coat.base), rect(12, 7, 9, 9, coat.base), rect(15, 4, 5, 5, coat.base));
  s.push(rect(41, 13, 14, 17, coat.base), rect(43, 7, 9, 9, coat.base), rect(44, 4, 5, 5, coat.base));
  s.push(rect(13, 15, 6, 9, coat.ear), rect(15, 10, 4, 6, coat.ear), rect(17, 8, 2, 3, coat.ear));
  s.push(rect(45, 15, 6, 9, coat.ear), rect(45, 10, 4, 6, coat.ear), rect(46, 8, 2, 3, coat.ear));
  s.push(rect(8, 25, 48, 28, coat.base), rect(14, 20, 36, 8, coat.base));
  s.push(rect(6, 36, 6, 10, coat.base), rect(52, 36, 6, 10, coat.base));
  if (!look.solid) s.push(rect(17, 26, 8, 8, coat.patch2, 0.9), rect(34, 24, 8, 7, coat.stripe, 0.9));
  // 橘白猫有大块白脸颊和额头白斑，橘猫只保留小嘴套。
  if (look.orangeWhite) s.push(rect(27, 22, 9, 16, look.trim), rect(11, 38, 42, 13, look.trim));
  s.push(rect(23, 41, 22, 11, look.trim), rect(25, 37, 17, 5, look.trim));
  s.push(rect(17, 34, 7, 6, coat.eye), rect(41, 34, 7, 6, coat.eye));
  s.push(rect(18, 34, 2, 2, '#FFFFFF'), rect(42, 34, 2, 2, '#FFFFFF'));
  s.push(rect(31, 44, 5, 4, coat.nose), rect(30, 49, 8, 2, coat.shade), rect(27, 37, 4, 2, coat.light));
  return s.join('');
}

function catHeadThumbSvg(coat) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${catHeadParts(coat, 32, 33, 0.9)}</svg>`;
}

function walkCatMarkup(state, opts) {
  const theme = byId(THEMES, state.theme);
  const coat = byId(COATS, state.cat.coat);
  const look = catLook(coat);
  const animated = opts.mode === 'animated';
  const time = opts.time || 0;
  const gait = swing(time / 0.5);
  const bob = swing(time / 0.5);
  const phase10 = frac(time / 10);
  const flip = phase10 >= 0.5 ? -1 : 1;
  const travel = phase10 < 0.5 ? phase10 * 2 : (1 - phase10) * 2;
  const x = CAT_WALK_START + CAT_WALK_DISTANCE * travel;
  const bobY = -1 * (1 - bob);
  const s = [];

  s.push(R(-34, 16, 100, 8, '#000000', 0.2));
  s.push(R(-22, 20, 70, 3, theme.shadow, 0.25));

  // Tail: five overlapping stair-step segments and a tip, pivoting from inside the haunch.
  // The wide base reaches into the torso so the tail stays attached throughout the swing.
  const tailParts = [
    R(-45, -46, 18, 23, coat.shade), R(-42, -60, 9, 18, coat.base), R(-36, -74, 8, 16, coat.base),
    R(-30, -86, 8, 15, look.orangeWhite ? look.trim : coat.light),
    R(-24, -95, 7, 12, look.orangeWhite ? look.trim : coat.light),
  ];
  if (!look.solid) tailParts.push(R(-36, -66, 7, 8, coat.stripe), R(-28, -82, 6, 7, coat.patch2));
  if (animated) {
    s.push(`<g>${animT('rotate', '-5 -24 -40;5 -24 -40;-5 -24 -40', 1)}${tailParts.join('')}</g>`);
  } else {
    s.push(`<g transform="rotate(${NS(-5 * swing(time / 1))} -24 -40)">${tailParts.join('')}</g>`);
  }

  // All four legs sit BEHIND the torso. Their upper ends reach deep into the chest and
  // haunch, so even the maximum swing never opens a gap at the shoulder or hip.
  const legGroup = (parts, amp, pivot, phase, staticAngle) => {
    const pivotText = `${pivot[0]} ${pivot[1]}`;
    if (animated) {
      const start = amp * phase;
      return `<g>${animT('rotate', `${start} ${pivotText};${-start} ${pivotText};${start} ${pivotText}`, 0.5)}${parts.join('')}</g>`;
    }
    return `<g transform="rotate(${NS(staticAngle)} ${pivotText})">${parts.join('')}</g>`;
  };
  s.push(legGroup([
    R(-17, -26, 10, 37, coat.shade), R(-20, 8, 15, 8, look.trim), R(-17, 8, 10, 3, coat.light, 0.3),
  ], 18, [-12, -14], 1, 18 * gait));
  s.push(legGroup([
    R(0, -25, 10, 37, coat.base), R(-2, 10, 15, 8, look.trim), R(1, 10, 10, 3, coat.light, 0.35),
  ], 18, [5, -13], -1, -18 * gait));
  // 橘白猫的前腿是长白袜；纯色猫的爪子与身体同色。
  s.push(legGroup([
    R(19, -29, 10, 39, look.orangeWhite ? look.trim : coat.light), R(17, 9, 15, 8, look.trim),
    look.orangeWhite ? R(20, 9, 10, 3, '#000000', 0.07) : R(20, 9, 10, 3, coat.shade, 0.22),
  ], 16, [24, -16], -1, -16 * gait));
  s.push(legGroup([
    R(33, -29, 10, 40, look.orangeWhite ? look.trim : coat.base), R(31, 10, 15, 8, look.trim),
    look.orangeWhite ? R(34, 10, 10, 3, '#000000', 0.07) : R(34, 10, 10, 3, coat.light, 0.35),
  ], 16, [38, -16], 1, 16 * gait));

  const body = [];
  // Torso + chest/neck: the chest block reaches under the head and down over both front legs.
  body.push(R(-30, -45, 58, 33, coat.base));
  body.push(R(-24, -50, 42, 7, coat.base));
  body.push(R(16, -54, 27, 44, look.orangeWhite ? look.trim : coat.base));
  body.push(R(-32, -41, 12, 27, coat.shade));
  body.push(R(16, -32, 25, 8, coat.shade, 0.28));
  if (!look.solid) {
    body.push(R(-18, -45, 7, 12, coat.stripe), R(-4, -45, 7, 11, coat.patch2), R(10, -45, 6, 9, coat.stripe));
    body.push(R(20, -38, 11, 7, coat.stripe, 0.9));
  }
  body.push(R(-10, -19, 27, 6, look.trim), R(24, -46, 13, 27, look.trim));
  body.push(R(-6, -51, 28, 4, coat.light, 0.78), R(33, -42, 5, 7, coat.light, 0.42));
  // Head, cheeks, and pointed stair-step ears with inner ears.
  body.push(R(27, -72, 38, 31, coat.base), R(32, -79, 29, 9, coat.base), R(24, -64, 7, 16, coat.base));
  body.push(R(28, -84, 16, 12, coat.base), R(31, -92, 11, 9, coat.base), R(35, -98, 6, 7, coat.base));
  body.push(R(48, -84, 16, 12, coat.base), R(51, -92, 11, 9, coat.base), R(55, -98, 6, 7, coat.base));
  body.push(R(32, -84, 5, 8, coat.ear), R(35, -90, 4, 6, coat.ear), R(37, -94, 3, 4, coat.ear));
  body.push(R(52, -84, 5, 8, coat.ear), R(55, -90, 4, 6, coat.ear), R(57, -94, 3, 4, coat.ear));
  if (!look.solid) {
    body.push(R(32, -74, 8, 9, coat.patch2, 0.9), R(39, -78, 8, 7, coat.stripe, 0.94), R(29, -69, 5, 6, coat.shade, 0.35));
  }
  // 橘白猫的白色从额头白斑延伸到脸颊；橘猫只保留原来的小嘴套。
  if (look.orangeWhite) body.push(R(45, -72, 10, 18, look.trim), R(37, -58, 28, 17, look.trim));
  body.push(R(50, -55, 15, 13, look.trim), R(60, -50, 9, 9, look.trim), R(65, -48, 5, 5, look.trim));
  body.push(R(62, -44, 5, 4, coat.nose));
  body.push(R(48, -63, 6, 6, coat.eye), R(49, -63, 2, 2, '#FFFFFF'), R(50, -54, 3, 3, coat.eye, 0.55));
  body.push(R(36, -67, 6, 3, coat.light, 0.75));
  if (!look.solid) body.push(R(46, -69, 7, 3, coat.stripe, 0.55));

  if (animated) {
    s.push(`<g>${animT('translate', '0 0;0 -2;0 0', 0.5)}${body.join('')}</g>`);
  } else {
    s.push(`<g transform="translate(0 ${NS(bobY)})">${body.join('')}</g>`);
  }

  if (animated) {
    return `<g>${animT('translate', '0 0;860 0;0 0', 10, 0, '0;.5;1')}<g transform="translate(${CAT_WALK_START} ${CAT_WALK_Y})"><g>${animT('scale', '1 1;1 1;-1 1;-1 1;1 1', 10, 0, '0;.4999;.5;.9999;1')}${s.join('')}</g></g></g>`;
  }
  return `<g transform="translate(${NS(x)} ${CAT_WALK_Y}) scale(${flip} 1)">${s.join('')}</g>`;
}

function pixelZ(x, y, size, color, opacity = 1) {
  const t = Math.max(2, Math.round(size / 3));
  return [
    R(x, y, size, t, color, opacity), R(x + size - t, y + t, t, t, color, opacity),
    R(x + Math.round(size / 2) - t, y + t * 2, t, t, color, opacity), R(x + Math.round(size / 2) - t, y + t * 3, t, t, color, opacity),
    R(x + t, y + size - t, t, t, color, opacity), R(x, y + size - t * 2, t, t, color, opacity), R(x, y + size - t, size, t, color, opacity),
  ].join('');
}

function napCatMarkup(state, opts) {
  const theme = byId(THEMES, state.theme);
  const coat = byId(COATS, state.cat.coat);
  const look = catLook(coat);
  const animated = opts.mode === 'animated';
  const time = opts.time || 0;
  const breathe = -1 * (1 - swing(time / 2.5));
  const tailAngle = -4 * swing(time / 2.5);
  const s = [];
  s.push(R(-72, 6, 148, 10, '#000000', 0.18));
  s.push(R(-64, 4, 126, 4, theme.shadow, 0.24));

  const sleeping = [];
  // Curled body.
  sleeping.push(R(-58, -38, 108, 38, coat.base), R(-66, -28, 14, 25, coat.shade));
  sleeping.push(R(-46, -44, 82, 8, coat.light));
  if (!look.solid) {
    sleeping.push(R(-42, -30, 24, 9, coat.patch2), R(4, -44, 18, 7, coat.stripe));
    sleeping.push(R(12, -46, 22, 6, coat.stripe, 0.85));
  }
  sleeping.push(R(-28, -6, 68, 7, look.trim), R(-30, -48, 26, 4, coat.light, 0.7));
  sleeping.push(R(-2, -1, 40, 5, look.trim));
  if (look.orangeWhite) sleeping.push(R(2, -30, 36, 22, look.trim));
  // Tail curled around the front.
  // Root starts well inside the belly; the tip is white on an orange-and-white cat.
  const tailParts = [
    R(-26, -7, 84, 13, coat.shade), R(39, -13, 15, 19, coat.base),
    R(50, -15, 8, 17, look.orangeWhite ? look.trim : coat.light),
  ];
  if (!look.solid) tailParts.push(R(14, -5, 8, 9, coat.stripe), R(34, -6, 6, 9, coat.patch2));
  sleeping.push(animated
    ? `<g>${animT('rotate', '-4 26 -9;4 26 -9;-4 26 -9', 2.5)}${tailParts.join('')}</g>`
    : `<g transform="rotate(${NS(tailAngle)} 26 -9)">${tailParts.join('')}</g>`);
  // Head resting on the rug.
  sleeping.push(R(30, -38, 42, 33, coat.base), R(35, -46, 31, 9, coat.base));
  sleeping.push(R(35, -55, 14, 11, coat.base), R(38, -62, 10, 8, coat.base), R(42, -67, 5, 6, coat.base));
  sleeping.push(R(61, -55, 14, 11, coat.base), R(64, -62, 10, 8, coat.base), R(68, -67, 5, 6, coat.base));
  sleeping.push(R(39, -54, 5, 7, coat.ear), R(41, -60, 4, 5, coat.ear), R(43, -64, 3, 3, coat.ear));
  sleeping.push(R(65, -54, 5, 7, coat.ear), R(67, -60, 4, 5, coat.ear), R(69, -64, 3, 3, coat.ear));
  if (!look.solid) {
    sleeping.push(R(34, -40, 10, 11, coat.patch2, 0.88), R(56, -45, 8, 6, coat.stripe, 0.9));
  }
  sleeping.push(R(62, -38, 5, 4, coat.light, 0.7));
  if (look.orangeWhite) sleeping.push(R(47, -38, 25, 33, look.trim), R(48, -45, 10, 16, look.trim));
  sleeping.push(R(59, -25, 17, 13, look.trim), R(68, -19, 8, 8, look.trim));
  // Closed eyes, tiny nose and a relaxed mouth.
  sleeping.push(R(51, -26, 7, 2, coat.eye), R(69, -28, 5, 2, coat.eye), R(74, -27, 2, 3, coat.eye));
  sleeping.push(R(68, -14, 5, 3, coat.nose), R(67, -10, 6, 2, coat.shade, 0.6), R(58, -3, 12, 4, look.trim, 0.9));
  s.push(animated
    ? `<g>${animT('translate', '0 0;0 -2;0 0', 2.5)}${sleeping.join('')}</g>`
    : `<g transform="translate(0 ${NS(breathe)})">${sleeping.join('')}</g>`);

  // Floating pixel Zs.
  const zs = [
    { x: 83, y: -74, size: 10, offset: 0, color: theme.dust },
    { x: 95, y: -94, size: 8, offset: 0.32, color: theme.dust },
    { x: 104, y: -110, size: 6, offset: 0.64, color: theme.sun },
  ];
  for (const z of zs) {
    const p = frac(time / 5 + z.offset);
    const dy = kf(p, [0, -10, -22], [0, 0.45, 1]);
    const op = kf(p, [0, 0.9, 0], [0, 0.35, 1]);
    const base = pixelZ(z.x, z.y, z.size, z.color, 1);
    if (animated) {
      s.push(`<g opacity="${NS(op)}">${animA('opacity', '0;0.9;0', 5, z.offset, '0;.35;1')}<g>${animT('translate', `0 0;2 -10;6 -22`, 5, z.offset, '0;.45;1')}${base}</g></g>`);
    } else {
      s.push(`<g transform="translate(0 ${NS(dy)})" opacity="${NS(op)}">${base}</g>`);
    }
  }
  return `<g transform="translate(${state.rug.x} 268)">${s.join('')}</g>`;
}

function catMarkup(state, opts) {
  return state.cat.pose === 'nap' ? napCatMarkup(state, opts) : walkCatMarkup(state, opts);
}

/* ------------------------------- atmosphere ------------------------------ */

function rayMarkup(state, theme) {
  const geom = windowGeom(state.window.shape);
  const cx = WINDOW_SLOTS[state.window.slot];
  const top = geom.shape.top;
  const shape = geom.shape;
  let ix, iy, iw, ih;
  if (geom.kind === 'rect') {
    ix = cx - shape.w / 2 + geom.inner.x;
    iy = top + geom.inner.y;
    iw = geom.inner.w;
    ih = geom.inner.h;
  } else if (geom.kind === 'round') {
    ix = cx - geom.inner.r;
    iy = top + geom.cy - geom.inner.r;
    iw = geom.inner.r * 2;
    ih = geom.inner.r * 2;
  } else {
    ix = cx - (shape.w - 2 * geom.b) / 2;
    iy = top + geom.b;
    iw = shape.w - 2 * geom.b;
    ih = shape.h - 2 * geom.b;
  }
  const strength = { day: 0.14, sunset: 0.18, night: 0.055, rain: 0.035, dawn: 0.1 }[state.theme];
  const topY = iy + ih * 0.36;
  const beam = (xa, xb, xc, xd, opacity) =>
    `<path d="M${NS(xa)} ${NS(topY)}H${NS(xb)}L${NS(xd)} ${WORLD.height}H${NS(xc)}Z" fill="${theme.ray}" opacity="${NS(opacity)}"/>`;
  return [
    beam(ix + iw * 0.08, ix + iw * 0.44, clamp(cx - 46, 34, WORLD.width - 44), clamp(cx + 150, 34, WORLD.width - 28), strength),
    beam(ix + iw * 0.56, ix + iw * 0.9, clamp(cx - 172, 28, WORLD.width - 160), clamp(cx - 14, 28, WORLD.width - 24), strength * 0.56),
  ].join('');
}

const MOTES = [
  [70, 68, 3, 0.08, 2.5], [158, 128, 2, 0.42, 5], [252, 92, 3, 0.7, 2.5], [344, 164, 2, 0.24, 5],
  [430, 70, 3, 0.88, 2.5], [520, 118, 2, 0.55, 5], [620, 82, 3, 0.32, 2.5], [690, 150, 2, 0.74, 5],
  [782, 100, 3, 0.18, 2.5], [860, 142, 2, 0.61, 5], [946, 72, 2, 0.46, 2.5], [1032, 128, 3, 0.95, 5],
  [1118, 88, 2, 0.37, 2.5], [1160, 160, 2, 0.8, 5],
];

function motesMarkup(theme, time, mode) {
  if (theme.rain) return '';
  const animated = mode === 'animated';
  const list = theme.night ? MOTES.slice(0, 10) : MOTES;
  return list.map(([x, y, size, offset, period], index) => {
    const lo = theme.night ? 0.35 : 0.24;
    const hi = theme.night ? 0.95 : 0.7;
    const op = twinkleAt(time, offset, lo, hi, period);
    const tp = frac(time / 5 + offset);
    const dx = kf(tp, [0, 7, 0]);
    const dy = kf(tp, [0, -9, 0]);
    const rect = `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${theme.dust}"/>`;
    if (animated) {
      return `<g opacity="${lo}">${animT('translate', '0 0;7 -9;0 0', 5, offset)}${animA('opacity', `${lo};${hi};${lo}`, period, offset)}${rect}</g>`;
    }
    return `<g transform="translate(${NS(dx)} ${NS(dy)})" opacity="${NS(op)}">${rect}</g>`;
  }).join('');
}

function rainStreaksMarkup(width, height, count, time, animated, color, opacity, seed) {
  const s = [];
  for (let i = 0; i < count; i += 1) {
    const xBase = (i * 137 + seed * 53 + 17) % (width + 40) - 20;
    const yBase = ((i * 97 + seed * 29 + 7) % (height + 60)) - 50;
    const offset = ((i * 37 + seed * 11) % 100) / 100;
    const len = 12 + ((i * 7 + seed) % 3) * 4;
    const op = opacity * (0.72 + ((i * 13) % 30) / 100);
    const streak = [
      `<rect x="0" y="0" width="2" height="${NS(len / 3)}" fill="${color}"/>`,
      `<rect x="-4" y="${NS(len / 3 + 2)}" width="2" height="${NS(len / 3)}" fill="${color}"/>`,
      `<rect x="-8" y="${NS(len * 2 / 3 + 4)}" width="2" height="${NS(len / 3 + 2)}" fill="${color}"/>`,
    ].join('');
    if (animated) {
      s.push(`<g transform="translate(${NS(xBase)} ${NS(yBase)})" opacity="${NS(op)}"><g>${animT('translate', '0 0;-16 64', 1, offset)}${streak}</g></g>`);
    } else {
      const p = frac(time + offset);
      s.push(`<g transform="translate(${NS(xBase - 16 * p)} ${NS(yBase + 64 * p)})" opacity="${NS(op)}">${streak}</g>`);
    }
  }
  return s.join('');
}

function ripplesMarkup(theme, time, mode) {
  const animated = mode === 'animated';
  const ripples = [[120, 286, 0.0], [1070, 290, 0.28], [300, 279, 0.52], [860, 284, 0.76]];
  return ripples.map(([x, y, offset]) => {
    const rings = [
      R(x - 15, y - 3, 30, 4, theme.dust, 0.6), R(x - 23, y - 7, 12, 2, theme.dust, 0.4), R(x + 11, y - 7, 12, 2, theme.dust, 0.4),
      R(x - 8, y - 11, 16, 2, theme.dust, 0.3), R(x - 4, y, 8, 2, theme.cloudShade, 0.5),
    ].join('');
    const op = twinkleAt(time, offset, 0.14, 0.78, 2.5);
    if (animated) {
      return `<g opacity="${NS(op)}">${animA('opacity', '0.14;0.78;0.14', 2.5, offset)}${rings}</g>`;
    }
    return `<g opacity="${NS(op)}">${rings}</g>`;
  }).join('');
}

function mistMarkup(theme, time, mode) {
  const animated = mode === 'animated';
  const bands = [[40, 208, 640, 5, 0.0], [320, 236, 560, 4, 0.34], [120, 258, 760, 5, 0.62]];
  return bands.map(([x, y, w, h, offset]) => {
    const p = frac(time / 5 + offset);
    const dx = kf(p, [0, 24, 0]);
    const fill = [
      R(x, y, w, h, theme.dust),
      R(x + 16, y - 3, w - 70, 3, theme.dust), R(x + 36, y + h, w - 130, 3, theme.dust),
    ].join('');
    if (animated) {
      return `<g opacity=".12"><g>${animT('translate', '0 0;24 0;0 0', 5, offset)}${fill}</g></g>`;
    }
    return `<g transform="translate(${NS(dx)} 0)" opacity=".12">${fill}</g>`;
  }).join('');
}

function atmosphereMarkup(state, opts) {
  const theme = byId(THEMES, state.theme);
  const s = [];
  s.push(rayMarkup(state, theme));
  s.push(motesMarkup(theme, opts.time || 0, opts.mode));
  if (theme.rain) {
    s.push(rainStreaksMarkup(WORLD.width, WORLD.height, 40, opts.time || 0, opts.mode === 'animated', '#D7E4E3', 0.24, 3));
    s.push(ripplesMarkup(theme, opts.time || 0, opts.mode));
  }
  if (theme.id === 'dawn') s.push(mistMarkup(theme, opts.time || 0, opts.mode));
  s.push(`<rect x="0" y="0" width="${WORLD.width}" height="${WORLD.height}" fill="url(#${opts.prefix}-vignette)"/>`);
  return s.join('');
}

/* ------------------------------- scene build ----------------------------- */

function partAttrs(part, label, preview, itemId = null) {
  if (!preview) return '';
  return ` data-part="${part}"${itemId ? ` data-item="${xmlEscape(itemId)}"` : ''} tabindex="0" role="button" aria-label="${xmlEscape(itemId ? `${label}，可拖动` : label)}"`;
}

function partBoxes(state, part) {
  if (part === 'window') {
    return [windowPlacementBox(state.window)];
  }
  if (part === 'furniture') {
    return state.furniture.map((item) => {
      const box = partVisualBox('furniture', item.id, item.x, item.y);
      return { x: box.x - 5, y: box.y - 5, w: box.w + 10, h: box.h + 10 };
    });
  }
  if (part === 'plant') {
    const box = partVisualBox('plant', state.plant.id, WINDOW_SLOTS[state.plant.slot], WORLD.baseY);
    return [{ x: box.x - 5, y: box.y - 5, w: box.w + 10, h: box.h + 10 }];
  }
  if (part === 'rug') {
    return [partVisualBox('rug', state.rug.id, state.rug.x, state.rug.y)];
  }
  if (part === 'decor') {
    return state.decor.map((item) => partVisualBox('decor', item.id, item.x, item.y));
  }
  return [];
}

function selectionMarkup(state, part) {
  const boxes = partBoxes(state, part);
  if (!boxes.length) return '';
  const color = '#FFD18A';
  const L = 12;
  const s = [];
  for (const box of boxes) {
    s.push(`<rect x="${NS(box.x)}" y="${NS(box.y)}" width="${NS(box.w)}" height="${NS(box.h)}" fill="none" stroke="${color}" stroke-width="1" stroke-dasharray="5 5" opacity=".65"/>`);
    const corner = (x, y, sx, sy) => {
      s.push(R(sx > 0 ? x : x - L, sy > 0 ? y : y - 3, L, 3, color));
      s.push(R(sx > 0 ? x : x - 3, sy > 0 ? y : y - L, 3, L, color));
    };
    corner(box.x, box.y, 1, 1); corner(box.x + box.w, box.y, -1, 1);
    corner(box.x, box.y + box.h, 1, -1); corner(box.x + box.w, box.y + box.h, -1, -1);
  }
  return `<g pointer-events="none" data-ui="selection">${s.join('')}</g>`;
}

function sceneLabel(state) {
  const theme = byId(THEMES, state.theme);
  const shape = byId(WINDOW_SHAPES, state.window.shape);
  const furnitureNames = state.furniture.map((item) => byId(FURNITURE, item.id).name).join('、');
  const plant = byId(PLANTS, state.plant.id);
  const rug = byId(RUG_OPTIONS, state.rug.id);
  const decorNames = state.decor.map((item) => byId(WALL_DECORS, item.id).name).join('、');
  const coat = byId(COATS, state.cat.coat);
  return `${theme.name}的猫宅：${shape.name}、${decorNames}、${furnitureNames}、${plant.name}、${rug.name}、${coat.name}，${state.cat.pose === 'walk' ? '正在散步' : '在地毯上打盹'}`;
}

function buildSceneSVG(stateInput, options = {}) {
  const state = normalizeState(stateInput);
  const opts = { mode: 'animated', time: 0, preview: false, selectedPart: null, prefix: 'cl', ...options };
  const theme = byId(THEMES, state.theme);
  const geom = windowGeom(state.window.shape);
  const preview = Boolean(opts.preview);
  const width = opts.width || WORLD.width;
  const height = opts.height || WORLD.height;
  const label = sceneLabel(state);
  const plantOption = byId(PLANTS, state.plant.id);
  const plantPalette = byId(PLANT_PALETTES, state.plant.palette);
  const rugOption = byId(RUG_OPTIONS, state.rug.id);
  const rugPalette = byId(RUG_PALETTES, state.rug.palette);

  const defs = [
    windowClipDef(geom, opts.prefix),
    `<radialGradient id="${opts.prefix}-vignette" cx="50%" cy="48%" r="76%"><stop offset=".56" stop-color="${theme.shadow}" stop-opacity="0"/><stop offset="1" stop-color="${theme.shadow}" stop-opacity="${theme.vignette}"/></radialGradient>`,
  ].join('');

  const windowPart = `<g${partAttrs('window', '编辑窗户', preview)}>${windowGroupMarkup(state, { ...opts })}</g>`;
  const rugPart = `<g${partAttrs('rug', `编辑地毯：${rugOption.name}`, preview, 'rug')} transform="translate(${state.rug.x} ${state.rug.y})">${drawRug(state.rug.id, rugPalette)}</g>`;
  const decorParts = state.decor.map((item) => {
    const option = byId(WALL_DECORS, item.id);
    const palette = byId(DECOR_PALETTES, item.palette);
    return `<g${partAttrs('decor', `编辑墙饰：${option.name}`, preview, item.id)} transform="translate(${item.x} ${item.y})">${drawWallDecor(item.id, palette, { ...opts, clock: theme.clock, coat: state.cat.coat })}</g>`;
  }).join('');
  const plantPart = `<g${partAttrs('plant', `编辑绿植：${plantOption.name}`, preview)} transform="translate(${WINDOW_SLOTS[state.plant.slot]} ${WORLD.baseY}) scale(${PLANT_SCALE})">${drawPlant(state.plant.id, plantPalette)}</g>`;
  const furnitureParts = state.furniture.map((item) => {
    const option = byId(FURNITURE, item.id);
    const palette = byId(FURNITURE_PALETTES, item.palette);
    return `<g${partAttrs('furniture', `编辑家具：${option.name}`, preview, item.id)} transform="translate(${item.x} ${item.y}) scale(${FURNITURE_SCALE})">${drawFurniture(item.id, palette)}</g>`;
  }).join('');
  const catPart = `<g${partAttrs('cat', `编辑猫咪：${byId(COATS, state.cat.coat).name}`, preview)}>${catMarkup(state, opts)}</g>`;

  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${WORLD.width} ${WORLD.height}" shape-rendering="crispEdges" role="${preview ? 'group' : 'img'}" aria-label="${xmlEscape(label)}"${preview ? ' data-cl-preview="true"' : ''}>`);
  parts.push(`<title>${xmlEscape(label)}</title>`);
  if (preview) parts.push('<desc>点击画面中的物件可以跳到对应模块；家具、地毯和墙饰还可以直接拖动。</desc>');
  parts.push(`<defs>${defs}</defs>`);
  parts.push(`<g id="${opts.prefix}-room">${roomMarkup(theme)}${garlandMarkup(theme, opts.time || 0, opts.mode)}</g>`);
  parts.push(`<g id="${opts.prefix}-rug-layer">${rugPart}</g>`);
  parts.push(`<g id="${opts.prefix}-wall-decor">${decorParts}</g>`);
  parts.push(`<g id="${opts.prefix}-placed-items">${windowPart}${plantPart}${furnitureParts}</g>`);
  parts.push(`<g id="${opts.prefix}-cat-layer">${catPart}</g>`);
  parts.push(`<g id="${opts.prefix}-atmosphere" pointer-events="none">${atmosphereMarkup(state, opts)}</g>`);
  if (preview && opts.selectedPart) parts.push(selectionMarkup(state, opts.selectedPart));
  parts.push('</svg>');
  return parts.join('');
}

function stateSummary(stateInput) {
  const state = normalizeState(stateInput);
  const theme = byId(THEMES, state.theme);
  const shape = byId(WINDOW_SHAPES, state.window.shape);
  const frame = byId(WINDOW_FRAMES, state.window.frame);
  const furniture = state.furniture.map((item) => ({
    id: item.id, x: item.x, y: item.y,
    option: byId(FURNITURE, item.id),
    palette: byId(FURNITURE_PALETTES, item.palette),
  }));
  const plant = byId(PLANTS, state.plant.id);
  const pPal = byId(PLANT_PALETTES, state.plant.palette);
  const rug = byId(RUG_OPTIONS, state.rug.id);
  const rugPal = byId(RUG_PALETTES, state.rug.palette);
  const decor = state.decor.map((item) => ({
    id: item.id, x: item.x, y: item.y,
    option: byId(WALL_DECORS, item.id),
    palette: byId(DECOR_PALETTES, item.palette),
  }));
  const decorPal = decor[0] ? decor[0].palette : byId(DECOR_PALETTES, DEFAULT_STATE.decor[0].palette);
  const coat = byId(COATS, state.cat.coat);
  return {
    theme, shape, frame, furniture, plant, pPal, rug, rugPal, decor, decorPal, coat,
    lines: [
      `场景：${theme.name} / ${theme.en}`,
      `窗户：${shape.name} / ${frame.name} / ${SLOT_LABELS[state.window.slot]}`,
      ...furniture.map((item, index) => `家具${furniture.length > 1 ? ` ${index + 1}` : ''}：${item.option.name} / ${item.palette.name} / 自由位置 (${Math.round(item.x)}, ${Math.round(item.y)})`),
      `绿植：${plant.name} / ${pPal.name} / ${SLOT_LABELS[state.plant.slot]}`,
      `地毯：${rug.name} / ${rugPal.name} / 自由位置 (${Math.round(state.rug.x)}, ${Math.round(state.rug.y)})`,
      ...decor.map((item, index) => `墙饰${decor.length > 1 ? ` ${index + 1}` : ''}：${item.option.name} / ${item.palette.name} / 自由位置 (${Math.round(item.x)}, ${Math.round(item.y)})`),
      `猫咪：${coat.name} / ${byId(POSES, state.cat.pose).name}`,
    ],
  };
}

function buildExportSVG(stateInput) {
  const state = normalizeState(stateInput);
  const summary = stateSummary(state);
  // Give each configuration its own deterministic ID prefix, so several exported
  // scenes can be inlined into the same HTML document without clipPath collisions.
  let hash = 2166136261;
  for (const char of JSON.stringify(state)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const prefix = `cl-${(hash >>> 0).toString(36)}`;
  const header = [
    '<!--',
    '  CATLOFT STUDIO · 猫宅造景台',
    ...summary.lines.map((line) => `  ${line}`),
    '  循环：10 秒 · 原生 SVG + SMIL · 无外部图片、字体或脚本依赖',
    `  SVG 内部 ID 前缀：${prefix}（多个场景内嵌到同一页面时也不会互相冲突）`,
    '  预览导出尺寸：1200 × 300（4:1 宽画幅），可修改 width / height 或 CSS 缩放后嵌入网页',
    '-->',
  ].join('\n');
  return `${header}\n${buildSceneSVG(state, { mode: 'animated', prefix, width: WORLD.width, height: WORLD.height })}`;
}

/* ------------------------------- thumbnails ------------------------------ */

function furnitureThumbSvg(id, paletteId) {
  const option = byId(FURNITURE, id);
  const palette = byId(FURNITURE_PALETTES, paletteId);
  const b = option.bounds;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x - 8} ${b.y - 8} ${b.w + 16} ${b.h + 22}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${drawFurniture(id, palette)}</svg>`;
}

function plantThumbSvg(id, paletteId) {
  const option = byId(PLANTS, id);
  const palette = byId(PLANT_PALETTES, paletteId);
  const b = option.bounds;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x - 8} ${b.y - 8} ${b.w + 16} ${b.h + 22}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${drawPlant(id, palette)}</svg>`;
}

function rugThumbSvg(id, paletteId) {
  const option = byId(RUG_OPTIONS, id);
  const palette = byId(RUG_PALETTES, paletteId);
  const b = option.bounds;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x - 4} ${b.y - 4} ${b.w + 8} ${b.h + 8}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${drawRug(id, palette)}</svg>`;
}

function wallDecorThumbSvg(id, paletteId, coatId = 'orange') {
  const option = byId(WALL_DECORS, id);
  const palette = byId(DECOR_PALETTES, paletteId);
  const b = option.bounds;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x - 4} ${b.y - 4} ${b.w + 8} ${b.h + 8}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${drawWallDecor(id, palette, { mode: 'frame', time: 0, clock: '10:10', coat: coatId })}</svg>`;
}
