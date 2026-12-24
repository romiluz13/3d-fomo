import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { cameraAt, LOW, room, STOPS, sway, TALL } from './path.js';

gsap.registerPlugin(ScrollTrigger);

const LIGHT = 6 * Math.PI;
const IBL_DIFFUSE = 'irradiance += getIBLIrradiance( geometryNormal );';

function studio(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color('#2a1238');
  const strip = (color, power, x, y, z, w, h) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  strip('#ffd7a0', 7, 0, 8, 3, 9, 1.4);
  strip('#9db4ff', 4, -8, 4, 5, 2, 7);
  strip('#ff7fb0', 4, 8, 3, -3, 2, 7);
  strip('#fff2d8', 2.5, 1, 1.5, 9, 5, 2);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(s, 0.03);
  pmrem.dispose();
  return texture;
}

function board(draw, w, h, glow) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * 640);
  c.height = Math.round(h * 640);
  draw(c.getContext('2d'), c.width, c.height);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const ink = new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setScalar(glow), toneMapped: false });
  ink.onBeforeCompile = (sh) => line(sh)('color_fragment', 'if (high > peel) discard;');
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), ink);
}

function menuBoard({ title, lines, paper, ink }) {
  return (g, w, h) => {
    g.fillStyle = paper;
    g.fillRect(0, 0, w, h);
    g.fillStyle = ink;
    g.textBaseline = 'alphabetic';
    g.font = '400 82px "Bowlby One"';
    g.fillText(title, 52, 122, w - 104);
    g.font = '750 53px "Hanken Grotesk"';
    lines.forEach(([a, b], i) => {
      const y = 212 + i * 79;
      g.textAlign = 'left';
      g.fillText(a, 54, y);
      g.textAlign = 'right';
      g.fillText(b, w - 54, y);
      const from = 54 + (g.textAlign = 'left', g.measureText(a).width) + 16;
      const to = w - 54 - g.measureText(b).width - 16;
      for (let x = from; x < to; x += 15) g.fillRect(x, y - 5, 5, 5);
    });
    g.textAlign = 'left';
  };
}

// Everything above the line `peel` is bare clay, so the paint comes off from the top down.
const TOP = 5.75;
const GROUND = -0.6;
const peel = { value: TOP };
function line(sh) {
  sh.uniforms.peel = peel;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float high;').replace('#include <project_vertex>', '#include <project_vertex>\nhigh = (modelMatrix * vec4(transformed, 1.0)).y;');
  const at = (chunk, line) => (sh.fragmentShader = sh.fragmentShader.replace(`#include <${chunk}>`, `#include <${chunk}>\n${line}`));
  at('common', 'uniform float peel; varying float high;');
  return at;
}
function clay(sh) {
  const at = line(sh);
  at('color_fragment', 'float bare = step(peel, high); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.5, 0.45), bare);');
  at('roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor, 0.95, bare);');
  at('metalnessmap_fragment', 'metalnessFactor *= 1.0 - bare;');
  // The light picture is black on metal, which has no colour of its own to light.
  at('emissivemap_fragment', 'totalEmissiveRadiance = mix(totalEmissiveRadiance, totalEmissiveRadiance * 0.2 + step(0.5, metalness) * vec3(0.17, 0.12, 0.19) * (0.65 + 0.35 * normal.y), bare);');
}

// The host does not compress 3D models, so the build did, and the page unpacks.
const model = async (url) => {
  const packed = await fetch(url);
  if (!packed.ok) throw new Error(`${url} answered ${packed.status}`);
  return new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
};

export async function openShop({ canvas, facts, onReady, onLost, onLook }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  let lost = false;
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    onLost();
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;

  const [gltf, light] = await Promise.all([
    model('shop.bin').then((glb) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glb, '')),
    new THREE.TextureLoader().loadAsync('light.webp'),
    document.fonts.load('400 40px "Bowlby One"'),
    document.fonts.load('750 40px "Hanken Grotesk"'),
  ]);
  light.flipY = false;
  light.colorSpace = THREE.SRGBColorSpace;
  light.channel = 0;
  light.anisotropy = 4;

  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  const shop = gltf.scene;
  scene.add(shop);
  const part = (name) => shop.getObjectByName(name);
  // Packing puts the mesh in a child of the named part.
  const bulbs = [0, 1, 2].map((i) => {
    let own;
    part(`bulbs_${i}`).traverse((o) => o.isMesh && (own = o.material = o.material.clone()));
    return own;
  });
  const seen = new Set();
  shop.traverse((o) => {
    if (!o.isMesh || seen.has(o.material)) return;
    seen.add(o.material);
    const m = o.material;
    m.lightMap = light;
    m.lightMapIntensity = LIGHT;
    m.envMapIntensity = 0.55;
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace(IBL_DIFFUSE, ''));
      clay(sh);
    };
  });

  const boards = [
    { title: 'Combo No. 1', paper: '#fff1d6', ink: '#2b1230', lines: [['Blender', 'the shop'], ['Three.js', 'on screen'], ['GSAP', 'the walk in'], ['This page', facts.pageSize]] },
    { title: 'Most ordered', paper: '#e4342b', ink: '#fff6e0', lines: facts.top.slice(0, 4) },
    { title: 'On the wall', paper: '#ffc22e', ink: '#2b1230', lines: facts.labels },
  ];
  const signs = boards.map(menuBoard).map((draw) => board(draw, 1.52, 0.88, 0.96));
  signs.forEach((m, i) => part(`board_${i + 1}`).add(m));
  const chalk = board((g, w, h) => {
    g.fillStyle = '#23352f';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff6e0';
    g.textAlign = 'center';
    g.font = '400 82px "Bowlby One"';
    ['Today', 'fresh', 'cubes'].forEach((t, i) => g.fillText(t, w / 2, 150 + i * 105));
    g.font = '700 40px "Hanken Grotesk"';
    g.fillText('still default', w / 2, h - 62);
  }, 0.64, 0.82, 0.62);
  part('chalk').add(chalk);

  const puff = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,236,214,.55)');
    r.addColorStop(1, 'rgba(255,236,214,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const steam = Array.from({ length: 22 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false }));
    s.userData = { i, from: i < 10 ? part('steam') : part(`dish_${(i % 3) + 1}`), small: i >= 10 };
    scene.add(s);
    return s;
  });

  const street = canvas.closest('.street');
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 80);
  const view = { ...cameraAt('wide', 0), opening: 1 };
  let free = 0;
  let shape = {};
  let drop = 0;
  let push = 0;
  let spin = 0;
  const drift = { x: 0, y: 0 };
  const look = new THREE.Vector3();

  let time = 0;
  const v = new THREE.Vector3();
  const donut = part('donut');
  const roof = donut.position.y;
  function move(t) {
    donut.rotation.z = Math.sin(t * 0.7) * 0.1;
    donut.rotation.y = Math.sin(t * 0.6) * 0.4 + spin;
    donut.position.y = roof + Math.sin(t * 1.1) * 0.05 + Math.sin(Math.min(1, Math.max(0, spin / (2 * Math.PI))) * Math.PI) * 0.45;
    part('paw').rotation.x = 0.28 + Math.sin(t * 3.2) * 0.32;
    [0, 1].forEach((i) => (part(`lantern_${i}`).rotation.z = Math.sin(t * 0.9 + i * 2) * 0.12));
    bulbs.forEach((b, i) => (b.emissiveIntensity = Math.floor(t * 2.2) % 3 === i ? 5 : 1.1));
    for (const s of steam) {
      const { i, from, small } = s.userData;
      const k = (t * (small ? 0.32 : 0.16) + i * 0.137) % 1;
      from.getWorldPosition(v);
      s.position.set(v.x + Math.sin(i * 9 + t * 0.5) * (small ? 0.05 : 0.16) * (0.4 + k), v.y + (small ? 0.42 + k * 0.7 : k * 1.7), v.z + Math.cos(i * 7) * 0.05);
      s.scale.setScalar((small ? 0.12 : 0.3) + k * (small ? 0.24 : 0.8));
      s.material.opacity = Math.sin(k * Math.PI) * (small ? 0.4 : 0.75);
    }
  }

  function draw() {
    camera.position.copy(sway(view, drift));
    camera.fov = view.lens;
    const { width, height } = canvas;
    camera.setViewOffset(width, height, -(view.side * free + view.opening * push) * width, -view.opening * drop * height, width, height);
    camera.lookAt(look.set(view.tx, view.ty, view.tz));
    renderer.render(scene, camera);
  }

  function fit() {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const card = document.querySelector('.act.card .say');
    free = card ? (card.offsetWidth + card.offsetLeft) / 2 / w : 0;
    ({ down: drop, right: push } = room());
    draw();
  }

  const media = gsap.matchMedia();
  media.add({ wide: `(min-width: 861px), ${LOW}`, tall: TALL, low: LOW, calm: '(prefers-reduced-motion: reduce)' }, (ctx) => {
    shape = ctx.conditions;
    const go = (stop) => {
      Object.assign(view, cameraAt(shape.tall ? 'tall' : 'wide', stop), { opening: Math.max(0, 1 - stop) });
      // On a sideways phone every text stands on the left.
      if (shape.low) view.side = Math.min(1, Math.abs(view.side));
      street.classList.toggle('inside', stop > 0.15);
    };
    go(0);
    const acts = [...document.querySelectorAll('.act')];
    if (ctx.conditions.calm) {
      acts.forEach((el, i) => ScrollTrigger.create({ trigger: el, start: 'top 15%', end: 'bottom 15%', onToggle: (s) => s.isActive && (go(i), draw()) }));
    } else {
      const walk = { stop: 0 };
      gsap.to(walk, { stop: STOPS - 1, ease: 'none', onUpdate: () => go(walk.stop), scrollTrigger: { trigger: '.street', start: 'top top', end: 'bottom bottom', scrub: 0.7 } });
      // The cards stand still only if all of them fit, or a standing one would cover a moving one.
      const pin = () => {
        acts.forEach((el) => el.classList.add('pinned'));
        const fits = acts.map((el) => {
          const spot = el.firstElementChild;
          const { paddingTop, paddingBottom } = getComputedStyle(spot);
          return el.querySelector('.say').offsetHeight + parseFloat(paddingTop) + parseFloat(paddingBottom) <= spot.clientHeight;
        });
        const cards = fits.slice(1).every(Boolean);
        acts.forEach((el, i) => el.classList.toggle('pinned', cards && fits[i]));
      };
      pin();
      ScrollTrigger.addEventListener('refreshInit', pin);
      // Each text stands still while the camera is near its stop, and comes and goes whole and at once, so nobody can stop halfway. It leaves before the shop behind it does, so the boards are free to read. A text taller than the screen scrolls, and waits until its end has been on screen.
      acts.forEach((el, i) => {
        const text = el.querySelector('.say');
        const last = i === acts.length - 1;
        const pinned = () => el.classList.contains('pinned');
        const early = () => (i && pinned() ? -parseFloat(getComputedStyle(el).marginTop) : 0);
        const from = () => (pinned() ? 24 : Math.max(24, ((text.offsetTop + text.offsetHeight) / innerHeight) * 100 - 61));
        const show = ({ progress, start, end }, at = 0.25) => {
          const soon = progress === 0 && i > 0 && pinned();
          const gone = soon || (progress === 1 && !last);
          if (text.classList.contains('gone') === gone) return;
          text.style.setProperty('--way', scrollY < (start + end) / 2 ? 1 : -1);
          text.classList.toggle('gone', gone);
          gsap.to(text, { '--gone': gone ? 1 : 0, duration: at, ease: gone ? 'power2.in' : 'power2.out', overwrite: true });
        };
        ScrollTrigger.create({ trigger: el, start: () => `top+=${early()} ${i && pinned() ? (shape.tall && i === 1 ? 30 : 40) : 0}%`, end: () => (last ? 'bottom top' : `top+=${early()} -${from()}%`), onUpdate: (self) => show(self), onRefresh: (self) => show(self, 0) });
      });
      ctx.add(() => () => ScrollTrigger.removeEventListener('refreshInit', pin));
    }
    fit();
    return () => acts.forEach((el) => {
      const text = el.querySelector('.say');
      el.classList.remove('pinned');
      text.classList.remove('gone');
      text.style.removeProperty('--gone');
      text.style.removeProperty('--way');
    });
  });

  let running = false;
  let held = false;
  let last = 0;
  const frame = (now) => {
    if (!running || lost) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!held) time += dt;
    move(time);
    draw();
    requestAnimationFrame(frame);
  };
  let near = true;
  const wake = () => {
    const should = !lost && near && !document.hidden && !still.matches;
    if (should && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    } else if (!should) running = false;
  };
  new IntersectionObserver(([e]) => ((near = e.isIntersecting), wake())).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  still.addEventListener('change', wake);
  addEventListener('resize', fit);
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || still.matches || held) return;
    gsap.to(drift, { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5, duration: 0.9, overwrite: true });
  });

  const ray = new THREE.Raycaster();
  const ball = new THREE.Sphere();
  const onDonut = (e) => {
    ray.setFromCamera({ x: (e.offsetX / canvas.clientWidth) * 2 - 1, y: 1 - (e.offsetY / canvas.clientHeight) * 2 }, camera);
    return ray.ray.intersectsSphere(ball.set(donut.getWorldPosition(v), 0.95));
  };
  const turn = { by: 0 };
  const spinning = gsap.to(turn, { by: 2 * Math.PI, duration: 1.2, ease: 'back.out(1.4)', paused: true, onUpdate: () => (spin = turn.by) });
  canvas.addEventListener('pointermove', (e) => (canvas.style.cursor = running && onDonut(e) ? 'pointer' : ''));
  canvas.addEventListener('click', (e) => {
    if (running && !spinning.isActive() && onDonut(e)) spinning.restart();
  });

  if (lost) throw new Error('The browser took WebGL away while the shop was loading');
  move(0.6);
  fit();
  wake();
  onReady();
  const paintTo = (value, duration, more) => gsap.to(peel, { value, duration: still.matches ? 0 : duration, ease: 'power2.inOut', overwrite: true, onUpdate: () => running || draw(), ...more });
  // Once, at the door: the paint comes off and goes back on, so everyone sees that this is no video. Whatever the visitor does first ends it.
  const touch = ['pointerdown', 'wheel', 'keydown', 'touchstart', 'scroll'];
  const enough = () => {
    touch.forEach((what) => removeEventListener(what, enough));
    onLook('paint');
    paintTo(TOP, 0.3);
  };
  if (running && scrollY < 40) {
    touch.forEach((what) => addEventListener(what, enough, { passive: true }));
    paintTo(GROUND, 0.7, { delay: 0.7, onStart: () => onLook('clay'), onComplete: () => paintTo(TOP, 0.8, { delay: 0.6, onStart: () => onLook('paint'), onComplete: () => touch.forEach((what) => removeEventListener(what, enough)) }) });
  }
  function wear(what) {
    touch.forEach((t) => removeEventListener(t, enough));
    [...signs, chalk].forEach((m) => (m.visible = what !== 'wires'));
    seen.forEach((m) => (m.wireframe = what === 'wires'));
    if (what === 'wires') {
      gsap.killTweensOf(peel);
      peel.value = TOP;
    }
    paintTo(what === 'clay' ? GROUND : TOP, 0.9);
    if (!running) draw();
  }
  return { hold: (on) => (held = on), wear, renderer };
}
