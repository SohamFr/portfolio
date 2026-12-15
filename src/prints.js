function drawTree(ctx) {
  // A pen-plotter branching study. Every pair of stems inherits its parent's angle.
  function branch(x, y, length, angle, level) {
    const endX = x + Math.cos(angle) * length,
      endY = y + Math.sin(angle) * length;
    const nx = Math.sin(angle),
      ny = -Math.cos(angle);
    const strands = level * 2 + 1;
    ctx.lineWidth = 0.9;
    for (let i = 0; i < strands; i++) {
      const offset = (i - (strands - 1) / 2) * 1.9;
      ctx.beginPath();
      ctx.moveTo(x + nx * offset, y + ny * offset);
      ctx.quadraticCurveTo(
        (x + endX) / 2 + nx * (offset + level),
        (y + endY) / 2 + ny * (offset + level),
        endX + nx * offset * 0.6,
        endY + ny * offset * 0.6,
      );
      ctx.stroke();
    }
    if (level <= 1) return;
    branch(endX, endY, length * 0.73, angle - 0.44, level - 1);
    branch(endX, endY, length * 0.76, angle + 0.49, level - 1);
  }
  ctx.strokeStyle = "#314932";
  branch(572, 524, 141, -1.55, 8);
}
function drawAnchor(ctx) {
  // Grooves cut through a single arch, like the shackle of a lock in section.
  ctx.strokeStyle = "#ffdfb3";
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 39; i++) {
    const radius = 185 - i * 3.25;
    const cx = 610 + Math.sin((i / 38) * Math.PI) * 13;
    const cy = 232 + i * 0.65;
    ctx.beginPath();
    ctx.moveTo(cx - radius, 520);
    ctx.lineTo(cx - radius, cy);
    ctx.arc(cx, cy, radius, Math.PI, Math.PI * 2);
    ctx.lineTo(cx + radius, 386 - i * 2);
    ctx.stroke();
  }
}
function palace(ctx) {
  for (let i = 0; i < 26; i++) {
    const r = 212 - i * 6;
    ctx.beginPath();
    ctx.moveTo(600 - r, 525);
    ctx.lineTo(600 - r, 337);
    for (let j = 0; j < 9; j++) {
      const a = Math.PI + (j * Math.PI) / 9;
      const b = a + Math.PI / 9;
      ctx.quadraticCurveTo(
        600 + 1.18 * r * Math.cos((a + b) / 2),
        337 + 1.48 * r * Math.sin((a + b) / 2),
        600 + r * Math.cos(b),
        337 + 1.25 * r * Math.sin(b),
      );
    }
    ctx.lineTo(600 + r, 525);
    ctx.stroke();
  }
}
function atlas(ctx) {
  ctx.translate(592, 275);
  ctx.rotate(-0.38);
  for (let i = -11; i <= 11; i++) {
    const y = i / 12;
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1, 221 * Math.abs(y)), 221, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(
      0,
      y * 219,
      221 * Math.sqrt(1 - y * y),
      26 * (1 - y * y),
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  }
}
function penguins(ctx) {
  // Three clouds of marks for the three species.
  for (let i = 1; i <= 174; i++) {
    const group = i % 3,
      a = 2.4 * i,
      r = Math.sqrt(i) * 9;
    const x = 440 + group * 137 + r * Math.cos(a);
    const y = 382 - group * 126 + r * Math.sin(a) - r * 0.42 * Math.cos(a);
    ctx.beginPath();
    ctx.arc(x, y, 4 + (i % 5), 0, Math.PI * 2);
    if (group === 1) ctx.fill();
    else ctx.stroke();
  }
}
function aegis(ctx) {
  for (let i = 0; i < 27; i++) {
    ctx.beginPath();
    ctx.ellipse(573, 283, 275, 56 + i * 3, -1.11 + i * 0.043, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(573, 283, 42, 0, Math.PI * 2);
  ctx.fill();
}
function paperGrain() {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 180;
  const ctx = tile.getContext("2d");
  const pixels = ctx.createImageData(tile.width, tile.height);
  let seed = 37;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = 100 + Math.floor(random() * 155);
    pixels.data.set([value, value, value, 255], i);
  }
  ctx.putImageData(pixels, 0, 0);
  ctx.strokeStyle = "#66665c55";
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 120; i++) {
    const x = random() * 180,
      y = random() * 180;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + random() * 4 - 2, y + random() * 4);
    ctx.stroke();
  }
  document.documentElement.style.setProperty(
    "--paper-grain",
    "url(" + tile.toDataURL() + ")",
  );
}
export function printArtwork() {
  paperGrain();
  const artists = {
    tree: drawTree,
    anchor: drawAnchor,
    palace,
    atlas,
    penguins,
    aegis,
  };
  for (const canvas of document.querySelectorAll("[data-print]")) {
    const ctx = canvas.getContext("2d");
    ctx.strokeStyle = ctx.fillStyle = getComputedStyle(canvas).color;
    ctx.lineWidth = 2.6;
    artists[canvas.dataset.print](ctx);
  }
}
