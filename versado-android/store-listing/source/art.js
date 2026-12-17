// Shared by feature.html, phone.html and large.html (a classic script, so it also loads from file://): the peg lattice, the bands and Ori.
// Ori's poses were painted with GPT 6.3 Astra from the onboarding character; everything with a
// position that matters (pegs, bands, where he stands, what his beak holds) is drawn here.

const INK = "#1b1f24", GROUND = "#e6edf4", PEG = "#b9c5d1";
const BAND = { blue: "#3a6ea5", amber: "#985107", emerald: "#166b51", red: "#c92a2e" };

/** Each pose: file size in px, the tip of the beak, and the line his feet stand on. */
const ORI = {
  wave: { w: 990, h: 923, feet: 897 },
  pull: { w: 674, h: 519, beak: [8, 180], feet: 506 },
  peek: { w: 928, h: 906, feet: 888 },
  present: { w: 999, h: 845, feet: 832 },
  look: { w: 1040, h: 881, feet: 868 },
  return: { w: 1141, h: 776 },
  fly: { w: 1009, h: 1060, beak: [143, 210] },
};

const NS = "http://www.w3.org/2000/svg";
const el = (name, attrs, parent) => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent.append(e);
  return e;
};

/** A full-canvas SVG layer; `x0` slides a window over a wider picture, so neighbours join up. */
function layer(w, h, x0 = 0) {
  const svg = el("svg", { width: w, height: h, viewBox: `${x0} 0 ${w} ${h}` }, document.body);
  svg.style.cssText = "position:absolute;inset:0";
  return svg;
}

function pegs(svg, step, r) {
  const [x0, , w, h] = svg.getAttribute("viewBox").split(" ").map(Number);
  for (let y = step / 2; y < h; y += step)
    for (let x = Math.floor(x0 / step) * step + step / 2; x < x0 + w; x += step) el("circle", { cx: x, cy: y, r, fill: PEG }, svg);
}

/** An elastic band around `points`, with a graphite peg at each corner (skip with `bare`). */
function band(svg, points, color, { width = 12, fill = 0.16, open = false, bare = [] } = {}) {
  el(open ? "polyline" : "polygon", {
    points: points.map((p) => p.join(",")).join(" "), fill: open ? "none" : BAND[color], "fill-opacity": fill,
    stroke: BAND[color], "stroke-width": width, "stroke-linejoin": "round", "stroke-linecap": "round",
  }, svg);
  points.forEach(([x, y], i) => {
    if (!bare.includes(i)) el("circle", { cx: x, cy: y, r: width * 1.05, fill: "#3b424b" }, svg);
  });
}

/** Places a pose `height` px tall. `stand: [x, y]` puts his feet on y; `beak: [x, y]` puts the beak tip there. */
function ori(pose, height, { stand, beak, at, flip = false, z = 3 }) {
  const o = ORI[pose], k = height / o.h, w = o.w * k;
  let x, y;
  if (stand) [x, y] = [stand[0] - w / 2, stand[1] - o.feet * k];
  else if (beak) [x, y] = [beak[0] - (flip ? o.w - o.beak[0] : o.beak[0]) * k, beak[1] - o.beak[1] * k];
  else [x, y] = at;
  const img = new Image();
  img.src = `ori/${pose}.webp`;
  img.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${height}px;z-index:${z};${flip ? "transform:scaleX(-1);" : ""}`;
  document.body.append(img);
  return img;
}

/** The real app screen as a plain card: Google advises against device frames. */
function card(src, { x, y, w, h, radius }) {
  const img = new Image();
  img.src = src;
  img.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;z-index:2;border-radius:${radius}px;background:#eef1f4;
    box-shadow:0 0 0 2px rgba(27,31,36,.14),0 ${radius * 0.7}px ${radius * 1.6}px rgba(24,38,56,.22),0 6px 18px rgba(24,38,56,.12)`;
  document.body.append(img);
  return img;
}

/** Resolves when fonts and every picture are ready to be photographed. */
const ready = () => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]);
