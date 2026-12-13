import { useId } from "react";
import { levels, type Level } from "@/lib/juniorPassport";

const finishes = {
  Bronze: ["#713412", "#cc7742", "#ffe1b4", "#a64f27"],
  Argent: ["#496074", "#9cabb8", "#ffffff", "#71879b"],
  Or: ["#915103", "#e9aa24", "#fff6ad", "#c47e06"],
};

export default function Medal({ level }: { level: Level }) {
  const id = useId();
  const [edge, base, highlight, shade] = finishes[level];
  const metal = `url(#${id})`;
  const rank = levels.indexOf(level) + 1;
  return (
    <svg aria-hidden="true" viewBox="0 0 96 105" width="72" height="79">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2=".86" y2="1">
          {[edge, base, highlight, base, shade, highlight, base].map(
            (color, index) => (
              <stop key={index} offset={index / 6} stopColor={color} />
            ),
          )}
        </linearGradient>
        <linearGradient id={id + "face"} x2=".5" y2="1">
          <stop stopColor="#497057" />
          <stop offset="1" stopColor="#122e25" />
        </linearGradient>
      </defs>
      <path
        d="M25 66 9 101l18-6 8 9 13-32 13 32 8-9 18 6-16-35Z"
        fill="#214837"
      />
      <path d="m19 97 12-26m46 26L65 71" stroke={base} strokeWidth="3" />
      <circle cx="48" cy="47" r="44" fill={edge} />
      <circle cx="48" cy="45" r="43" fill={metal} stroke={edge} />
      <circle
        cx="48"
        cy="45"
        r="39"
        fill="none"
        stroke={edge}
        strokeWidth="2.5"
        strokeDasharray="1.1 3"
        opacity=".72"
      />
      <circle
        cx="48"
        cy="45"
        r="35"
        fill={`url(#${id + "face"})`}
        stroke={edge}
      />
      <circle cx="48" cy="45" r="33.5" fill="none" stroke={highlight} />
      <g fill={metal}>
        {Array.from({ length: rank }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${(i - (rank - 1) / 2) * 26} 48 45)`}
            d="m48 14 1.6 3.5 3.9.4-2.9 2.7.8 3.8-3.4-2-3.4 2 .8-3.8-2.9-2.7 3.9-.4Z"
          />
        ))}
        <path d="M44 29h3v26h-3zm3 0 17 6-17 7zM30 58q13-11 35-1-16-3-24 4z" />
        <circle cx="56" cy="58" r="3" fill={highlight} />
        {[1, -1].map((side) => (
          <g transform={`translate(48 45) scale(${side} 1)`} key={side}>
            <path
              d="M0 27Q-28 23-26-7"
              stroke={base}
              strokeWidth="1.5"
              fill="none"
            />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <path
                key={i}
                transform={`rotate(${i * 15 - 4})`}
                d="M-4 27q-7-1-8-7 6 1 8 7m0 0q-7-2-10 1 6 4 10-1"
              />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
}
