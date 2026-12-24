import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";
import { Boat, LANTERN } from "./Boat";
import { Defs } from "./Defs";
import { BACK, crestY, FRONT, Layer, MID, swellY, wavePath } from "./sea";
import { Sky } from "./Sky";

type Light = { x: number; y: number; flicker: number };

const Wave: React.FC<{
  id: string;
  layer: Layer;
  seconds: number;
  rim: string;
  light: Light;
  glow: number;
}> = ({ id, layer, seconds, rim, light, glow }) => {
  const d = wavePath(layer, seconds);
  return (
    <g>
      <clipPath id={`clip-${id}`}>
        <path d={d} />
      </clipPath>
      <path d={d} fill={`url(#${id})`} filter="url(#cut)" />
      <path d={d} fill="none" stroke={rim} strokeWidth={4} />
      <path d={wavePath(layer, seconds, 46)} fill="#030a22" opacity={0.16} filter="url(#cut)" />
      <g clipPath={`url(#clip-${id})`} opacity={glow}>
        <ellipse
          cx={light.x}
          cy={light.y + 115}
          rx={350 * light.flicker}
          ry={220 * light.flicker}
          fill="url(#tint)"
        />
        <ellipse
          cx={light.x}
          cy={light.y + 110}
          rx={260 * light.flicker}
          ry={175 * light.flicker}
          fill="url(#spill)"
          style={{ mixBlendMode: "screen" }}
        />
      </g>
      <radialGradient
        id={`glint-${id}`}
        gradientUnits="userSpaceOnUse"
        cx={light.x}
        cy={light.y + 100}
        r={340 * light.flicker}
      >
        <stop offset="0" stopColor="#ffe0a0" stopOpacity="1" />
        <stop offset="0.45" stopColor="#ffa742" stopOpacity="0.85" />
        <stop offset="1" stopColor="#ff8a2a" stopOpacity="0" />
      </radialGradient>
      <path d={d} fill="none" stroke={`url(#glint-${id})`} strokeWidth={6} opacity={Math.min(1, glow * 1.4)} />
    </g>
  );
};

const Reflection: React.FC<{ light: Light; seconds: number }> = ({ light, seconds }) => (
  <g style={{ mixBlendMode: "screen" }}>
    {new Array(9).fill(0).map((_, i) => {
      const width = (130 - i * 9) * (0.75 + 0.25 * Math.sin(seconds * 5 + i * 1.7)) * light.flicker;
      const x = light.x + Math.sin(seconds * 2.6 + i * 2.1) * (8 + i * 3) + (random(`dash${i}`) - 0.5) * 24;
      const y = crestY(FRONT, x, seconds) + 24 + i * 23;
      return (
        <path
          key={i}
          d={`M ${x - width / 2} ${y} Q ${x} ${y - 7} ${x + width / 2} ${y} Q ${x} ${y + 6} ${x - width / 2} ${y} Z`}
          fill="#ffb454"
          opacity={0.8 - i * 0.07}
        />
      );
    })}
  </g>
);

export const Scene = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const seconds = frame / fps;

  const boatX = interpolate(frame, [0, durationInFrames - 1], [215, 790], {
    easing: Easing.bezier(0.3, 0.15, 0.7, 0.85),
  });
  const boatY = swellY(FRONT, boatX, seconds) - 6;
  const tilt =
    (Math.atan((swellY(FRONT, boatX + 90, seconds) - swellY(FRONT, boatX - 90, seconds)) / 180) * 180) /
    Math.PI *
    0.65;
  const swing = 7 * Math.sin(seconds * 2.9) - tilt;
  const flicker = 1 + 0.035 * Math.sin(frame * 0.53) + 0.025 * Math.sin(frame * 1.31);

  const angle = (tilt * Math.PI) / 180;
  const light: Light = {
    x: boatX + LANTERN.x * Math.cos(angle) - LANTERN.y * Math.sin(angle),
    y: boatY + LANTERN.x * Math.sin(angle) + LANTERN.y * Math.cos(angle),
    flicker,
  };

  return (
    <AbsoluteFill>
      <svg width="100%" height="100%" viewBox="0 0 1080 1080">
        <Defs />
        <Sky />
        <Wave id="back" layer={BACK} seconds={seconds} rim="#6f8fc4" light={light} glow={0.45} />
        <Wave id="mid" layer={MID} seconds={seconds} rim="#557bb5" light={light} glow={0.7} />
        <circle
          cx={light.x}
          cy={light.y}
          r={300 * flicker}
          fill="url(#air)"
          style={{ mixBlendMode: "screen" }}
        />
        <g transform={`translate(${boatX} ${boatY}) rotate(${tilt})`}>
          <Boat swing={swing} flicker={flicker} />
        </g>
        <Wave id="front" layer={FRONT} seconds={seconds} rim="#416599" light={light} glow={0.9} />
        <Reflection light={light} seconds={seconds} />
        <rect width={1080} height={1080} filter="url(#grain)" opacity={0.22} style={{ mixBlendMode: "overlay" }} />
        <rect width={1080} height={1080} fill="url(#vignette)" />
      </svg>
    </AbsoluteFill>
  );
};
