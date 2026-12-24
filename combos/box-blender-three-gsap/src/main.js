import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { gsap } from 'gsap';
import { stage, setPressed } from './stage.js';
import { environment, lanterns, blob, steam } from './scenery.js';

const deg = THREE.MathUtils.degToRad;

stage(async (button, canvas) => {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#3A1440');
  scene.environment = environment(renderer);

  const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 60);
  const target = new THREE.Vector3(0, 1.17, 0);
  const home = new THREE.Spherical().setFromVector3(new THREE.Vector3(2.7, 3.9, 6.7));
  const look = { x: 0, y: 0, toX: 0, toY: 0 };
  const place = (distance) => {
    camera.position.setFromSphericalCoords(distance, home.phi + look.y * 0.07, home.theta - look.x * 0.16).add(target);
    camera.lookAt(target);
  };
  let distance = home.radius;

  const [gltf, light] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('./box.glb'), new THREE.TextureLoader().loadAsync('./light.webp')]);
  light.flipY = false;
  light.colorSpace = THREE.SRGBColorSpace;
  const model = gltf.scene;
  scene.add(model);
  const node = (name) => model.getObjectByName(name);

  // The counter takes its diffuse light from the Cycles bake and only reflections from the environment.
  node('counter').traverse((o) => {
    if (!o.isMesh) return;
    // the flaps share the counter's cream, and must keep their own light
    o.material = o.material.clone();
    o.material.lightMap = light;
    o.material.lightMapIntensity = 2 * Math.PI;
    o.material.envMapIntensity = 0.7;
    o.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_maps>',
        THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', ''),
      );
    };
  });

  for (const name of ['food', 'lift']) {
    node(name).traverse((o) => {
      if (o.material?.name === 'noodle') o.material.emissive.set('#3a2200');
    });
  }

  const flaps = Object.fromEntries(['front', 'back', 'left', 'right'].map((n) => [n, node(`flap_${n}`)]));
  flaps.front.rotation.x = flaps.back.rotation.x = deg(-78);
  flaps.left.rotation.x = flaps.right.rotation.x = deg(-90);

  const chopsticks = node('chopsticks');
  const lift = node('lift');
  const restShadow = blob(2.3, 0.42);
  restShadow.position.set(0.75, 0.005, 1.23);
  scene.add(restShadow);

  camera.position.setFromSpherical(home).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  scene.add(lanterns(camera));
  const mist = steam();
  scene.add(mist.group);

  const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const resting = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2 - 0.055).multiply(roll);
  const raised = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.79, 0.53, 0.3).normalize());
  const pinch = { x: -0.15, y: 0.175, z: 1.23, turn: 0, hold: 0 };

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power2.inOut' } });
  tl.to(model.scale, { x: 1.015, z: 1.015, y: 0.975, duration: 0.12, yoyo: true, repeat: 1 }, 0)
    .to(node('handle').rotation, { x: deg(-105), duration: 0.45 }, 0.05)
    .to(flaps.front.rotation, { x: deg(94), duration: 0.6, ease: 'back.out(1.2)', easeReverse: true }, 0.24)
    .to(flaps.back.rotation, { x: deg(34), duration: 0.6, ease: 'back.out(1.5)', easeReverse: true }, 0.3)
    .to([flaps.left.rotation, flaps.right.rotation], { x: deg(104), duration: 0.55, ease: 'back.out(1.5)', easeReverse: true, stagger: 0.06 }, 0.46)
    .to(mist.uniforms.amount, { value: 1, duration: 1.1, ease: 'sine.in' }, 0.6)
    .to(pinch, { x: -0.5, y: 2.0, z: 2.05, turn: 0.55, duration: 0.42, ease: 'power2.in' }, 0.62)
    .to(pinch, { x: 0, y: 2.3, z: 0.08, turn: 1, duration: 0.36, ease: 'power1.out' }, 1.04)
    .to(pinch, { y: 1.36, duration: 0.3, ease: 'power2.in' }, 1.42)
    .set(pinch, { hold: 1 }, 1.74)
    .to(pinch, { y: 2.16, x: 0.05, z: 0.12, duration: 0.85, ease: 'back.out(1.1)' }, 1.78);

  let open = false;
  button.addEventListener('click', () => {
    open = !open;
    setPressed(button, open);
    if (still.matches) tl.pause().progress(open ? 1 : 0);
    else if (open) tl.timeScale(1).play();
    else tl.timeScale(1.7).reverse();
  });
  button.addEventListener('pointermove', (e) => {
    look.toX = (e.clientX / innerWidth) * 2 - 1;
    look.toY = (e.clientY / innerHeight) * 2 - 1;
  });
  button.addEventListener('pointerleave', () => (look.toX = look.toY = 0));

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    distance = home.radius * Math.max(1, 0.86 / camera.aspect);
  };
  addEventListener('resize', resize);
  resize();

  let clock = 0;
  let last = performance.now();
  window.__frames = 0;
  const frame = () => {
    const now = performance.now();
    const step = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!still.matches) {
      clock += step;
      look.x += (look.toX - look.x) * Math.min(1, step * 6);
      look.y += (look.toY - look.y) * Math.min(1, step * 6);
    }
    place(distance);
    const hover = open && !still.matches && tl.progress() === 1 ? Math.sin(clock * 2.2) * 0.04 : 0;
    chopsticks.position.set(pinch.x, pinch.y + hover, pinch.z);
    chopsticks.quaternion.slerpQuaternions(resting, raised, pinch.turn);
    lift.visible = pinch.hold > 0.5;
    lift.position.copy(chopsticks.position);
    lift.scale.set(1, Math.max(0.05, chopsticks.position.y - 1.16), 1);
    lift.rotation.z = hover * 0.5;
    restShadow.material.opacity = Math.max(0, 1 - pinch.turn * 2.2);
    mist.uniforms.time.value = still.matches ? 1.3 : clock;
    mist.group.children.forEach((m) => (m.rotation.y = home.theta - look.x * 0.16));
    renderer.render(scene, camera);
    window.__frames++;
    button.dataset.ready = '';
  };

  const run = () => {
    const hidden = document.hidden;
    renderer.setAnimationLoop(hidden ? null : frame);
    gsap.globalTimeline.paused(hidden);
    last = performance.now();
  };
  document.addEventListener('visibilitychange', run);
  run();
  if (location.hash === '#open') {
    button.focus();
    setTimeout(() => button.click(), 150);
  }
});
