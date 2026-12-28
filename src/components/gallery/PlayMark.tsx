/** A play mark on a round patch of cloth, sewn on. */
export const PlayMark = ({ className }: { className: string }) => (
  <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
    <circle cx="28" cy="28" r="28" fill="#2A1242" />
    <circle cx="28" cy="28" r="24" stroke="#F5CE47" strokeWidth="1.5" strokeDasharray="4.4 3.14" />
    <path d="M23 18.6v18.8L38.4 28z" fill="#FBF6E9" stroke="#FBF6E9" strokeWidth="2.5" strokeLinejoin="round" />
  </svg>
);
