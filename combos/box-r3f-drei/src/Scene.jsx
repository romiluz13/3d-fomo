import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { Spring } from './spring.js';
import { H, WB, WT, DB, DT, trapezoid, flapShape, tube, nest, drawing, seeded } from './shapes.js';

const C = { tomato: '#E4342B', cream: '#FFF6E0', teal: '#1F8A83', mustard: '#FFC22E', aubergine: '#2B1230', brass: '#E0B264' };
const deg = THREE.MathUtils.degToRad;
const slant = Math.atan((DT - DB) / H);
const sideSlant = Math.atan((WT - WB) / H);

const Gloss = ({ color, rough = 0.25, ...rest }) => <meshPhysicalMaterial color={color} roughness={rough} clearcoat={0.6} clearcoatRoughness={0.2} {...rest} />;

function Wall({ rotation, out, bottom, top, lean, face }) {
  const outer = useMemo(() => trapezoid(bottom, top, H / Math.cos(lean), 0.04), [bottom, top, lean]);
  const liner = useMemo(() => trapezoid(bottom - 0.04, top - 0.04, H / Math.cos(lean), 0.01, 0.004), [bottom, top, lean]);
  return (
    <group rotation-y={rotation}>
      <group position={[0, 0, out]} rotation-x={lean}>
        <mesh geometry={outer} position-z={-0.04} castShadow receiveShadow>
          <Gloss color={C.tomato} />
        </mesh>
        <mesh geometry={liner} position-z={-0.056} receiveShadow>
          <meshStandardMaterial color={C.cream} roughness={0.7} />
        </mesh>
        {face && (
          <mesh position={[0, 0.6, 0.022]}>
            <planeGeometry args={[0.98, 0.98]} />
            <meshStandardMaterial map={face} transparent roughness={0.4} polygonOffset polygonOffsetFactor={-2} />
          </mesh>
        )}
      </group>
    </group>
  );
}

function Flap({ flap, rotation, position, base, tip, length }) {
  const outer = useMemo(() => flapShape(base, tip, length, 0.022), [base, tip, length]);
  const liner = useMemo(() => flapShape(base - 0.035, tip - 0.035, length - 0.035, 0.008), [base, tip, length]);
  return (
    <group position={position} rotation-y={rotation}>
      <group ref={flap}>
        <mesh geometry={outer} castShadow receiveShadow>
          <Gloss color={C.tomato} />
        </mesh>
        <mesh geometry={liner} position-z={-0.011} receiveShadow>
          <meshStandardMaterial color={C.cream} roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

function Handle({ hinge }) {
  const x = WB + (WT - WB) * 0.78 + 0.05;
  const wire = useMemo(() => {
    const half = [[x, 0, 0], [1.05, 0.42, 0], [0.86, 0.8, 0], [0.45, 1.02, 0], [0, 1.08, 0]];
    return tube([...half, ...half.slice(0, -1).reverse().map(([a, b, c]) => [-a, b, c])], 0.028, 90, 10);
  }, [x]);
  return (
    <group position-y={H * 0.78}>
      <group ref={hinge}>
        <mesh geometry={wire} castShadow>
          <meshStandardMaterial color={C.brass} metalness={1} roughness={0.25} />
        </mesh>
        <RoundedBox args={[0.5, 0.11, 0.11]} radius={0.05} position={[0, 1.08, 0]} castShadow>
          <Gloss color={C.mustard} />
        </RoundedBox>
      </group>
      {[-1, 1].map((s) => (
        <mesh key={s} position-x={s * (x - 0.02)} rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.085, 0.085, 0.07, 24]} />
          <meshStandardMaterial color={C.brass} metalness={1} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

function Shrimp(props) {
  return (
    <group {...props}>
      {Array.from({ length: 11 }, (_, i) => {
        const a = (i / 10) * 4.2 - 0.6;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19]} scale={0.105 - i * 0.0055} castShadow>
            <sphereGeometry args={[1, 18, 14]} />
            <Gloss color={i % 3 === 2 ? '#FFE3CF' : '#FF7A45'} />
          </mesh>
        );
      })}
      {[-0.5, 0.1].map((turn) => (
        <mesh key={turn} position={[Math.cos(3.9) * 0.2 - 0.03, 0.01, Math.sin(3.9) * 0.2 - 0.03]} rotation={[0, turn, 0]} scale={[0.1, 0.022, 0.048]} castShadow>
          <sphereGeometry args={[1, 16, 10]} />
          <Gloss color="#E8452C" />
        </mesh>
      ))}
    </group>
  );
}

function Food() {
  const noodles = useMemo(nest, []);
  const scallions = useMemo(() => {
    const random = seeded(5);
    return Array.from({ length: 20 }, () => ({
      position: [-0.05 + random() * 0.65, 1.3 + random() * 0.035, -0.3 + random() * 0.66],
      rotation: [random() - 0.5, random() * 3, random() - 0.5],
    }));
  }, []);
  return (
    <>
      <mesh geometry={noodles} receiveShadow castShadow>
        <Gloss color={C.mustard} rough={0.38} />
      </mesh>
      <Shrimp position={[-0.4, 1.34, 0.18]} rotation={[0.25, 0.4, 0]} />
      <Shrimp position={[0.34, 1.32, -0.24]} rotation={[0.1, 2.6, -0.15]} />
      {scallions.map((s, i) => (
        <mesh key={i} {...s}>
          <torusGeometry args={[0.038, 0.017, 8, 14]} />
          <meshStandardMaterial color="#4CAF50" roughness={0.45} />
        </mesh>
      ))}
    </>
  );
}

const Stick = ({ side }) => (
  <group rotation-z={-side * 0.052} position-x={side * 0.035}>
    <mesh position-y={0.86} castShadow>
      <cylinderGeometry args={[0.052, 0.022, 1.85, 18]} />
      <Gloss color={C.aubergine} rough={0.18} />
    </mesh>
    <mesh position-y={1.79} castShadow>
      <sphereGeometry args={[0.052, 18, 12]} />
      <Gloss color={C.mustard} />
    </mesh>
    {[1.5, 1.57].map((y) => (
      <mesh key={y} position-y={y}>
        <cylinderGeometry args={[0.053, 0.052, 0.03, 18]} />
        <Gloss color={C.cream} />
      </mesh>
    ))}
  </group>
);

const STRANDS = 9;

function Steam({ group }) {
  const uniforms = useMemo(() => ({ time: { value: 0 }, amount: { value: 0 } }), []);
  const puffs = useMemo(() => Array.from({ length: 18 }, (_, i) => ({ at: i / 18, x: ((i * 7) % 11) / 11 - 0.5, z: ((i * 5) % 9) / 9 - 0.6 })), []);
  const sprite = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const fade = g.createRadialGradient(64, 64, 6, 64, 64, 64);
    fade.addColorStop(0, 'rgba(255,248,235,0.9)');
    fade.addColorStop(1, 'rgba(255,248,235,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  group.current ??= { uniforms, puffs };
  return (
    <group ref={(node) => node && (group.current.node = node)}>
      {puffs.map((p, i) => (
        <sprite key={i}>
          <spriteMaterial map={sprite} transparent depthWrite={false} opacity={0} />
        </sprite>
      ))}
    </group>
  );
}

function Lantern() {
  return (
    <group position={[-1.62, 2.78, -1.1]}>
      <mesh scale={[1, 0.82, 1]}>
        <sphereGeometry args={[0.46, 40, 28]} />
        <meshStandardMaterial color="#FF7A2F" emissive="#FF6A1F" emissiveIntensity={0.85} roughness={0.6} />
      </mesh>
      {[-0.26, -0.13, 0, 0.13, 0.26].map((y) => (
        <mesh key={y} position-y={y} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.462 * Math.sqrt(1 - (y / 0.378) ** 2), 0.008, 8, 48]} />
          <meshStandardMaterial color="#C8421F" />
        </mesh>
      ))}
      {[0.4, -0.4].map((y) => (
        <mesh key={y} position-y={y}>
          <cylinderGeometry args={[0.2, 0.2, 0.09, 28]} />
          <Gloss color={C.aubergine} />
        </mesh>
      ))}
      <mesh position-y={1.4}>
        <cylinderGeometry args={[0.012, 0.012, 2, 8]} />
        <meshBasicMaterial color="#1c0920" />
      </mesh>
      <mesh position-y={-0.62}>
        <cylinderGeometry args={[0.02, 0.07, 0.34, 12]} />
        <meshStandardMaterial color={C.mustard} />
      </mesh>
      <pointLight color="#FFA24D" intensity={7} distance={8} />
    </group>
  );
}

// A round stall counter laid with small hexagonal tiles.
function Counter() {
  const tiles = useRef();
  const spots = useMemo(() => {
    const list = [];
    const size = 0.17;
    for (let q = -14; q <= 14; q++)
      for (let r = -14; r <= 14; r++) {
        const x = size * 1.5 * q;
        const z = size * Math.sqrt(3) * (r + q / 2);
        if (Math.hypot(x, z) < 2.17) list.push([x, z]);
      }
    return list;
  }, []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const tone = new THREE.Color();
    const random = seeded(9);
    spots.forEach(([x, z], i) => {
      tiles.current.setMatrixAt(i, m.makeTranslation(x, -0.03, z));
      const ring = Math.hypot(x, z) > 1.9;
      tiles.current.setColorAt(i, tone.set(ring ? C.cream : C.teal).multiplyScalar(1.05 + random() * 0.35));
    });
    tiles.current.instanceMatrix.needsUpdate = true;
    tiles.current.instanceColor.needsUpdate = true;
  }, [spots]);
  const rim = useMemo(() => [[0, -0.46], [2.1, -0.46], [2.3, -0.38], [2.36, -0.2], [2.36, -0.03], [2.3, 0.015], [2.25, -0.03], [0, -0.05]].map(([x, y]) => new THREE.Vector2(x, y)), []);
  return (
    <>
      <mesh receiveShadow>
        <latheGeometry args={[rim, 96]} />
        <Gloss color="#9C2F3C" rough={0.3} />
      </mesh>
      <mesh position-y={-0.2} rotation-x={Math.PI / 2}>
        <torusGeometry args={[2.365, 0.028, 10, 128]} />
        <meshStandardMaterial color={C.brass} metalness={1} roughness={0.3} />
      </mesh>
      <instancedMesh ref={tiles} args={[null, null, spots.length]} receiveShadow>
        <cylinderGeometry args={[0.158, 0.168, 0.06, 6, 1, false, Math.PI / 6]} />
        <meshPhysicalMaterial roughness={0.2} clearcoat={0.8} />
      </instancedMesh>
    </>
  );
}

export function Scene({ open, reduced, spin }) {
  const face = useMemo(drawing, []);
  const turntable = useRef();
  const box = useRef();
  const flaps = [useRef(), useRef(), useRef(), useRef()];
  const handle = useRef();
  const sticks = useRef();
  const strands = useRef();
  const steam = useRef();
  const state = useRef(null);
  const { camera, size, gl } = useThree();

  state.current ??= {
    since: 10,
    was: open,
    clock: 0,
    flap: [new Spring(deg(-78), 150, 11), new Spring(deg(-78), 150, 11), new Spring(deg(-90), 190, 12), new Spring(deg(-90), 190, 12)],
    handle: new Spring(0, 90, 11),
    pos: [new Spring(-1.15, 90, 14), new Spring(0.08, 90, 13), new Spring(1.32, 90, 14)],
    turn: new Spring(0, 90, 15),
    squash: new Spring(0, 320, 9),
    sway: new Spring(0, 80, 5),
    belly: [new Spring(0, 60, 4), new Spring(0, 60, 4)],
    velocity: 0,
    orient: {
      resting: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2 - 0.02)),
      raised: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.72, 0.64, 0.26).normalize()),
    },
  };

  useLayoutEffect(() => {
    const aspect = size.width / size.height;
    const distance = 8.6 * Math.max(1, 0.98 / aspect);
    camera.position.set(0, 0.46, 0.89).normalize().multiplyScalar(distance).add(new THREE.Vector3(0, 1.08, 0));
    camera.lookAt(0, 1.08, 0);
    camera.updateProjectionMatrix();
  }, [camera, size]);

  useFrame((_, delta) => {
    const s = state.current;
    const dt = Math.min(delta, 0.05);
    const snap = reduced;
    if (s.was !== open) {
      s.was = open;
      s.since = 0;
      if (!snap) s.squash.v = open ? -1.6 : -1;
    } else s.since += dt;
    if (!snap) s.clock += dt;
    const t = snap ? 10 : s.since;

    const angle = turntable.current.rotation.y;
    const before = s.velocity;
    if (spin.current.dragging) {
      const next = angle + spin.current.move;
      s.velocity = dt ? spin.current.move / dt : 0;
      turntable.current.rotation.y = next;
    } else {
      s.velocity = snap ? 0 : s.velocity * Math.exp(-2.6 * dt) + spin.current.kick;
      turntable.current.rotation.y = angle + s.velocity * dt + (snap ? spin.current.kick * 0.2 : 0);
    }
    spin.current.move = spin.current.kick = 0;
    const jerk = THREE.MathUtils.clamp(s.velocity - before, -2, 2);
    if (!snap) {
      s.sway.v += jerk * 0.35;
      s.flap.forEach((f) => (f.v += Math.abs(jerk) * 0.5));
    }

    const flapsOut = open ? t > 0.05 : t < 0.42;
    const sidesOut = open ? t > 0.2 : t < 0.3;
    s.flap[0].target = deg(flapsOut ? 94 : -78);
    s.flap[1].target = deg(flapsOut ? 34 : -78);
    s.flap[2].target = s.flap[3].target = deg(sidesOut ? 104 : -90);
    s.handle.target = (open ? t >= 0 : t < 0.5) ? deg(-104) : 0;

    let pose = [-1.15, 0.08, 1.32];
    let turn = 0;
    let holding = false;
    if (open) {
      if (t > 0.3) [pose, turn] = [[-0.5, 2.1, 2.05], 0.6];
      if (t > 0.55) [pose, turn] = [[0, 2.45, 0.12], 1];
      if (t > 0.85) pose = [0, 1.3, 0.1];
      if (t > 1.2) [pose, holding] = [[0.04, 2.32, 0.18], true];
    }
    s.pos.forEach((p, i) => (p.target = pose[i]));
    s.turn.target = turn;

    s.flap.forEach((f, i) => (flaps[i].current.rotation.x = f.step(dt, snap)));
    handle.current.rotation.x = s.handle.step(dt, snap);
    const squash = s.squash.step(dt, snap) * 0.5;
    box.current.scale.set(1 - squash * 0.5, 1 + squash, 1 - squash * 0.5);
    box.current.rotation.z = s.sway.step(dt, snap) * 0.05;

    const turnNow = THREE.MathUtils.clamp(s.turn.step(dt, snap), 0, 1);
    const breathe = holding && t > 2.4 && !snap ? Math.sin(s.clock * 2.4) * 0.035 : 0;
    const [x, y, z] = s.pos.map((p) => p.step(dt, snap));
    sticks.current.position.set(x, y + breathe, z);
    sticks.current.quaternion.slerpQuaternions(s.orient.resting, s.orient.raised, turnNow);

    strands.current.visible = holding;
    if (holding) {
      const tip = sticks.current.position;
      s.belly[0].target = tip.x;
      s.belly[1].target = tip.z;
      const bx = s.belly[0].step(dt, snap);
      const bz = s.belly[1].step(dt, snap);
      const moving = Math.abs(s.pos[1].v) + Math.abs(s.belly[0].v) + Math.abs(breathe) > 0.001;
      strands.current.children.forEach((mesh, i) => {
        if (!moving && mesh.userData.settled) return;
        const off = i / (STRANDS - 1) - 0.5;
        const wave = 0.05 * Math.sin(i * 2.7 + s.clock * 2);
        mesh.geometry.dispose();
        mesh.geometry = tube(
          [
            [tip.x + off * 0.22, tip.y - 0.2 - (i % 3) * 0.07, tip.z + 0.1],
            [tip.x + off * 0.2, tip.y + 0.07, tip.z + 0.02],
            [tip.x + off * 0.24, tip.y - 0.12, tip.z - 0.09],
            [bx + off * 0.34 + wave, (tip.y + 1.15) / 2, bz - 0.09 + wave],
            [off * 0.6, 1.12, -0.05 + wave],
          ],
          0.027,
          26,
          7,
        );
        mesh.userData.settled = !moving;
      });
    }

    const mist = steam.current;
    mist.amount = (mist.amount ?? 0) + ((open && t > 0.3 ? 1 : 0) - (mist.amount ?? 0)) * (snap ? 1 : Math.min(1, dt * 2.5));
    mist.node.children.forEach((puff, i) => {
      const p = mist.puffs[i];
      const life = (p.at + s.clock * 0.28) % 1;
      puff.position.set(p.x * 0.9 + Math.sin(life * 5 + i) * 0.12, 1.4 + life * 1.5, p.z * 0.6);
      puff.scale.setScalar(0.22 + life * 0.55);
      puff.material.opacity = Math.sin(life * Math.PI) * 0.24 * mist.amount;
    });

    window.__frames = (window.__frames || 0) + 1;
    gl.domElement.closest('#stage').dataset.ready = '';
  });

  return (
    <>
      <color attach="background" args={['#3A1440']} />
      <Environment resolution={256} frames={1}>
        <color attach="background" args={['#4a2340']} />
        <Lightformer form="rect" intensity={3.2} color="#ffdcae" position={[3, 5, 3]} scale={[4, 4, 1]} target={[0, 1, 0]} />
        <Lightformer form="ring" intensity={2.4} color="#ffffff" position={[-4, 3, 4]} scale={2} target={[0, 1, 0]} />
        <Lightformer form="rect" intensity={2.5} color="#ff8f4f" position={[-5, 2, -3]} scale={[2, 5, 1]} target={[0, 1, 0]} />
        <Lightformer form="rect" intensity={1.2} color="#ffd9ee" position={[5, 1, -2]} scale={[1.5, 5, 1]} target={[0, 1, 0]} />
        <Lightformer form="rect" intensity={1.6} color="#fff2dc" position={[0, 1, 8]} scale={[10, 3, 1]} target={[0, 1, 0]} />
      </Environment>
      <directionalLight position={[2.6, 5.2, 3.2]} intensity={1.7} color="#FFD6A0" castShadow shadow-mapSize={1024} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-radius={6}>
        <orthographicCamera attach="shadow-camera" args={[-3, 3, 4, -2, 0.5, 14]} />
      </directionalLight>
      <mesh position={[0.2, 1.55, -4]}>
        <circleGeometry args={[2.9, 96]} />
        <meshBasicMaterial color="#54204F" toneMapped={false} />
      </mesh>
      <Lantern />
      <group ref={turntable}>
        <Counter />
        <ContactShadows position={[0, 0.004, 0]} scale={4.6} resolution={512} blur={2.2} far={2.4} opacity={0.55} color="#0b2a2c" />
        <group ref={box}>
          <mesh position-y={0.04} castShadow>
            <boxGeometry args={[WB * 2 - 0.03, 0.07, DB * 2 - 0.03]} />
            <Gloss color={C.tomato} />
          </mesh>
          <Wall rotation={0} out={DB} bottom={WB} top={WT} lean={slant} face={face} />
          <Wall rotation={Math.PI} out={DB} bottom={WB} top={WT} lean={slant} face={face} />
          <Wall rotation={Math.PI / 2} out={WB} bottom={DB - 0.03} top={DT - 0.03} lean={sideSlant} />
          <Wall rotation={-Math.PI / 2} out={WB} bottom={DB - 0.03} top={DT - 0.03} lean={sideSlant} />
          <Flap flap={flaps[0]} position={[0, H + 0.035, DT - 0.015]} rotation={0} base={WT} tip={0.74} length={0.775} />
          <Flap flap={flaps[1]} position={[0, H + 0.035, -DT + 0.015]} rotation={Math.PI} base={WT} tip={0.74} length={0.775} />
          <Flap flap={flaps[2]} position={[-WT + 0.015, H, 0]} rotation={-Math.PI / 2} base={DT - 0.05} tip={0.52} length={0.55} />
          <Flap flap={flaps[3]} position={[WT - 0.015, H, 0]} rotation={Math.PI / 2} base={DT - 0.05} tip={0.52} length={0.55} />
          <Handle hinge={handle} />
          <Food />
        </group>
        <group ref={sticks}>
          <Stick side={-1} />
          <Stick side={1} />
        </group>
        <group ref={strands}>
          {Array.from({ length: STRANDS }, (_, i) => (
            <mesh key={i} frustumCulled={false} castShadow>
              <Gloss color={C.mustard} rough={0.35} />
            </mesh>
          ))}
        </group>
        <RoundedBox args={[0.17, 0.09, 0.44]} radius={0.042} position={[0.05, 0.045, 1.32]} castShadow>
          <Gloss color={C.cream} />
        </RoundedBox>
        <Steam group={steam} />
      </group>
    </>
  );
}
