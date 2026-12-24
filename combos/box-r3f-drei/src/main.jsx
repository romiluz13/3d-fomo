import { Component, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { Scene } from './Scene.jsx';

const fallback = () => {
  document.querySelector('#root').hidden = true;
  document.querySelector('#still').hidden = false;
};

class Guard extends Component {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  componentDidCatch = fallback;
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function useMedia(query) {
  const [matches, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => set(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

function App() {
  const [open, setOpen] = useState(false);
  const [arriving, setArriving] = useState(location.hash === '#open');
  const [hidden, setHidden] = useState(document.hidden);
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  const toggle = () => (setArriving(false), setOpen((o) => !o));
  const spin = useRef({ dragging: false, move: 0, kick: 0, travelled: 0, x: 0, down: false });

  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  useEffect(() => {
    if (location.hash !== '#open') return;
    const stage = document.querySelector('#stage');
    stage.focus();
    const wait = () => (stage.dataset.ready === undefined ? requestAnimationFrame(wait) : setTimeout(() => (setArriving(false), setOpen(true)), 150));
    wait();
  }, []);

  const release = () => {
    spin.current.down = spin.current.dragging = false;
  };

  return (
    <div
      id="stage"
      role="button"
      tabIndex={0}
      aria-pressed={open}
      aria-label={`${open ? 'Close' : 'Open'} the noodle box. Drag or use the arrow keys to turn it.`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        Object.assign(spin.current, { down: true, travelled: 0, x: e.clientX });
      }}
      onPointerMove={(e) => {
        const s = spin.current;
        if (!s.down) return;
        const dx = e.clientX - s.x;
        s.x = e.clientX;
        s.travelled += Math.abs(dx);
        if (s.travelled > 6) {
          s.dragging = true;
          s.move += (dx / innerWidth) * 5;
        }
      }}
      onPointerUp={() => {
        if (spin.current.down && spin.current.travelled <= 6) toggle();
        release();
      }}
      onPointerCancel={release}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (!e.repeat) toggle();
        }
        if (e.key === 'ArrowLeft') spin.current.kick -= 0.9;
        if (e.key === 'ArrowRight') spin.current.kick += 0.9;
      }}
    >
      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={[1, 2]}
        frameloop={hidden ? 'never' : 'always'}
        camera={{ fov: 30 }}
        gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.1 }}
        onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', fallback)}
      >
        <Scene open={open} reduced={reduced} spin={spin} />
      </Canvas>
      <span id="hint" aria-hidden="true">
        {open || arriving ? 'Close the box' : 'Tap to open, drag to turn'}
      </span>
    </div>
  );
}

if (document.createElement('canvas').getContext('webgl2'))
  createRoot(document.querySelector('#root')).render(
    <Guard>
      <App />
    </Guard>,
  );
else fallback();
