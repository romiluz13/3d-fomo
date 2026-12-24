// Reads the packed model the way the page does, without a browser.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let THREE, shop;
before(async () => {
  globalThis.self ??= globalThis;
  THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const file = readFileSync(new URL('../site/shop/shop.glb', import.meta.url));
  shop = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')).scene;
});

test('every part the page moves is in the model', () => {
  for (const name of ['board_1', 'board_2', 'board_3', 'chalk', 'steam', 'dish_1', 'dish_2', 'dish_3', 'donut', 'paw', 'lantern_0', 'lantern_1', 'bulbs_0', 'bulbs_1', 'bulbs_2'])
    assert.ok(shop.getObjectByName(name), name);
});

test('the model reads the whole light picture, not a corner of it', () => {
  let far = 0;
  shop.traverse((o) => {
    const uv = o.geometry?.attributes.uv;
    for (let i = 0; i < (uv?.count ?? 0); i++) far = Math.max(far, uv.getX(i), uv.getY(i));
  });
  assert.ok(far > 0.9 && far <= 1.001, `the picture is read up to ${far}`);
});

for (const file of ['site/src/shop.js', 'combos/box-blender-three-gsap/src/main.js'])
  test(`the shader line ${file} removes exists in this three.js`, () => {
    const lines = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').match(/(?<=')[^'\n]*getIBLIrradiance[^'\n]*(?=')/g);
    assert.equal(lines?.length, 1);
    assert.ok(THREE.ShaderChunk.lights_fragment_maps.split('\n').some((l) => l.trim() === lines[0]), lines[0]);
  });

for (const shape of ['wide', 'tall'])
  test(`the camera never touches anything on its way through the shop (${shape})`, async () => {
    const { cameraAt, sway, STOPS } = await import('../site/src/path.js');
    shop.updateMatrixWorld(true);
    const faces = [];
    shop.traverse((o) => {
      if (!o.isMesh) return;
      const { position } = o.geometry.attributes;
      const point = (i) => new THREE.Vector3().fromBufferAttribute(position, o.geometry.index.getX(i)).applyMatrix4(o.matrixWorld);
      for (let i = 0; i < o.geometry.index.count; i += 3) {
        const f = new THREE.Triangle(point(i), point(i + 1), point(i + 2));
        f.mid = f.getMidpoint(new THREE.Vector3());
        f.reach = Math.max(f.mid.distanceTo(f.a), f.mid.distanceTo(f.b), f.mid.distanceTo(f.c));
        faces.push(f);
      }
    });
    const hit = new THREE.Vector3();
    const eye = new THREE.Vector3();
    let least = { gap: Infinity };
    for (let p = 0; p <= STOPS - 1; p += 0.05) {
      const view = cameraAt(shape, p);
      // The view follows the mouse, so its four corners count too. A phone has no mouse.
      const mouse = shape === 'wide' ? [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] : [[0, 0]];
      for (const [mx, my] of mouse) {
        const { x, y, z } = sway(view, { x: mx, y: my });
        eye.set(x, y, z);
        for (const f of faces) {
          // Too far away to be the nearest, so the exact and slow measure can wait.
          if (f.mid.distanceTo(eye) - f.reach >= least.gap) continue;
          const gap = f.closestPointToPoint(eye, hit).distanceTo(eye);
          if (gap < least.gap) least = { gap, p: p.toFixed(2), eye: [x, y, z].map((n) => n.toFixed(2)), hit: hit.toArray().map((n) => n.toFixed(2)) };
        }
      }
    }
    assert.ok(least.gap >= 0.25, JSON.stringify(least));
  });
