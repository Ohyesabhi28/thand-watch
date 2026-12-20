export function Forecast({ w, city }) {
  const [temp, feels, low] = w.values;
  const code = w.code;
  const snow = [71, 73, 75, 77, 85, 86].includes(code);
  const rain = code >= 51 && !snow;
  const cloudy = code > 0 || code == null;
  const label =
    code == null
      ? "Local forecast"
      : snow
        ? "Snow"
        : code >= 95
          ? "Thunderstorms"
          : rain
            ? "Rain"
            : code >= 45
              ? "Fog"
              : code === 0
                ? "Clear"
                : code === 3
                  ? "Overcast"
                  : "Partly cloudy";
  return (
    <>
      <div className="conditions">
        <svg aria-hidden="true" viewBox="0 0 85 78">
          {w.night ? (
            <path fill="#aba3cd" d="M60 4a22 22 0 1 0 21 31A28 28 0 0 1 60 4" />
          ) : (
            <g className="daylight">
              <circle
                cx="53"
                cy="30"
                r="17"
                fill="#ffca74"
                stroke="#e68b41"
                strokeWidth="3"
              />
              {Array.from({ length: 12 }, (_, i) => (
                <path
                  key={i}
                  transform={"rotate(" + i * 30 + " 53 30)"}
                  d="M53 3v5"
                  stroke="#e68b41"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              ))}
            </g>
          )}
          {cloudy && (
            <path
              className="cloud"
              d="M17 62C-3 61 2 37 17 39C22 17 51 22 51 39C73 39 68 63 55 62Z"
              stroke="#916e82"
              strokeWidth="4"
              fill="#fffafa"
            />
          )}
          {(rain || snow) &&
            [18, 33, 48].map((x) =>
              snow ? (
                <circle key={x} fill="#8679ab" cx={x} cy="70" r="3" />
              ) : (
                <path
                  key={x}
                  stroke="#7199bc"
                  strokeWidth="3"
                  d={"M" + x + " 66l-4 9"}
                />
              ),
            )}
        </svg>
        <div>
          <b>Today in {city}</b>
          <strong>{temp}°C</strong>
          <small>{label}</small>
        </div>
      </div>
      <div className="advice">
        <b>
          {w.cold
            ? "Cold outlook"
            : feels >= 30
              ? "Warm conditions"
              : rain
                ? "Wet weather"
                : "Mild outlook"}
        </b>
        <div>
          {w.cold
            ? "Are you warm enough? Let us know how you feel."
            : rain
              ? "Is it dry and comfortable where you are?"
              : "How are you feeling today?"}
        </div>
        <small>
          Feels like {feels}° · Low {low}° ·{" "}
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Open-Meteo
          </a>
        </small>
      </div>
    </>
  );
}
