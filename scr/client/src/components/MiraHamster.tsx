import { useId } from "react";

export default function MiraHamster({ waving }: { waving: boolean }) {
  const id = useId();
  const fur = "url(#" + id + "-fur)";
  return (
    <svg
      className="mira-hamster"
      data-waving={waving}
      aria-hidden="true"
      viewBox="0 0 120 120"
      fill="none"
      stroke="#69381f"
      strokeWidth="2.4"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <radialGradient id={id + "-fur"} cx="45%" cy="25%" r="78%">
          <stop stopColor="#ffda91" />
          <stop offset=".68" stopColor="#f5a34d" />
          <stop offset="1" stopColor="#da773d" />
        </radialGradient>
      </defs>
      <ellipse
        cx="60"
        cy="111"
        rx="35"
        ry="5"
        fill="#442515"
        opacity=".2"
        stroke="none"
      />
      <g className="mira-hamster-body">
        <ellipse cx="43" cy="106" rx="11" ry="6" fill="#ffbd9e" />
        <ellipse cx="77" cy="106" rx="11" ry="6" fill="#ffbd9e" />
        <path d="M37 62Q15 109 60 107Q105 109 83 62Z" fill={fur} />
        <ellipse cx="60" cy="89" rx="19" ry="16" fill="#fff4d9" stroke="none" />
        <g className="mira-hamster-head">
          {[32, 88].map((x) => (
            <g key={x}>
              <circle cx={x} cy="26" r="15" fill={fur} />
              <circle
                cx={x}
                cy="26"
                r="9"
                fill="#f59487"
                stroke="#bc603c"
                strokeWidth="1.5"
              />
            </g>
          ))}
          <path
            d="M52 17Q47 10 56 13Q62 5 68 10L65 16C86 16 97 28 101 42C118 73 88 81 60 81S2 73 19 42Q25 20 52 17Z"
            fill={fur}
          />
          <path
            d="M17 54Q28 42 43 51Q51 54 55 44Q60 37 65 44Q69 54 77 51Q92 42 103 54C106 72 85 79 60 79S14 72 17 54Z"
            fill="#fff5df"
            stroke="none"
          />
          {[39, 81].map((x) => (
            <g key={x} stroke="none">
              <ellipse
                cx={x < 60 ? 30 : 90}
                cy="58"
                rx="8"
                ry="4.5"
                fill="#ffa897"
              />
              <ellipse cx={x} cy="45" rx="6.7" ry="8" fill="#342016" />
              <circle cx={x - 2} cy="42" r="2.6" fill="white" />
              <circle cx={x + 2} cy="48" r="1.2" fill="#ffc887" />
            </g>
          ))}
          <path d="M54 57Q60 71 66 57" fill="#f48580" />
          <path d="M49 55Q54 61 60 54Q66 61 71 55" fill="#fff5df" />
          <path
            d="M56 51Q60 48 64 51Q60 58 56 51Z"
            fill="#f4877b"
            strokeWidth="1.5"
          />
        </g>
        <path d="M40 79L60 90L80 79" stroke="#bc7827" />
        <path
          d="M60 99L51 90Q47 81 56 82L60 85L64 82Q73 81 69 90Z"
          fill="#047965"
          stroke="#f6c556"
          strokeWidth="2.6"
        />
        <path d="M54 86L59 89L56 91Z" fill="#bdffe4" stroke="none" />
        <path d="M84 78C98 90 84 101 75 92Q69 85 84 78Z" fill={fur} />
        <g className="mira-hamster-paw">
          <path d="M36 78C22 90 36 101 45 92Q51 85 36 78Z" fill={fur} />
          <g fill="#ffaf9b" stroke="none">
            <ellipse cx="37" cy="86" rx="4" ry="3" />
            <circle cx="36" cy="91" r="1.5" />
            <circle cx="41" cy="90" r="1.5" />
            <circle cx="43" cy="86" r="1.5" />
          </g>
        </g>
      </g>
      <path
        d="M105 15L107 22L113 24L107 26L105 33L103 26L97 24L103 22Z"
        fill="#ffdc79"
        stroke="#fff3d2"
        strokeWidth="1.4"
      />
    </svg>
  );
}
