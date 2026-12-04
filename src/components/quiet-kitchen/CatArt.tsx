// The cat is drawn once; poses are switched from CSS through data attributes
// on the game root (see the "Quiet Kitchen" section of src/styles.css).
export function CatArt() {
  return (
    <svg className="qk-art" viewBox="0 0 400 400" aria-hidden="true" focusable="false">
      <defs>
        <filter id="qk-wobble-cat" x="-6%" y="-6%" width="112%" height="112%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.03"
            numOctaves="2"
            seed="7"
            result="n"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="n"
            scale="4"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <clipPath id="qk-eye-left">
          <ellipse cx="172" cy="142" rx="15.5" ry="13.5" />
        </clipPath>
        <clipPath id="qk-eye-right">
          <ellipse cx="240" cy="146" rx="17.5" ry="14.5" />
        </clipPath>
      </defs>

      <ellipse className="qk-cast" cx="178" cy="366" rx="136" ry="15" />

      <g filter="url(#qk-wobble-cat)">
        <g className="qk-tail">
          <path
            className="qk-f-charcoal qk-ink"
            d="M268 338 C 322 356, 366 332, 352 292 C 346 276, 326 280, 330 296 C 334 314, 308 318, 276 314 Z"
          />
        </g>

        <g className="qk-body">
          <path
            className="qk-f-charcoal qk-ink"
            d="M132 352 C 108 300, 122 214, 166 190 C 196 176, 236 178, 258 196 C 298 228, 302 302, 284 352 C 250 366, 166 366, 132 352 Z"
          />
          <path
            className="qk-f-shade"
            d="M132 352 C 108 300, 122 214, 166 190 C 150 230, 146 300, 160 358 C 148 357, 138 355, 132 352 Z"
          />
          <path
            className="qk-thin"
            d="M138 296 l10 -14 M141 316 l14 -18 M147 334 l13 -17 M272 262 l9 10 M276 284 l8 9"
          />
          <path className="qk-thin" d="M194 228 q6 11 11 0 q5 11 11 0" />
          <path
            className="qk-thin"
            d="M167 262 C 160 286, 158 304, 157 318 M197 268 L197 318 M212 268 L212 318 M248 262 C 252 286, 253 304, 253 318"
          />
          <path
            className="qk-f-white qk-ink"
            d="M157 316 C 154 332, 147 344, 151 354 C 159 366, 197 366, 201 353 C 203 343, 197 330, 197 316 Z"
          />
          <path className="qk-thin" d="M168 357 v-8 M183 358 v-8" />
          <path
            className="qk-f-charcoal qk-ink"
            d="M212 316 C 212 332, 207 344, 209 354 C 215 365, 252 364, 257 352 C 259 342, 253 330, 253 316 Z"
          />
          <path className="qk-thin" d="M226 358 v-8 M241 357 v-8" />
        </g>

        <g className="qk-head">
          <path
            className="qk-f-charcoal qk-ink"
            d="M142 122 C 134 98, 130 76, 134 56 C 154 64, 172 78, 186 92 Z"
          />
          <path
            className="qk-f-charcoal qk-ink"
            d="M228 90 C 246 76, 266 68, 292 70 C 286 88, 284 106, 274 128 Z"
          />
          <path
            className="qk-f-ear"
            d="M147 108 C 143 94, 142 83, 144 73 C 155 79, 164 86, 172 94 Z"
          />
          <path
            className="qk-f-ear"
            d="M243 95 C 254 87, 266 82, 279 82 C 276 92, 274 103, 268 114 Z"
          />
          <path
            className="qk-f-charcoal qk-ink"
            d="M128 152 C 120 108, 160 80, 206 80 C 254 80, 290 108, 284 154 C 280 192, 246 212, 204 212 C 162 212, 134 192, 128 152 Z"
          />
          <path
            className="qk-thin"
            d="M134 170 l-9 5 M138 182 l-8 8 M278 172 l9 4 M274 184 l8 7 M196 86 l4 10 M208 85 l1 11"
          />

          <g className="qk-eyes-open">
            <ellipse className="qk-f-eye qk-ink-thin" cx="172" cy="142" rx="17" ry="15" />
            <ellipse className="qk-pupil" cx="172" cy="142" rx="6.5" ry="11" />
            <circle className="qk-glint" cx="177" cy="136" r="2.6" />
            <ellipse className="qk-f-eye qk-ink-thin" cx="240" cy="146" rx="19" ry="16" />
            <ellipse className="qk-pupil" cx="240" cy="146" rx="7" ry="12" />
            <circle className="qk-glint" cx="245" cy="140" r="2.8" />
            {/* Lids slide in for the pleased squint. */}
            <g clipPath="url(#qk-eye-left)">
              <path className="qk-lid qk-lid-top" d="M150 118 H194 V135 Q172 131 150 135 Z" />
              <path className="qk-lid qk-lid-bottom" d="M150 166 H194 V155 Q172 139 150 155 Z" />
            </g>
            <g clipPath="url(#qk-eye-right)">
              <path className="qk-lid qk-lid-top" d="M216 120 H264 V139 Q240 134 216 139 Z" />
              <path className="qk-lid qk-lid-bottom" d="M216 172 H264 V160 Q240 143 216 160 Z" />
            </g>
          </g>
          <g className="qk-eyes-closed">
            <path className="qk-line" d="M155 143 Q172 157 189 143" />
            <path className="qk-line" d="M221 147 Q240 163 260 146" />
          </g>

          <path
            className="qk-f-ear qk-ink-thin"
            d="M197 165 Q206 161 215 165 Q211 173 206 175 Q201 173 197 165 Z"
          />

          <g className="qk-muzzle">
            <g className="qk-mouth-closed">
              <path
                className="qk-line"
                d="M206 175 L206 181 M206 181 Q198 191 187 184 M206 181 Q214 191 225 184"
              />
            </g>
            <g className="qk-mouth-smile">
              <path
                className="qk-line"
                d="M206 175 L206 182 M206 182 Q191 204 170 187 M206 182 Q221 204 242 187"
              />
              <path
                className="qk-f-ear qk-ink-thin"
                d="M198 191 Q206 205 214 191 Q206 187 198 191 Z"
              />
              <path className="qk-thin" d="M170 187 q-5 -3 -5 -9 M242 187 q5 -3 5 -9" />
            </g>
            <g className="qk-mouth-open">
              <path
                className="qk-line"
                d="M206 175 L206 180 M206 180 Q198 187 187 182 M206 180 Q214 187 225 182"
              />
              <path
                className="qk-f-mouth qk-ink-thin"
                d="M195 187 Q206 182 217 187 Q216 201 206 202 Q196 201 195 187 Z"
              />
              <ellipse className="qk-f-ear" cx="206" cy="197" rx="5.5" ry="3" />
            </g>
            <g className="qk-mouth-chew">
              <path
                className="qk-line"
                d="M206 175 L206 181 M189 184 Q198 191 206 183 Q214 192 224 183"
              />
              <path className="qk-thin" d="M178 178 q-6 6 0 12 M234 178 q6 6 0 12" />
            </g>
          </g>

          <g>
            <path
              className="qk-whisker-under"
              d="M184 176 q-12 -6 -24 -3 t-22 -2 t-24 -8 M183 183 q-14 1 -26 5 t-24 1 t-20 6 M185 190 q-10 6 -20 9 t-18 8 M228 176 q12 -7 24 -5 t22 -5 t22 -4 M229 183 q13 0 26 4 t26 -1 M227 190 q9 6 18 7 t14 9 t10 3"
            />
            <path
              className="qk-whisker"
              d="M184 176 q-12 -6 -24 -3 t-22 -2 t-24 -8 M183 183 q-14 1 -26 5 t-24 1 t-20 6 M185 190 q-10 6 -20 9 t-18 8 M228 176 q12 -7 24 -5 t22 -5 t22 -4 M229 183 q13 0 26 4 t26 -1 M227 190 q9 6 18 7 t14 9 t10 3"
            />
          </g>
        </g>
      </g>
    </svg>
  );
}
