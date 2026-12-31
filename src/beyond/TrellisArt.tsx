// Garden tokens and Bramble, a blackberry vine worm. All pieces share one
// pair of SVG symbols, even on a full board.
export function TrellisArt() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <defs>
        <linearGradient id="bf-petal" x2="0" y2="1">
          <stop stopColor="#fff6a8" />
          <stop offset=".45" stopColor="#ffcd38" />
          <stop offset="1" stopColor="#ff851f" />
        </linearGradient>
        <radialGradient id="bf-pulp" cx=".43" cy=".25" r=".78">
          <stop stopColor="#fffadc" />
          <stop offset=".7" stopColor="#fff194" />
          <stop offset="1" stopColor="#ffbf48" />
        </radialGradient>
        <linearGradient id="bf-violet" x2=".25" y2="1">
          <stop stopColor="#e7bfff" />
          <stop offset=".45" stopColor="#b67df4" />
          <stop offset="1" stopColor="#7336b7" />
        </linearGradient>
        <linearGradient id="bf-green" x2="0" y2="1">
          <stop stopColor="#e8fa8f" />
          <stop offset=".45" stopColor="#93dc56" />
          <stop offset="1" stopColor="#3da967" />
        </linearGradient>
        <symbol id="bf-flower" viewBox="0 0 100 100">
          {Array.from({ length: 9 }, (_, i) => (
            <ellipse
              key={i}
              cx="50"
              cy="29"
              rx="15.7"
              ry="26.2"
              fill="url(#bf-petal)"
              stroke="#ffab26"
              strokeWidth="1.6"
              transform={'rotate(' + i * 40 + ' 50 50)'}
            />
          ))}
          <circle cx="50" cy="51" r="31.5" fill="url(#bf-pulp)" stroke="#fca536" strokeWidth="3" />
          {[34, 66].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="50" rx="4.9" ry="6.6" fill="#522b35" />
              <circle cx={x - 1.2} cy="47" r="1.9" fill="white" />
              <ellipse cx={x * 1.26 - 13} cy="59" rx="5" ry="3.5" fill="#ffa380" />
            </g>
          ))}
          <path
            d="M43 56q7 11 14 0"
            fill="none"
            stroke="#562a33"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </symbol>
        <symbol id="bf-bramble" viewBox="0 0 100 100">
          <path
            d="M48 24 Q43 8 24 8Q26 25 48 29M48 24Q57 2 79 9Q71 28 50 28"
            fill="url(#bf-green)"
            stroke="#3d945b"
            strokeWidth="3"
          />
          <path
            d="M12 50Q3 24 11 16Q24 18 32 29Q51 22 68 29Q77 18 89 16Q95 25 88 49Q102 93 50 95Q-2 93 12 50"
            fill="url(#bf-violet)"
            stroke="#e6bcff"
            strokeWidth="2.7"
          />
          <path d="M16 26L27 34L17 39M84 26L73 34L83 39" fill="#ffafcf" />
          {[31, 69].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="55" rx="9" ry="10.7" fill="#48285c" />
              <circle cx={x - 2} cy="51" r="3.5" fill="#fff1b0" />
            </g>
          ))}
          <path d="M37 66Q50 71 63 66Q61 82 50 82Q38 80 37 66" fill="#54255f" />
          <path d="M38 67L43 76L46 68M54 68L57 76L62 67" fill="white" />
          <path d="M24 40L28 38" stroke="white" strokeWidth="4" strokeLinecap="round" />
        </symbol>
      </defs>
    </svg>
  );
}

export function Bramble({ mood }: { mood: 'think' | 'watch' | 'win' | 'lose' }) {
  return (
    <svg
      className="bf-beast"
      viewBox="0 0 210 164"
      aria-label="Bramble, the blackberry vine worm"
      role="img"
      data-mood={mood}
    >
      <ellipse cx="113" cy="151" rx="86" ry="7" fill="#173832" opacity=".18" />
      <g strokeLinejoin="round" strokeWidth="3" stroke="#335343" fill="url(#bf-green)">
        <path d="M173 125Q207 111 195 75Q171 87 173 125" />
        <path d="M173 123Q189 89 157 86Q151 107 173 123" />
        {[
          [173, 127, 19],
          [151, 130, 22],
          [124, 129, 25],
          [95, 128, 27],
          [75, 113, 28],
        ].map(([cx, cy, r]) => (
          <g key={cx}>
            <circle cx={cx} cy={cy} r={r} />
            <ellipse cx={cx + 3} cy={cy - 6} rx="6" ry="3.4" stroke="none" fill="#faffbd" />
          </g>
        ))}
      </g>
      <g className="bf-head" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <g fill="url(#bf-green)" stroke="#305647">
          <path d="M58 49Q21 43 24 11Q58 12 58 49M67 48Q87 4 116 12Q108 44 67 48" />
          <path d="M46 45Q41 19 63 3Q84 20 69 46" />
          <path d="M83 87Q110 68 135 82Q121 101 100 101Q120 109 122 130Q96 132 80 115Q69 136 42 128L48 103" />
        </g>
        <path
          d="M14 75Q2 57 9 33Q29 35 39 45Q65 35 85 45Q98 29 120 31Q125 54 110 73C127 139 -3 135 14 75"
          fill="url(#bf-violet)"
          stroke="#532b6c"
          strokeWidth="4"
        />
        <path d="M16 44L30 52L18 62M109 42L94 51L105 60" fill="#ffaecb" />
        <path d="M51 47Q62 42 73 46L62 56" fill="#fff2fb" opacity=".72" />
        {[34, 85].map((x) => (
          <g key={x}>
            <ellipse cx={x === 34 ? 24 : 96} cy="91" rx="9" ry="5" fill="#ff98bc" />
            {mood === 'win' ? (
              <path
                d={'M' + (x - 10) + ' 77 q10 -19 20 0'}
                fill="none"
                stroke="#40254e"
                strokeWidth="6"
              />
            ) : (
              <g className="bf-eye">
                <ellipse cx={x} cy="76" rx="14" ry="16" fill="#fff5d3" />
                <ellipse
                  cx={x + (mood === 'think' ? -4 : -2)}
                  cy="78"
                  rx="9.7"
                  ry="12.3"
                  fill="#3e2652"
                />
                <circle cx={x - 6} cy="72" r="4.5" fill="white" />
                <circle cx={x + 2} cy="83" r="2" fill="#b597ef" />
              </g>
            )}
          </g>
        ))}
        {mood === 'lose' ? (
          <path d="M50 104Q60 92 70 104" fill="none" stroke="#542654" strokeWidth="4" />
        ) : (
          <g>
            <path d="M43 92Q58 97 76 92Q71 112 59 112Q47 112 43 92" fill="#47254f" />
            <path d="M51 108Q59 99 68 107Q60 115 51 108" fill="#ff889d" />
            <path d="M44 92L51 102L54 94M65 94L68 102L75 92" fill="#fffceb" />
          </g>
        )}
        <path d="M29 53l5 -2M94 63l4 2" stroke="#f9e6ff" opacity=".85" />
      </g>
    </svg>
  );
}

// A flat evening version of the merge meadow, independent of the WebGL scene.
export function Twilight() {
  return (
    <div className="bf-twilight" aria-hidden="true">
      <svg preserveAspectRatio="none" viewBox="0 0 900 360">
        <path d="M0 20Q228 31 416 223T900 34V360H0Z" fill="#699771" opacity=".22" />
        <path d="M0 102Q174 112 339 240T900 90V360H0Z" fill="#47795f" opacity=".5" />
        <path d="M0 132Q457 406 900 151V360H0Z" fill="#315e50" />
        <path d="M0 237Q471 350 900 209V360H0Z" fill="#1d443e" />
      </svg>
      {[0, 1].map((side) => (
        <svg key={side} className="bf-frond" viewBox="0 0 280 335">
          {[
            [36, 48, 1.07],
            [138, 155, 0.8],
            [206, 239, 0.49],
          ].map(([x, y, scale], i) => (
            <g
              key={i}
              transform={
                'translate(' +
                x +
                ' ' +
                y +
                ') scale(' +
                scale +
                ') rotate(' +
                (side ? 7 : -8) +
                ')'
              }
            >
              <path d="M0 0C-56 73 54 161 -20 337" fill="none" stroke="#173e3a" strokeWidth="8" />
              <path
                d="M-15 87Q-21 32 48 45Q31 94 -15 87M-2 125Q-68 122 -70 65Q-20 60 -2 125M1 195Q10 121 94 141Q58 192 1 195M0 246Q-85 237 -86 163Q-3 175 0 246"
                fill="#19423e"
              />
              {Array.from({ length: 6 }, (_, k) => (
                <ellipse
                  key={k}
                  cy="-20"
                  rx="14"
                  ry="21"
                  transform={'rotate(' + k * 60 + ')'}
                  fill={i === 1 ? '#719780' : '#48776a'}
                />
              ))}
              <circle r="15" fill="#bcab72" />
            </g>
          ))}
        </svg>
      ))}
      {[
        [9, 35],
        [18, 53],
        [5, 75],
        [22, 70],
        [12, 61],
        [7, 17],
        [91, 44],
        [83, 62],
        [93, 81],
        [81, 31],
        [96, 57],
        [84, 12],
        [16, 89],
        [72, 93],
        [75, 6],
      ].map(([x, y], i) => (
        <i key={i} style={{ left: x + '%', top: y + '%', animationDelay: -(i % 8) * 0.7 + 's' }} />
      ))}
    </div>
  );
}
