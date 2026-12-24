import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const H = 1.32;
export const WB = 0.7;
export const WT = 0.94;
export const DB = 0.58;
export const DT = 0.78;

export function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function extrude(shape, depth, bevel) {
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 10 });
}

export function trapezoid(bottom, top, height, depth = 0.04, bevel = 0.016) {
  const shape = new THREE.Shape();
  shape.moveTo(-bottom, 0);
  shape.lineTo(bottom, 0);
  shape.lineTo(top, height);
  shape.lineTo(-top, height);
  shape.closePath();
  return extrude(shape, depth, bevel);
}

export function flapShape(base, tip, length, depth) {
  const r = 0.17;
  const shape = new THREE.Shape();
  shape.moveTo(-base, 0);
  shape.lineTo(base, 0);
  shape.lineTo(tip, length - r);
  shape.quadraticCurveTo(tip, length, tip - r, length);
  shape.lineTo(-tip + r, length);
  shape.quadraticCurveTo(-tip, length, -tip, length - r);
  shape.closePath();
  return extrude(shape, depth, Math.min(0.01, depth / 2.5));
}

export function tube(points, radius, segments = 40, sides = 7) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, radius, sides);
}

export function nest() {
  const random = seeded(23);
  const strands = [];
  for (let i = 0; i < 80; i++) {
    const start = random() * Math.PI * 2;
    const cx = (random() - 0.5) * 1.05;
    const cz = (random() - 0.5) * 0.8;
    const radius = 0.13 + random() * 0.22;
    const sweep = 2.8 + random() * 2.6;
    const lift = random() * 0.09 - 0.06;
    const points = [];
    for (let k = 0; k <= 8; k++) {
      const a = start + (sweep * k) / 8;
      const x = THREE.MathUtils.clamp(cx + Math.cos(a) * radius * (1 + 0.2 * Math.sin(k * 2.2)), -0.78, 0.78);
      const z = THREE.MathUtils.clamp(cz + Math.sin(a) * radius * 0.8, -0.62, 0.62);
      const dome = 1.07 + 0.2 * Math.max(0, 1 - (x / 0.84) ** 2 - (z / 0.68) ** 2);
      points.push([x, dome + lift + 0.028 * Math.sin(k * 1.9 + start), z]);
    }
    strands.push(tube(points, 0.031, 30, 7));
  }
  const bed = new THREE.BoxGeometry(1.64, 0.14, 1.32).translate(0, 0.98, 0);
  return mergeGeometries([...strands, bed]);
}

// Our own drawing, painted at run time: a noodle swirl, two sticks, three wisps.
export function drawing() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.strokeStyle = g.fillStyle = '#FFF6E0';
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 20;
  g.beginPath();
  for (let a = 0; a < Math.PI * 6.6; a += 0.1) {
    const r = 18 + a * 6.2;
    g.lineTo(256 + Math.cos(a) * r, 318 + Math.sin(a) * r * 0.82);
  }
  g.stroke();
  g.lineWidth = 17;
  for (const [x0, y0, x1, y1] of [[268, 300, 448, 62], [230, 286, 372, 40]]) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
  g.lineWidth = 14;
  for (const x of [92, 160]) {
    g.beginPath();
    g.moveTo(x, 182);
    g.bezierCurveTo(x - 38, 145, x + 38, 115, x, 72);
    g.stroke();
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
