/** Des couches vides, à la place du contenu qui arrive. */
export function LoadingText() {
  return (
    <div role="status" className="mt-10 grid gap-1">
      <span className="sr-only">Chargement…</span>
      {["h-24", "h-10", "h-16", "h-7"].map((height) => (
        <div key={height} className={`skeleton bg-surface ${height}`} />
      ))}
    </div>
  );
}
