import { useId } from "react";

const BUBBLE = "M16 3C23.2 3 29 8.4 29 15S23.2 27 16 27c-1.7 0-3.3-.3-4.8-.8L5 29l1.6-5.6C4.4 21.2 3 18.3 3 15 3 8.4 8.8 3 16 3Z";
const WAVE = "M0 17.5c4-2.6 8-2.6 12 0s8 2.6 12 0 8-2.6 12 0V32H0Z";

function Mark({ uid }: { uid: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${uid}g`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="rgb(160,224,171)" />
          <stop offset=".5" stopColor="rgb(255,172,46)" />
          <stop offset="1" stopColor="rgb(165,45,37)" />
        </linearGradient>
        <clipPath id={`${uid}c`}><path d={BUBBLE} /></clipPath>
      </defs>
      <path d={BUBBLE} fill="currentColor" fillOpacity=".07" />
      <g clipPath={`url(#${uid}c)`}><path d={WAVE} fill={`url(#${uid}g)`} /></g>
      <path d={BUBBLE} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M9.2 9.6c1.4-1.5 3.3-2.4 5.4-2.6" fill="none" stroke="currentColor" strokeOpacity=".55" strokeWidth="1.4" strokeLinecap="round" />
    </>
  );
}

/** Svar lockup: liquid speech-bubble mark + monoline wordmark. Colour follows `currentColor`. */
export default function Logo({ height = 28, markOnly = false }: { height?: number; markOnly?: boolean }) {
  const uid = useId().replace(/:/g, "");
  if (markOnly) {
    return <svg viewBox="0 0 32 32" height={height} role="img" aria-label="Svar"><Mark uid={uid} /></svg>;
  }
  return (
    <svg viewBox="0 0 106 32" height={height} role="img" aria-label="Svar">
      <Mark uid={uid} />
      <g transform="translate(42 -4.6) scale(1.17)" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 14.6C9 12.9 7.6 12 5.8 12 3.8 12 2.4 13.1 2.4 14.7c0 1.6 1.4 2.3 3.6 2.8 2.4.5 4.2 1.3 4.2 3.4 0 1.9-1.8 3.1-4.2 3.1-2.1 0-3.6-1-4.4-2.6" />
        <path d="M14.2 12l5.4 12 5.4-12" />
        <path d="M40 12v12M40 18a6 6 0 1 1-12 0 6 6 0 1 1 12 0Z" />
        <path d="M45 24V12m0 5.4c0-3.3 2.2-5.4 5.4-5.4" />
      </g>
    </svg>
  );
}
