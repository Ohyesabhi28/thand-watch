export function Landscape({ cold }) {
  return (
    <div aria-hidden="true" className={cold ? "landscape cold" : "landscape"}>
      <svg viewBox="0 0 600 230" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="sky" x2="0" y2="1">
            <stop stop-color="var(--plum)" />
            <stop offset=".72" stop-color="var(--horizon)" />
          </linearGradient>
          <g id="pine">
            <path
              fill="#35243e"
              d="M0 0l-13 34h6l-14 30h9l-16 32h56L12 64h9L7 34h6Z"
            />
            <path
              fill="#fff1df"
              d="M0 0l-11 29 11-9 10 7zm-8 39-10 20 15-13 13 4-9-13z"
            />
          </g>
          <g id="house">
            <path fill="#7c4853" d="M0 0h86v48H0z" />
            <path fill="#ad6357" d="M0 0l27-28L54 0v48H0z" />
            <path
              fill="#42283d"
              d="M67-31h10v26H67zM-6 2l33-36h39L96 2H54L27-24 2 6z"
            />
            <path fill="#fff2de" d="M-7 0l32-37h42L98 0H55L27-29 1 1z" />
            <path
              fill="#ffcf75"
              d="M8 12h13v13H8zm55 0h13v13H63zM24-9h7v8h-7z"
            />
            <path fill="#482d40" d="M29 15h14v33H29z" />
          </g>
        </defs>
        <path fill="url(#sky)" d="M0 0h600v230H0z" />
        <g className="orb" fill="#ffd698">
          <circle cx="165" cy="110" r="61" opacity=".13" />
          <circle cx="165" cy="110" r="48" opacity=".22" />
          <circle cx="165" cy="110" r="37" />
        </g>
        <g fill="#fff4e5" opacity=".7" className="cloud">
          <path d="M60 96q15-7 32-5 15-20 37-4 25-3 33 9zM338 70q17-8 31-6 24-22 49 1 23-1 32 5z" />
        </g>
        <path
          fill="#916b83"
          d="M0 83l95 68 70-21 95-58 54 35 39-18 50 38 98-78 99 49v132H0z"
        />
        <path
          fill="#f7dedc"
          d="M189 115l71-43 54 35-44-12 9 18-24-20-24 17 4-9zm244-12 68-54 75 37-47-9 7 12-37-20-28 29 3-13z"
        />
        <path fill="#59405c" d="M0 114Q83 89 205 155T600 99V230H0z" />
        <path fill="#d5c4d4" d="M0 132Q106 129 225 175T600 136V230H0z" />
        <use href="#pine" transform="translate(525 72) scale(1.2)" />
        <use href="#pine" transform="translate(487 111) scale(.8)" />
        <use href="#house" transform="translate(320 156) scale(.6)" />
        <use href="#house" transform="translate(384 135)" />
        <path fill="#f8e6df" d="M0 195Q128 145 263 181T600 151V230H0z" />
        <path
          fill="#e4cdd2"
          d="M411 183q-64 9-32 22t-40 25h65q31-14-3-26t17-21z"
        />
        <use href="#pine" transform="translate(106 116) scale(.72)" />
        <use href="#pine" transform="translate(55 61) scale(1.4)" />
        <use href="#pine" transform="translate(575 94) scale(1.35)" />
        <g className="flakes" fill="white">
          {Array.from({ length: 38 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 137) % 600}
              cy={(i * 73) % 188}
              r={1 + (i % 3) * 0.65}
            />
          ))}
        </g>
      </svg>
    </div>
  );
}
