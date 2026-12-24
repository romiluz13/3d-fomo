import { Easing, interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";

const STARS = new Array(46).fill(0).map((_, i) => ({
  x: 30 + random(`x${i}`) * 1020,
  y: 30 + random(`y${i}`) * 500,
  r: 3 + random(`r${i}`) * 6,
  phase: random(`p${i}`) * Math.PI * 2,
}));

const star = (r: number) =>
  `M 0 ${-r} L ${r * 0.28} ${-r * 0.28} L ${r} 0 L ${r * 0.28} ${r * 0.28} L 0 ${r} L ${-r * 0.28} ${r * 0.28} L ${-r} 0 L ${-r * 0.28} ${-r * 0.28} Z`;

const CLOUD =
  "M -150 30 C -150 2 -112 -8 -90 4 C -84 -34 -30 -46 -6 -18 C 12 -52 76 -44 82 -2 C 112 -18 156 0 150 30 Z";

const CLOUDS = [
  { x: 150, y: 310, size: 1.05, drift: 9, fill: "#1c2d60" },
  { x: 250, y: 342, size: 0.72, drift: 15, fill: "#263b73" },
  { x: 930, y: 500, size: 0.95, drift: -11, fill: "#2b447c" },
  { x: 500, y: 150, size: 0.55, drift: 7, fill: "#172554" },
];

export const Sky = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const moonY = interpolate(frame, [0, durationInFrames - fps], [735, 235], {
    easing: Easing.bezier(0.33, 0, 0.3, 1),
    extrapolateRight: "clamp",
  });

  return (
    <g>
      <rect width={1080} height={1080} fill="url(#sky)" />
      {STARS.map((s, i) => (
        <path
          key={i}
          d={star(s.r)}
          transform={`translate(${s.x} ${s.y})`}
          fill="#dfe8ff"
          opacity={0.45 + 0.4 * Math.sin(s.phase + (frame / fps) * 2.2)}
        />
      ))}

      <g transform={`translate(790 ${moonY})`}>
        <circle r={220} fill="#8ea6e0" opacity={0.07} filter="url(#lift)" />
        <circle r={172} fill="#a9bdea" opacity={0.09} filter="url(#lift)" />
        <circle r={134} fill="#c6d4f2" opacity={0.12} filter="url(#lift)" />
        <circle r={100} fill="url(#moon)" filter="url(#lift)" />
        <circle cx={-34} cy={-26} r={22} fill="#dcd8c8" filter="url(#inset)" />
        <circle cx={32} cy={18} r={31} fill="#e0dccd" filter="url(#inset)" />
        <circle cx={-20} cy={46} r={13} fill="#dcd8c8" filter="url(#inset)" />
        <circle cx={38} cy={-48} r={10} fill="#dcd8c8" filter="url(#inset)" />
      </g>

      {CLOUDS.map((c) => (
        <g key={c.x} transform={`translate(${c.x + (c.drift * frame) / fps} ${c.y}) scale(${c.size})`}>
          <path d={CLOUD} fill={c.fill} filter="url(#lift)" />
        </g>
      ))}
    </g>
  );
};
