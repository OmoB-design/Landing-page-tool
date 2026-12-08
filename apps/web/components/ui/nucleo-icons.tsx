import type { SVGProps } from "react";

// Icons from Nucleo UI (owner, 2026-12-08: new icons come from Nucleo UI, D155). Each keeps
// Nucleo's 18 px grid and 1.5 px stroke in currentColor (1.33 px at 16 px, as the Figma icons);
// the caller's class sets the size. Import them through ./icons.ts, by their meaning.

type IconProps = SVGProps<SVGSVGElement>;

/** Experiment (Nucleo UI: flask): split tests. */
export function ExperimentIcon(props: IconProps) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden
      {...props}
    >
      <g
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="5.068" y1="11.25" x2="12.932" y2="11.25" />
        <path d="M7.25,1.75V7l-3.628,7.065c-.513,.998,.212,2.185,1.334,2.185H13.044c1.122,0,1.847-1.187,1.334-2.185l-3.628-7.065V1.75" />
        <line x1="5.75" y1="1.75" x2="12.25" y2="1.75" />
      </g>
    </svg>
  );
}
