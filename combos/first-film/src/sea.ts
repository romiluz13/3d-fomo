export type Layer = {
  base: number;
  amp: number;
  length: number;
  speed: number;
  phase: number;
};

export const BACK: Layer = { base: 660, amp: 40, length: 250, speed: -24, phase: 40 };
export const MID: Layer = { base: 748, amp: 54, length: 350, speed: 62, phase: 190 };
export const FRONT: Layer = { base: 872, amp: 66, length: 470, speed: -108, phase: 80 };

const along = (l: Layer, x: number, seconds: number) => x - l.speed * seconds + l.phase;

// |sin| gives the pointed crests and round troughs of scissor-cut waves
export const crestY = (l: Layer, x: number, seconds: number) => {
  const u = along(l, x, seconds);
  return (
    l.base +
    l.amp * Math.pow(Math.abs(Math.sin((Math.PI * u) / l.length)), 0.8) +
    l.amp * 0.12 * Math.sin((u / l.length) * 2.3)
  );
};

// Smooth version of the same wave, so the boat does not jerk at the sharp crests
export const swellY = (l: Layer, x: number, seconds: number) =>
  l.base + l.amp * (0.5 - 0.5 * Math.cos((2 * Math.PI * along(l, x, seconds)) / l.length));

export const wavePath = (l: Layer, seconds: number, drop = 0) => {
  let d = `M -60 1160`;
  for (let x = -60; x <= 1140; x += 6) {
    d += ` L ${x} ${(crestY(l, x, seconds) + drop).toFixed(2)}`;
  }
  return `${d} L 1140 1160 Z`;
};
