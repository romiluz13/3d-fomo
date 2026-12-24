// Coordinates are relative to the hull's waterline centre
export const LANTERN = { x: 168, y: -128 };

export const Boat: React.FC<{ swing: number; flicker: number }> = ({ swing, flicker }) => {
  return (
    <g>
      <g filter="url(#paper)">
        <path d="M 0 -268 L -106 -72 L 0 -72 Z" fill="url(#sailShade)" />
        <path d="M 0 -268 L 106 -72 L 0 -72 Z" fill="url(#sailLit)" />
      </g>
      <path d="M 134 -60 L 140 -176 L 178 -176" fill="none" stroke="#5b3a2c" strokeWidth={8} strokeLinejoin="round" strokeLinecap="round" />

      <g filter="url(#paper)">
        <path d="M -184 -82 L -96 -62 L 96 -62 L 184 -82 L 112 40 L -112 40 Z" fill="url(#hull)" />
      </g>
      <path d="M -184 -82 L -96 -62 L -112 40 Z" fill="#1c2756" opacity={0.2} />
      <path d="M 184 -82 L 96 -62 L 112 40 Z" fill="#ffb24d" opacity={0.28} />
      <path d="M -96 -62 L 96 -62 L 0 40 Z" fill="#fff8e8" opacity={0.35} />
      <path d="M -96 -62 L 0 40 L -112 40 Z" fill="#1c2756" opacity={0.14} />
      <path d="M 96 -62 L 0 40 L 112 40 Z" fill="#8a4a1c" opacity={0.12} />
      <path d="M -184 -82 L -96 -62 L 96 -62 L 184 -82" fill="none" stroke="#fffaf0" strokeWidth={3} opacity={0.8} />

      <g transform={`translate(178 -176) rotate(${swing})`}>
        <path d="M 0 0 L 0 22" stroke="#5b3a2c" strokeWidth={3} />
        <g transform="translate(0 48)">
          <circle r={108 * flicker} fill="url(#halo)" style={{ mixBlendMode: "screen" }} />
          <g filter="url(#paper)">
            <path d="M -16 -26 L 16 -26 L 27 0 L 16 27 L -16 27 L -27 0 Z" fill="url(#flame)" />
          </g>
          <path d="M -8 -26 L -13 0 L -8 27 M 8 -26 L 13 0 L 8 27" fill="none" stroke="#d9762b" strokeWidth={2.5} />
          <rect x={-18} y={-33} width={36} height={9} rx={2} fill="#6d3f2a" />
          <rect x={-14} y={26} width={28} height={8} rx={2} fill="#6d3f2a" />
        </g>
      </g>
    </g>
  );
};
