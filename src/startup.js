// Wait for consecutive frames after GPU work. Keep the wait bounded on
// displays with low refresh rates, throttled tabs and software renderers.
export function settleFrames(nextFrame, earliest, signal) {
  return new Promise(resolve => {
    let first, last, stable = 0;
    function sample(time) {
      first ??= time;
      stable = time - last <= 34 ? stable + 1 : 0;
      last = time;
      if (signal.aborted || (time >= earliest && (stable >= 4 || time - first >= 600))) {
        resolve();
      } else nextFrame(sample);
    }
    nextFrame(sample);
  });
}

// Limit the backing buffer on high-density and large displays. All input,
// geometry and the cursor mask stay in CSS pixels.
export function stageScale(width, height, density) {
  const budget = width <= 760 ? 750000 : 2304000;
  return Math.min(density, 1.5, Math.max(.75, Math.sqrt(budget / Math.max(1, width * height))));
}
