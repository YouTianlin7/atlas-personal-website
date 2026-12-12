import { CanvasTexture, SRGBColorSpace } from "three";
import { markPath } from "./brand";
import { lang } from "./locale";

export interface DossierPreview {
  id: string;
  title: string;
  summary: string;
  marks?: readonly string[];
}

const ink = "#282c28";
const graphite = "#66675d";
const brass = "#927749";
const rule = "#c7c3b4";
const serif = 'Baskerville, "Songti SC", Georgia, serif';
const mono = '"Courier New", monospace';
const segmenter = new Intl.Segmenter(lang, { granularity: "word" });

function stock(width: number, height: number, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = width * 1.5;
  canvas.height = height * 1.5;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  ctx.scale(1.5, 1.5);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
  let noise = 109;
  const next = () => {
    noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0;
    return noise / 4294967296;
  };
  ctx.strokeStyle = "rgb(99 87 64 / .055)";
  ctx.lineWidth = .4;
  ctx.beginPath();
  for (let i = 0; i < width * height / 25; i++) {
    const x = next() * width;
    const y = next() * height;
    ctx.moveTo(x, y);
    ctx.lineTo(x + .3 + next() * 2.8, y + next() * .8);
  }
  ctx.stroke();
  return ctx;
}

function image(ctx: CanvasRenderingContext2D) {
  const texture = new CanvasTexture(ctx.canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function mark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 70, size / 74);
  ctx.fillStyle = ink;
  ctx.fill(new Path2D(markPath));
  ctx.restore();
}

function line(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, color = rule, thickness = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, thickness);
}

function typeset(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, step: number, maxLines: number) {
  const lines: string[] = [];
  let current = "";
  for (const { segment } of segmenter.segment(text)) {
    if (current && ctx.measureText(current + segment).width > width) {
      lines.push(current.trim());
      current = segment.trimStart();
    } else current += segment;
  }
  if (current.trim()) lines.push(current.trim());
  if (lines.length > maxLines) lines[maxLines - 1] = lines[maxLines - 1].trimEnd() + "…";
  lines.slice(0, maxLines).forEach((value, row) => ctx.fillText(value, x, y + row * step, width));
  return y + Math.min(maxLines, lines.length) * step;
}

function previewContents(ctx: CanvasRenderingContext2D, document: DossierPreview, index: number) {
  const marks = document.marks ?? [];
  const timeline = index === 2 || index === 3;
  ctx.font = `23px ${serif}`;
  for (const [row, value] of marks.slice(0, 3).entries()) {
    const y = 336 + row * 51;
    if (timeline) {
      ctx.fillStyle = brass;
      ctx.beginPath();
      ctx.arc(63, y - 6, 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (row < marks.length - 1) line(ctx, 62.5, y + 3, 1, rule, 37);
    } else line(ctx, 59, y - 7, 17, row === 0 ? brass : rule);
    ctx.fillStyle = graphite;
    ctx.fillText(value, timeline ? 89 : 94, y, 390);
  }
}

export function paperTexture(document: DossierPreview, index: number, total: number, reverse = false) {
  const ctx = stock(544, 768, reverse ? "#eff0eb" : "#fcfcf8");
  const x = 44;
  // The cut edge is slightly denser than the sheet's cotton-fibre surface.
  const edge = ctx.createLinearGradient(0, 0, 12, 0);
  edge.addColorStop(0, "#d8dcd5");
  edge.addColorStop(.28, "#edf0e9");
  edge.addColorStop(1, "rgb(252 252 248 / 0)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 12, 768);
  ctx.fillStyle = "rgb(82 94 83 / .10)";
  ctx.fillRect(543, 0, 1, 768);
  ctx.fillRect(0, 767, 544, 1);
  mark(ctx, x, 28, 20);
  ctx.font = `italic 20px ${serif}`;
  ctx.fillStyle = ink;
  ctx.fillText("You", x + 29, 46);
  ctx.font = `11px ${mono}`;
  ctx.fillStyle = graphite;
  ctx.textAlign = "right";
  ctx.fillText(document.id, 500, 44);
  ctx.textAlign = "left";
  line(ctx, x, 62, 456, "#d7dad5", .75);
  if (reverse) {
    ctx.save();
    ctx.globalAlpha = .12;
    mark(ctx, 184, 275, 175);
    ctx.restore();
    ctx.font = `italic 27px ${serif}`;
    ctx.fillStyle = graphite;
    ctx.textAlign = "center";
    ctx.fillText("You", 272, 487);
    ctx.textAlign = "left";
  } else {
    ctx.fillStyle = ink;
    ctx.font = `36px ${serif}`;
    const body = typeset(ctx, document.title, x, 119, 456, 40, 2) - 8;
    ctx.fillStyle = graphite;
    ctx.font = `16px ${serif}`;
    typeset(ctx, document.summary, x, body, 448, 24, 4);
    previewContents(ctx, document, index);
  }
  line(ctx, x, 715, 456, "#d7dad5", .75);
  ctx.font = `15px ${mono}`;
  ctx.fillStyle = graphite;
  ctx.fillText(String(index + 1).padStart(2, "0"), x, 733);
  ctx.textAlign = "right";
  ctx.fillText(String(total).padStart(2, "0"), 500, 733);
  return image(ctx);
}

