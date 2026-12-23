import Link from "next/link";

/** Le C de CIRKON autour de sa carotte : la matière reste dans la boucle. */
export function BrandMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 29 29" fill="currentColor" aria-hidden className={`flex-none ${className}`}>
      <path d="M0 0H29V9H24V5H5V24H24V20H29V29H0Z" />
      <path d="M11 11H18V18H11Z" />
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
      CIRKON
    </Link>
  );
}
