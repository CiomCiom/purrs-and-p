export function BowlArt() {
  return (
    <svg className="qk-art" viewBox="0 0 200 140" aria-hidden="true" focusable="false">
      <defs>
        <filter id="qk-wobble-bowl" x="-6%" y="-6%" width="112%" height="112%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.05"
            numOctaves="2"
            seed="3"
            result="n"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="n"
            scale="3"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
      <ellipse className="qk-cast" cx="92" cy="126" rx="88" ry="10" />
      <g filter="url(#qk-wobble-bowl)">
        <path className="qk-f-ceramic qk-ink" d="M72 118 C 74 128, 128 129, 130 118 Z" />
        <path
          className="qk-f-ceramic qk-ink"
          d="M17 55 C 21 97, 49 123, 100 123 C 151 123, 178 99, 183 57 C 150 76, 54 78, 17 55 Z"
        />
        <path
          className="qk-f-ceramic-band"
          d="M26 84 C 60 104, 142 104, 175 86 C 172 94, 168 100, 164 104 C 130 118, 70 118, 38 104 C 33 98, 29 92, 26 84 Z"
        />
        <path className="qk-thin" d="M44 92 l5 6 M60 100 l4 7 M146 100 l-4 7 M160 92 l-5 6" />
        <path
          className="qk-f-ceramic-rim qk-ink"
          d="M17 53 C 19 32, 60 21, 96 24 C 122 20, 150 27, 166 32 C 180 38, 186 46, 183 57 C 180 72, 142 81, 98 80 C 54 81, 15 72, 17 53 Z"
        />
        <path
          className="qk-f-gravy qk-ink-thin"
          d="M31 54 C 33 40, 66 33, 98 34 C 132 33, 168 40, 170 55 C 168 66, 136 72, 99 72 C 62 72, 32 66, 31 54 Z"
        />
        <path
          className="qk-f-food qk-ink-thin"
          d="M42 52 C 41 44, 52 41, 62 43 C 71 44, 74 51, 71 58 C 66 65, 49 65, 44 60 Z"
        />
        <path
          className="qk-f-food-light qk-ink-thin"
          d="M124 50 C 124 42, 138 40, 148 43 C 157 46, 158 55, 152 60 C 144 65, 128 63, 125 57 Z"
        />
        <path
          className="qk-f-food qk-ink-thin"
          d="M98 58 C 97 51, 108 49, 117 51 C 126 53, 126 62, 120 66 C 112 70, 100 68, 98 62 Z"
        />
        <path
          className="qk-f-food-light qk-ink-thin"
          d="M66 60 C 66 54, 76 52, 85 54 C 93 56, 93 64, 88 68 C 80 71, 68 69, 66 64 Z"
        />
        <path
          className="qk-f-shine"
          d="M48 49 q6 -4 13 -2 M130 47 q7 -3 14 -1 M104 55 q5 -2 10 -1"
        />
      </g>
    </svg>
  );
}

export function FoodPieceArt() {
  return (
    <svg className="qk-art" viewBox="0 0 60 52" aria-hidden="true" focusable="false">
      <path
        className="qk-f-food qk-ink-thin"
        d="M9 21 C 7 11, 19 5, 31 6 C 44 5, 55 12, 52 24 C 55 36, 46 46, 32 46 C 18 48, 7 40, 9 30 C 8 27, 8 24, 9 21 Z"
      />
      <path
        className="qk-f-food-light"
        d="M14 21 C 14 14, 23 10, 32 10 C 41 10, 48 14, 47 21 C 40 17, 22 17, 14 21 Z"
      />
      <path
        className="qk-f-gravy"
        d="M12 33 C 18 40, 42 42, 49 32 C 49 38, 43 43, 32 43 C 21 44, 13 40, 12 33 Z"
      />
      <path className="qk-f-shine" d="M20 15 q7 -4 15 -3" />
    </svg>
  );
}
