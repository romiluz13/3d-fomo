const flatten = (p) => ({ x: p.at[0], y: p.at[1], z: p.at[2], tx: p.to[0], ty: p.to[1], tz: p.to[2], lens: p.lens, side: p.side || 0 });

// `side` is where the free space is beside the text card: 1 is right of it, -1 is left.
// `by` bends the way to that stop: the camera has to pass between the boxes on the counter and under the awning.
const ROUTES = {
  wide: [
    { at: [-6.9, 2.2, 12.0], to: [-2.2, 2.55, 0], lens: 34 },
    { at: [0.3, 1.95, 2.4], to: [0, 2.15, -1.52], lens: 66, side: 0.9, by: { x: 0, y: 1.8, z: 1.8 } },
    { at: [1.5, 2.7, 6.6], to: [0, 1.75, 1.1], lens: 45, side: -1.5, by: { x: 0.6, y: 1.55, z: 1.8 } },
    { at: [1.8, 4.6, 12.0], to: [0, 3.1, 0.4], lens: 39, side: 1 },
  ],
  tall: [
    { at: [-5.0, 3.0, 16.5], to: [-0.1, 5.6, 0], lens: 41 },
    { at: [-1.75, 1.74, 0.9], to: [-1.75, 1.75, -1.52], lens: 72, by: { x: -2.4, y: 1.5, z: 0.9, ty: 1.9 } },
    { at: [-0.2, 3.3, 11.5], to: [-0.4, 0.5, 1.1], lens: 56, by: { x: 0.6, y: 1.8, z: 0.5, ty: 2.1 } },
    { at: [-1.6, 4.4, 15.4], to: [0.4, 1.8, 0], lens: 53 },
  ],
};

export const STOPS = 4;

// The same two shapes as in style.css and in the picture's source.
export const TALL = '(max-width: 860px) and (min-height: 501px), (max-width: 860px) and (orientation: portrait)';
export const LOW = '(max-height: 500px) and (orientation: landscape)';

// How far the opening words push the shop aside, in parts of the screen. The picture and the live shop both use it, so one can take the other's place unseen.
export function room() {
  const words = document.querySelector('.stage + .act .say');
  const { clientWidth: w, clientHeight: h } = document.querySelector('.stage');
  const tall = matchMedia(TALL).matches;
  const low = matchMedia(LOW).matches;
  return {
    // On a tall screen the donut starts 52% down, and the sign just below. When the words need more room than that, the shop stands lower.
    down: tall ? Math.max(0, (words.offsetTop + words.offsetHeight) / h - 0.52) : 0,
    // On a sideways phone the shop starts left of the middle, by 17% of the height, and moves right in the same way.
    right: low ? Math.max(0, words.offsetLeft + words.offsetWidth + 12 - (w / 2 - 0.17 * h)) / w : 0,
  };
}

// Where the camera stands when the mouse is `mouse` away from the middle (-0.5 to 0.5). The farther the shop, the longer the step, so it turns by the same angle.
export function sway(view, mouse) {
  const far = Math.hypot(view.x - view.tx, view.y - view.ty, view.z - view.tz);
  return { x: view.x + mouse.x * far * 0.1, y: view.y - mouse.y * far * 0.05, z: view.z };
}

// Where the camera is after `progress` stops: 0 is the first stop, 1.5 is halfway from the second to the third.
export function cameraAt(shape, progress) {
  const route = ROUTES[shape];
  const leg = Math.min(STOPS - 2, Math.max(0, Math.floor(progress)));
  const t = (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, progress - leg)))) / 2;
  const a = flatten(route[leg]);
  const b = flatten(route[leg + 1]);
  const { by } = route[leg + 1];
  const view = {};
  for (const k of Object.keys(a)) view[k] = by?.[k] === undefined ? a[k] + (b[k] - a[k]) * t : a[k] * (1 - t) ** 2 + 2 * t * (1 - t) * by[k] + b[k] * t * t;
  return view;
}
