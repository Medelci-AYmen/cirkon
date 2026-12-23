"use client";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto w-full max-w-md px-5 py-20">
      <h1 className="text-2xl font-medium tracking-tight">La page n’a pas pu s’afficher</h1>
      <p className="mt-3 text-muted">
        Vérifiez que le backend est démarré, puis réessayez.
      </p>
      <button
        onClick={() => retry()}
        className="btn btn-primary mt-6"
      >
        Réessayer
      </button>
    </main>
  );
}
