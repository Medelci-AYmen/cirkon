import Link from "next/link";

/** Deux pièces emboîtées, comme un assemblage à mi-bois. Leur vide dessine un S. */
export function BrandMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 29 29" fill="currentColor" aria-hidden className={`flex-none ${className}`}>
      <path d="M0 0H29V5H5V16H21V21H0Z" />
      <path d="M8 8H29V29H0V24H24V13H8Z" />
    </svg>
  );
}

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      translate="no"
      className="display inline-flex items-center gap-3 text-lg font-semibold tracking-wide"
    >
      <BrandMark />
      SYMBIOSE
    </Link>
  );
}
