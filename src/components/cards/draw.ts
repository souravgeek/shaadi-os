import { cardLines, themes, wrap, type Card } from "./design";

type Context = CanvasRenderingContext2D;

function flowers(ctx: Context, palette: typeof themes.Rose) {
  const { gold, bloom, leaf, paper } = palette;
  function petal(x: number, y: number, angle: number, width: number, height: number, color: string) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-width, -height * .35, -width, -height * .8, 0, -height);
    ctx.bezierCurveTo(width, -height * .8, width, -height * .35, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  for (const flip of [false, true]) {
    ctx.save();
    if (flip) ctx.transform(0, 1, 1, 0, 0, 0);
    for (let i = 0; i < 7; i++) {
      const x = 110 + i * 34;
      petal(x, 54, 1.1, 14 - i, 82 - i * 5, leaf);
      petal(x, 54, 2.2, 15 - i, 76 - i * 5, leaf);
    }
    ctx.restore();
  }
  for (const [x, y, radius] of [[194, 76, 53], [76, 194, 53], [103, 103, 98]]) {
    for (const [layer, color] of [bloom, paper, bloom, gold].entries()) {
      for (let i = 0; i < 12; i++) {
        petal(x, y, i * Math.PI / 6 + layer * .26, radius * .25, radius * (1 - layer * .23), color);
      }
    }
  }
}

// The canvas is both the preview and the downloadable artwork.
export function drawCard(ctx: Context, card: Card) {
  const palette = themes[card.theme];
  const { paper, ink, gold } = palette;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 1080, 1440);
  ctx.strokeStyle = gold;
  for (const inset of [44, 60]) {
    ctx.lineWidth = inset === 44 ? 4 : 2;
    ctx.strokeRect(inset, inset, 1080 - inset * 2, 1440 - inset * 2);
  }
  for (const x of [0, 1080]) for (const y of [0, 1440]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(x ? -1 : 1, y ? -1 : 1);
    flowers(ctx, palette);
    ctx.restore();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const text = cardLines(card);
  const rows: { line: string; font: string; height: number; gap: number; color: string }[] = [];
  function block(value: string, size: number, style = "", color = ink) {
    const font = `${style} ${size}px Georgia, serif`.trim();
    ctx.font = font;
    const lines = wrap(value, line => ctx.measureText(line).width <= 820);
    lines.forEach((line, i) => rows.push({ line, font, height: size * 1.26, gap: i || !rows.length ? 0 : 36, color }));
  }
  block(text.title.toUpperCase(), 48, "", gold);
  block(text.names.replace(/\s+&\s+/, "\n&\n"), 108, "italic");
  block(text.message, 45);
  block(text.event, 58, "italic", gold);
  block(text.when, 48);
  block(text.venue, 43);
  block(text.note, 40, "italic");
  const height = rows.reduce((sum, row) => sum + row.height + row.gap, 0);
  const scale = Math.min(1, 1000 / height);
  ctx.save();
  ctx.translate(540, 720);
  ctx.scale(scale, scale);
  let y = -height / 2;
  for (const row of rows) {
    ctx.font = row.font;
    ctx.fillStyle = row.color;
    y += row.gap;
    ctx.fillText(row.line, 0, y + row.height / 2, 820);
    y += row.height;
  }
  ctx.restore();
  for (const direction of [-1, 1]) {
    ctx.save();
    ctx.translate(540, 720 + direction * (height * scale / 2 + 52));
    ctx.fillStyle = gold;
    ctx.fillRect(-120, -1, 240, 2);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
  }
}
