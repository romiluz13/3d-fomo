const WARM = "#ffa94a";

export const Defs = () => (
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#070b26" />
      <stop offset="0.4" stopColor="#14234f" />
      <stop offset="0.68" stopColor="#3b5a8f" />
    </linearGradient>
    <linearGradient id="back" gradientUnits="userSpaceOnUse" x1="0" y1="660" x2="0" y2="900">
      <stop offset="0" stopColor="#3b639c" />
      <stop offset="1" stopColor="#223f73" />
    </linearGradient>
    <linearGradient id="mid" gradientUnits="userSpaceOnUse" x1="0" y1="750" x2="0" y2="1000">
      <stop offset="0" stopColor="#27508a" />
      <stop offset="1" stopColor="#122a55" />
    </linearGradient>
    <linearGradient id="front" gradientUnits="userSpaceOnUse" x1="0" y1="870" x2="0" y2="1080">
      <stop offset="0" stopColor="#183563" />
      <stop offset="1" stopColor="#08132f" />
    </linearGradient>
    <radialGradient id="moon" cx="0.38" cy="0.34" r="0.75">
      <stop offset="0" stopColor="#fffdf2" />
      <stop offset="1" stopColor="#e6e2d2" />
    </radialGradient>
    <radialGradient id="tint">
      <stop offset="0" stopColor="#e58a2c" stopOpacity="0.8" />
      <stop offset="0.5" stopColor="#b9602c" stopOpacity="0.42" />
      <stop offset="1" stopColor="#8a4630" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="spill">
      <stop offset="0" stopColor={WARM} stopOpacity="0.8" />
      <stop offset="0.5" stopColor="#d9691e" stopOpacity="0.3" />
      <stop offset="1" stopColor="#d9691e" stopOpacity="0" />
    </radialGradient>
    {/* Cool moonlight on the far side of the boat, lantern warmth on the near side */}
    <linearGradient id="hull" gradientUnits="userSpaceOnUse" x1="-184" y1="0" x2="184" y2="0">
      <stop offset="0" stopColor="#8f9cc4" />
      <stop offset="0.5" stopColor="#e6dccb" />
      <stop offset="1" stopColor="#ffcf82" />
    </linearGradient>
    <linearGradient id="sailLit" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#e9e4da" />
      <stop offset="1" stopColor="#ffd28c" />
    </linearGradient>
    <linearGradient id="sailShade" x1="1" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#c9c9d8" />
      <stop offset="1" stopColor="#8d98bf" />
    </linearGradient>
    <radialGradient id="air">
      <stop offset="0" stopColor={WARM} stopOpacity="0.42" />
      <stop offset="0.4" stopColor={WARM} stopOpacity="0.15" />
      <stop offset="1" stopColor={WARM} stopOpacity="0" />
    </radialGradient>
    <radialGradient id="halo">
      <stop offset="0" stopColor="#ffd17a" stopOpacity="0.95" />
      <stop offset="0.35" stopColor={WARM} stopOpacity="0.55" />
      <stop offset="1" stopColor={WARM} stopOpacity="0" />
    </radialGradient>
    <radialGradient id="flame">
      <stop offset="0" stopColor="#fffbe6" />
      <stop offset="0.55" stopColor="#ffd267" />
      <stop offset="1" stopColor="#f7953a" />
    </radialGradient>
    <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.72">
      <stop offset="0.6" stopColor="#02051a" stopOpacity="0" />
      <stop offset="1" stopColor="#02051a" stopOpacity="0.55" />
    </radialGradient>

    {/* Shadow thrown up and back, onto the sheet behind */}
    <filter id="cut" filterUnits="userSpaceOnUse" x="-120" y="0" width="1320" height="1200">
      <feDropShadow dx="6" dy="-12" stdDeviation="13" floodColor="#010619" floodOpacity="0.6" />
    </filter>
    <filter id="paper" x="-40%" y="-40%" width="180%" height="180%">
      <feDropShadow dx="-7" dy="9" stdDeviation="8" floodColor="#010619" floodOpacity="0.5" />
    </filter>
    <filter id="lift" x="-40%" y="-60%" width="180%" height="240%">
      <feDropShadow dx="-6" dy="10" stdDeviation="12" floodColor="#030a28" floodOpacity="0.45" />
    </filter>
    <filter id="inset" x="-40%" y="-40%" width="180%" height="180%">
      <feDropShadow dx="-2" dy="3" stdDeviation="3" floodColor="#8a8672" floodOpacity="0.55" />
    </filter>
    <filter id="grain" filterUnits="userSpaceOnUse" x="0" y="0" width="1080" height="1080">
      <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="3" seed="7" />
      <feColorMatrix type="saturate" values="0" />
    </filter>
  </defs>
);
