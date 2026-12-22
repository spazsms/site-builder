import type { SVGProps } from "react";

const base = {
  "aria-hidden": true,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
} satisfies SVGProps<SVGSVGElement>;

// The three shape tools' icons, from the design (docs/design/studio-v2/Main.dc.html).
export const RectangleIcon = () => (
  <svg {...base} width="26" height="22" viewBox="0 0 28 24">
    <path d="M7.5 5h13M7.5 19h13M5 7.5v9M23 7.5v9" />
    <g fill="currentColor" stroke="none">
      <circle cx="5" cy="5" r="1.9" />
      <circle cx="23" cy="5" r="1.9" />
      <circle cx="5" cy="19" r="1.9" />
      <circle cx="23" cy="19" r="1.9" />
    </g>
  </svg>
);

export const SphereIcon = () => (
  <svg {...base} width="22" height="22" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="9" />
    <ellipse cx="12" cy="12" rx="9" ry="3.2" />
    <ellipse cx="12" cy="12" rx="3.8" ry="9" />
  </svg>
);

export const FreeFormIcon = () => (
  <svg {...base} width="24" height="22" viewBox="0 0 26 24" strokeLinecap="round">
    <path d="M5.5 14.5C2.5 8 8 3 13 5.2s10.5.8 9.5 7.3-6 4.3-9.3 6.5c-2.6 1.7-4.6.6-5.9-1.2" />
    <circle cx="5.7" cy="15" r="1.9" fill="currentColor" stroke="none" />
  </svg>
);
