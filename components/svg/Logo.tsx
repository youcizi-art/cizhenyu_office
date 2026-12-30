import * as React from "react";
import type { SVGProps } from "react";

const SvgLogo = (props: SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 512 512"
    fill="none"
    {...props}
  >
    <defs>
      <linearGradient
        id="logo-ring-blue"
        x1="256"
        y1="20"
        x2="256"
        y2="492"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0" stopColor="#06B7F7" />
        <stop offset="0.45" stopColor="#069BEB" />
        <stop offset="1" stopColor="#0678E7" />
      </linearGradient>
      <linearGradient
        id="logo-ring-orange"
        x1="300"
        y1="30"
        x2="420"
        y2="120"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0" stopColor="#FD6F46" />
        <stop offset="0.55" stopColor="#E94234" />
        <stop offset="1" stopColor="#E2322F" />
      </linearGradient>
      <linearGradient
        id="logo-mark-body"
        gradientUnits="userSpaceOnUse"
        x1="5889.13"
        y1="5821.79"
        x2="3749.89"
        y2="1543.28"
      >
        <stop offset="0" stopColor="#0051DE" />
        <stop offset="1" stopColor="#03B5FB" />
      </linearGradient>
      <linearGradient
        id="logo-mark-top"
        gradientUnits="userSpaceOnUse"
        x1="7328.54"
        y1="4380.7"
        x2="8031.04"
        y2="2333.83"
      >
        <stop offset="0" stopColor="#DE2A2B" />
        <stop offset="1" stopColor="#FF6A42" />
      </linearGradient>
      <linearGradient
        id="logo-mark-bottom"
        gradientUnits="userSpaceOnUse"
        x1="7953.96"
        y1="6313.19"
        x2="8570.38"
        y2="8219.38"
      >
        <stop offset="0" stopColor="#07C0FF" />
        <stop offset="1" stopColor="#077CF0" />
      </linearGradient>
    </defs>

    <circle cx="256" cy="256" r="245" fill="#FFFFFF" />
    <circle
      cx="256"
      cy="256"
      r="225"
      fill="none"
      stroke="url(#logo-ring-blue)"
      strokeWidth="40"
    />
    <path
      d="M301.3 26.7 A225 225 0 0 1 460.1 177.4"
      fill="none"
      stroke="url(#logo-ring-orange)"
      strokeWidth="40"
      strokeLinecap="butt"
    />

    <g transform="translate(256 256) scale(0.0335) translate(-5583.77 -5583.77)">
      <path
        fill="url(#logo-mark-body)"
        d="M729.51 5583.77c0 0 18.61-181.35 63.95-303.44 45.33-122.09 556.84-1267.26 1784.59-2336.9 1446.52-1260.24 3013.83-1339.7 4762.68-829.53 1149.34 335.34 2250.47 825.76 2429.42 908.5 216.25 99.96 369.71 202.29 369.71 455.73 0 253.44 0 727.77 0 727.77 0 0 18.63 253.45-172.03 488.32-190.68 234.86-462.75 453.45-858.04 306.94-395.29-146.5-2020.63-888.3-3239.07-785.98-1164.65 97.8-1721.65 877.57-1788.88 1368.6 67.23 491.03 624.22 1270.8 1788.88 1368.6 1218.44 102.32 2843.78-639.48 3239.07-785.98 395.29-146.5 667.36 72.09 858.04 306.94 190.67 234.87 172.03 488.32 172.03 488.32 0 0 0 474.33 0 727.77 0 253.44-153.46 355.77-369.71 455.73-178.95 82.74-1280.08 573.15-2429.42 908.5-1748.85 510.17-3316.16 430.71-4762.68-829.53-1227.74-1069.64-1739.26-2214.81-1784.59-2336.9-45.34-122.09-63.95-303.44-63.95-303.44z"
      />
      <path
        fill="url(#logo-mark-top)"
        d="M8031.04 2333.83c870.1 298.63 1596.68 622.71 1739.11 688.56 216.25 99.96 369.71 202.29 369.71 455.73 0 253.44 0 727.77 0 727.77 0 0 18.63 253.45-172.03 488.32-190.68 234.86-462.75 453.45-858.04 306.94-246.87-91.51-973.52-415.19-1781.22-620.43l-.02-.02c1234.71-678.5 702.49-2046.87 702.49-2046.87z"
      />
      <circle cx="2487.38" cy="4780.19" r="481.32" fill="#FEFEFE" />
      <path
        fill="url(#logo-mark-bottom)"
        d="M8031.04 8833.7c870.1-298.63 1596.68-622.71 1739.11-688.56 216.25-99.96 369.71-202.29 369.71-455.73 0-253.44 0-727.77 0-727.77 0 0 18.63-253.45-172.03-488.32-190.68-234.86-462.75-453.45-858.04-306.94-246.87 91.51-973.52 415.19-1781.22 620.43l-.02.02c1234.71 678.5 702.49 2046.87 702.49 2046.87z"
      />
    </g>
  </svg>
);

export default SvgLogo;
