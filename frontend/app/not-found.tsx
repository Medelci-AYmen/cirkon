import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-md px-5 py-20">
      <h1 className="text-2xl font-medium tracking-tight">Page introuvable</h1>
      <p className="mt-3 text-muted">Cette page n’existe pas ou n’est plus disponible.</p>
      <p className="mt-6 flex gap-6">
        <Link href="/espace" className="link">Mon espace</Link>
        <Link href="/" className="link">Accueil</Link>
      </p>
    </div>
  );
}
