/**
 * Shown when an exercise has no photo yet, or its photo fails to load (#491).
 * A clear dumbbell glyph on the tinted tile, so the slot reads as intentional, not empty.
 */
export default function PhotoFallback() {
  return (
    <span className="photo-fallback" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="44%" height="44%" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />
      </svg>
    </span>
  );
}
