export function Tea({ cold }) {
  return (
    <svg
      className="tea-scene"
      preserveAspectRatio="xMinYMax meet"
      viewBox="0 0 340 550"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="glass" x2="0" y2="1">
          <stop stopColor="#95536a" />
          <stop offset=".82" stopColor="#ffc784" />
        </linearGradient>
        <linearGradient id="drape">
          <stop stopColor="#773958" />
          <stop offset=".5" stopColor="#472137" />
          <stop offset="1" stopColor="#88405c" />
        </linearGradient>
        <linearGradient id="skin" x2=".85" y2="1">
          <stop stopColor="#ffb18b" />
          <stop offset=".72" stopColor="#ffd1a0" />
          <stop offset="1" stopColor="#ea8b70" />
        </linearGradient>
        <linearGradient id="hair" x2=".4" y2="1">
          <stop stopColor="#fff4df" />
          <stop offset="1" stopColor="#c798a5" />
        </linearGradient>
        <linearGradient id="wool" x2=".9" y2=".45">
          <stop stopColor="#542039" />
          <stop offset=".65" stopColor="#943951" />
          <stop offset="1" stopColor="#58223d" />
        </linearGradient>
        <linearGradient id="rug" x2=".3" y2="1">
          <stop stopColor="#ba6061" />
          <stop offset="1" stopColor="#68314a" />
        </linearGradient>
        <pattern
          id="flowers"
          width="34"
          height="36"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-20)"
        >
          <path
            fill="none"
            stroke="#ffc283"
            strokeWidth="1.3"
            d="M16 30Q23 25 15 17Q5 8 16 3Q28 9 15 17L8 26Q2 14 15 17Q29 14 25 23Z"
          />
          <circle fill="#ffd8a4" cx="16" cy="11" r="2" />
        </pattern>
        <path
          id="wrap"
          d="M0 331Q13 267 86 273L154 306Q193 312 217 406L143 550H0Z"
        />
        <path
          id="knees"
          d="M0 426Q85 456 141 390Q197 326 242 371Q287 408 308 550H0Z"
        />
      </defs>
      <path fill="url(#glass)" d="M0 0H106V380H0Z" />
      <path
        d="M0 78H98M22 0V270M0 172H89M0 256H87"
        stroke="#562938"
        strokeWidth="10"
      />
      <path d="M0 90L82 228V265L0 138Z" fill="#fff4bb" opacity=".13" />
      <path
        fill="url(#drape)"
        d="M0 -500H116V0Q53 168 111 302L42 335Q78 219 0 0Z"
      />
      <path
        fill="#bc6663"
        opacity=".42"
        d="M20 -500V0Q67 165 63 220Q71 159 40 0V-500ZM94 -500V0Q62 137 76 182Q71 124 106 0V-500Z"
      />
      <path fill="#7b4253" d="M0 325Q88 283 130 326L112 530H0" />
      <g className="nani">
        <circle cx="71" cy="229" r="32" fill="url(#hair)" />
        <path
          fill="url(#hair)"
          d="M70 277C20 240 59 148 137 160Q204 162 204 220L154 290Z"
        />
        <path fill="url(#skin)" d="M114 244L116 298L158 323L163 271Z" />
        <path
          fill="url(#skin)"
          d="M99 222Q100 163 158 175C189 177 192 199 200 216L211 231Q216 237 206 240C205 281 159 294 129 271L106 249Z"
        />
        <path
          fill="#ed826f"
          d="M119 255Q148 299 186 271Q143 284 119 255"
          opacity=".6"
        />
        <path
          fill="url(#hair)"
          d="M163 168Q161 192 134 210Q116 220 109 248Q76 238 73 222Q81 155 163 168"
        />
        <path
          stroke="#fff7e2"
          strokeWidth="2"
          opacity=".7"
          fill="none"
          d="M68 229Q78 172 137 167M77 234Q85 194 131 180M112 219Q152 197 155 178M59 211Q33 222 49 244"
        />
        <circle cx="109" cy="239" r="13" fill="#ffa584" />
        <circle cx="110" cy="252" r="6" fill="#ffda78" />
        <path
          stroke="#ffedce"
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
          d="M139 214q10-9 18-6M188 201q4-5 9-3"
        />
        <circle cx="179" cy="202" r="4" fill="#a02c48" />
        <ellipse
          cx="156"
          cy="245"
          rx="14"
          ry="7"
          fill="#ef8673"
          opacity=".65"
        />
        <g fill="none" strokeLinecap="round" stroke="#482039" strokeWidth="3">
          <path d="M146 230q7 6 14-3M193 218q5 5 10-2M174 251q11 5 19-5" />
          <g transform="rotate(-13 167 223)">
            <circle cx="155" cy="225" r="19" />
            <ellipse cx="201" cy="224" rx="14" ry="18" />
            <path d="M173 222Q180 215 187 222M136 222L112 221" />
          </g>
        </g>
      </g>
      <use href="#wrap" fill="url(#wool)" />
      <use href="#wrap" fill="url(#flowers)" opacity=".28" />
      <path
        d="M30 285Q106 242 193 358"
        stroke="#c65c61"
        strokeWidth="11"
        fill="none"
      />
      <path
        d="M30 285Q106 242 193 358"
        stroke="#fed594"
        strokeWidth="2"
        strokeDasharray="3 5"
        fill="none"
      />
      <g className="tea">
        {[0, 1, 2].map((i) => (
          <path
            className="vapor"
            key={i}
            style={{ animationDelay: -i * 1.4 + "s" }}
            d="M238 318Q225 306 239 294T238 273"
            fill="none"
            strokeLinecap="round"
            strokeWidth="5"
            stroke="#ffe0be"
          />
        ))}
        <path
          d="M219 335q-33-10-19 16l20 13"
          fill="none"
          stroke="#ffcb92"
          strokeWidth="7"
        />
        <path fill="#ffe7ba" d="M212 325H264L259 369Q238 380 217 369Z" />
        <ellipse cx="238" cy="324" rx="26" ry="5" fill="#ffdfb1" />
        <ellipse cx="238" cy="325" rx="22" ry="3" fill="#813e34" />
        <path
          fill="#de8952"
          d="M238 361q-23-17-9-18 7 0 9 6 10-13 14-3 2 6-14 15"
        />
        <path
          fill="url(#skin)"
          d="M183 367Q187 350 203 341Q223 337 215 350Q230 357 214 374L192 389Z"
        />
      </g>
      <use href="#knees" fill="url(#rug)" />
      <use href="#knees" fill="url(#flowers)" opacity=".18" />
      <path
        d="M0 476Q94 522 173 399Q206 356 251 387Q215 322 150 392Q96 454 0 424"
        fill="url(#wool)"
      />
      <path
        d="M0 438Q87 480 159 398Q206 345 246 380"
        stroke="#e79a78"
        strokeWidth="4"
        fill="none"
      />
      <path d="M0 550V466Q102 437 155 550" fill="#ba716c" />
      <path
        d="M0 480Q83 442 146 550"
        fill="none"
        stroke="#e5a485"
        strokeDasharray="2 5"
        strokeWidth="3"
      />
      {cold && (
        <g fill="white">
          {Array.from({ length: 10 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 17) % 43}
              cy={(i * 53) % 180}
              r="1.7"
              className="pane-snow"
              style={{ animationDelay: -i * 0.7 + "s" }}
            />
          ))}
        </g>
      )}
    </svg>
  );
}
