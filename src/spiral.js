// The landing occupies [-1, 0]. Only the card IDs wrap, never the playhead.
export function spiralTrack(height, count) {
  const intro = Math.round(height * .84);
  const step = Math.max(1, Math.round(height * 1.56 / (count - 1)));
  const at = y => {
    // CSS pixels can land between physical pixels at fractional zoom. Treat
    // subpixel differences at a card stop as a hit on that exact stop.
    const nearest = Math.max(0, Math.round((y-intro)/step));
    if (Math.abs(y - (intro + nearest*step)) <= .51) return nearest;
    return y < intro ? Math.max(-1, y/intro - 1) : (y-intro)/step;
  };
  const pixels = position => intro + position * (position < 0 ? intro : step);
  const id = position => Math.round(Math.max(0, position)) % count;
  const nearest = (position, index) =>
    index + count * Math.max(0, Math.round((position - index) / count));
  // Keep a full previous turn for backwards navigation after long sessions.
  const compact = position => position < 2*count ? position : count + position % count;
  return { intro, step, at, pixels, id, nearest, compact };
}
