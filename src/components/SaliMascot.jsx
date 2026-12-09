// Sali — WMSU Book's vinta sailboat brand mark & mascot.
export default function SaliMascot({ size, className = '' }) {
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
    >
      <g strokeLinejoin="round" strokeWidth="7">
        <path d="M22 82h76c0 14-14 24-38 24S22 96 22 82z" fill="#8f1d29" stroke="#8f1d29" />
        <path d="M60 18c18 10 32 26 34 56H60z" fill="#f2b134" stroke="#f2b134" />
        <path d="M54 30c-14 12-24 28-28 44h28z" fill="#c62d3b" stroke="#c62d3b" />
        <circle cx="46" cy="92" r="4" fill="#fff" stroke="none" />
        <circle cx="74" cy="92" r="4" fill="#fff" stroke="none" />
      </g>
    </svg>
  );
}
