import * as THREE from 'three';

function panel(scene, colour, strength, at, width, height) {
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  material.color.set(colour).multiplyScalar(strength);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(...at);
  mesh.lookAt(0, 0, 0);
  scene.add(mesh);
}

// The night stall as the box sees it: one warm lamp, a pink fill, an orange rim.
export function environment(renderer) {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: '#86707c', side: THREE.BackSide })));
  panel(room, '#ffe2b8', 7, [4, 7, 4], 5, 5);
  panel(room, '#ffe9ee', 1.5, [-7, 2, 3], 5, 6);
  panel(room, '#ff9a55', 3.5, [-4, 4, -6], 3, 3);
  panel(room, '#fffaf2', 1.7, [0, 3, 8], 8, 3);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(room, 0.03).texture;
  pmrem.dispose();
  return texture;
}

function glow(inner) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, inner);
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function lanterns(camera) {
  const group = new THREE.Group();
  const halo = glow('rgba(255,180,90,0.5)');
  const bulb = new THREE.SphereGeometry(0.085, 20, 14);
  const points = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const at = new THREE.Vector3(-3.3 + 6.6 * t, 2.05 - 0.42 * Math.sin(Math.PI * t * 2) ** 2, -10);
    at.applyMatrix4(camera.matrixWorld);
    points.push(at);
    const colour = ['#ffd27a', '#ff8a5c', '#fff1c9'][i % 3];
    const light = new THREE.Mesh(bulb, new THREE.MeshBasicMaterial({ color: colour, toneMapped: false }));
    light.position.copy(at);
    light.scale.setScalar(1.15);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, depthWrite: false, blending: THREE.AdditiveBlending }));
    sprite.position.copy(at);
    sprite.scale.setScalar(0.85);
    group.add(light, sprite);
  }
  const cord = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 120, 0.012, 6);
  group.add(new THREE.Mesh(cord, new THREE.MeshBasicMaterial({ color: '#1c0920' })));
  return group;
}

export function blob(width, depth) {
  const material = new THREE.MeshBasicMaterial({ map: glow('rgba(10,20,24,0.62)'), transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export function steam() {
  const uniforms = { time: { value: 0 }, amount: { value: 0 } };
  const group = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(0.55, 1.7, 16, 48);
  geometry.translate(0, 0.85, 0);
  [[-0.45, -0.15, 0], [0.05, -0.35, 2.1], [0.45, -0.05, 4.2], [-0.1, 0.2, 5.6]].forEach(([x, z, seed]) => {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, seed: { value: seed } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        uniform float time, seed;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.x += sin(uv.y * 7.0 - time * 1.7 + seed) * 0.16 * uv.y;
          p.x *= 0.55 + uv.y * 0.9;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform float time, seed, amount;
        varying vec2 vUv;
        void main() {
          float across = 1.0 - abs(vUv.x - 0.5 - 0.18 * sin(vUv.y * 11.0 - time * 2.3 + seed)) * 2.6;
          float along = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
          float puff = 0.65 + 0.35 * sin(vUv.y * 9.0 - time * 3.0 + seed * 3.0);
          float alpha = smoothstep(0.0, 0.9, across) * along * puff * amount * 0.42;
          gl_FragColor = vec4(1.0, 0.96, 0.9, alpha);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, 1.34, z);
    mesh.renderOrder = 2;
    group.add(mesh);
  });
  return { group, uniforms };
}
