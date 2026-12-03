import PhotoImg from './PhotoImg';

/* WhatsApp-style collage: up to 4 tiles, the 4th carries "+N" for whatever is left. */
export default function Collage({ photos = [], total, onPick, className = '' }) {
  const n = total ?? photos.length;
  const shown = photos.slice(0, 4);
  const extra = n - 4;
  if (!shown.length) return <span className={`collage empty ${className}`} />;
  return (
    <span className={`collage l${shown.length} ${className}`}>
      {shown.map((p, i) => {
        const inner = (
          <>
            <PhotoImg photo={p} badge={i === 3 && extra > 0 ? 'none' : 'md'} />
            {i === 3 && extra > 0 && <span className="collage-more">+{extra}</span>}
          </>
        );
        return onPick ? (
          <button key={p.id} type="button" className="collage-cell" aria-label={i === 3 && extra > 0 ? `Open photo ${i + 1} and ${extra} more` : `Open photo ${i + 1}`}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onPick(i); }}>{inner}</button>
        ) : (
          <span key={p.id} className="collage-cell">{inner}</span>
        );
      })}
    </span>
  );
}
