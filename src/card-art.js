// Section covers are printed once into the WebGL textures.
export async function makeCardArt(entries) {
  // System fonts can still draw the sleeves if a font fails to decode.
  await Promise.allSettled([
    document.fonts.load("600 140px Work"),
    document.fonts.load("italic 150px Baskervville"),
  ]);
  const sleeves = [];
  for (const [index, { name, color }] of entries.entries()) {
    // Give input and compositing a turn between large canvas operations.
    if (index && globalThis.scheduler?.yield) await globalThis.scheduler.yield();
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 800;
    const ctx = canvas.getContext("2d");
    // Tile a small sample of paper. Reading all six 1280x800 canvases back
    // from the GPU made loading hitch, even though the grain is stationary.
    const paper = document.createElement("canvas");
    paper.width = paper.height = 192;
    const grain = paper.getContext("2d", { willReadFrequently: true });
    grain.fillStyle = color;
    grain.fillRect(0, 0, paper.width, paper.height);
    const pixels = grain.getImageData(0, 0, paper.width, paper.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 23;
      pixels.data[i] += noise;
      pixels.data[i + 1] += noise;
      pixels.data[i + 2] += noise;
    }
    grain.putImageData(pixels, 0, 0);
    ctx.fillStyle = ctx.createPattern(paper, "repeat");
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = ctx.strokeStyle = "#191918";
    ctx.font = "500 30px Work";
    ctx.letterSpacing = "2px";
    ctx.fillText("SOHAM PODDAR", 64, 83);
    ctx.textAlign = "right";
    ctx.fillText(
      String(index + 1).padStart(2, "0") +
        " / " +
        String(entries.length).padStart(2, "0"),
      1216,
      83,
    );
    ctx.textAlign = "left";
    ctx.fillRect(64, 116, 1152, 2);
    ctx.save();
    ctx.translate(934, 344);
    ctx.lineWidth = 2.3;
    for (let i = 0; i < 43; i++) {
      const t = i / 42;
      ctx.beginPath();
      const rot = t * Math.PI;
      switch (index) {
        case 0:
          ctx.ellipse(-35 * t, 0, 178, 66, rot, 0, Math.PI * 2);
          break;
        case 1:
          ctx.moveTo(-225, 112 - i * 6);
          ctx.bezierCurveTo(
            -52,
            324 - i * 12,
            65,
            -334 + i * 12,
            226,
            107 - i * 6,
          );
          break;
        case 2:
          ctx.save();
          ctx.rotate(0.6 * t);
          ctx.rect(-160 + 3 * i, -142 + 2 * i, 320 - i * 4, 284 - i * 3);
          ctx.restore();
          break;
        case 3:
          ctx.ellipse(
            155 * t - 78,
            0,
            112,
            168 - t * 62,
            -0.64,
            0,
            Math.PI * 2,
          );
          break;
        case 4:
          ctx.moveTo(-206, 130 - i * 5);
          ctx.lineTo(0, -102 + i * 4);
          ctx.lineTo(206, 130 - i * 5);
          break;
        case 5: {
          const radius = i === 0 ? 9 : 53 + i * 2.75;
          ctx.arc(0, 0, radius, 0, Math.PI * 2);
          ctx.lineWidth = i % 8 === 0 ? 3 : 1.6;
          break;
        }
      }
      ctx.stroke();
    }
    ctx.restore();
    const size = name === "Experience" ? 195 : 230;
    ctx.font = "italic " + size + "px Baskervville";
    ctx.letterSpacing = "-" + Math.round(size * 0.066) + "px";
    ctx.fillText(name, 53, 712, 1160);
    sleeves.push(canvas);
  }
  return sleeves;
}
