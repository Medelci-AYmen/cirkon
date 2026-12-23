import Image from "next/image";

/** Échantillon du matériau : une image par code, dans public/materiaux. */
export function MaterialSample({
  code,
  sizes,
  close = false,
  className = "",
}: {
  code: string;
  sizes: string;
  /** Cadrage serré, pour les petites vignettes. */
  close?: boolean;
  className?: string;
}) {
  return (
    <span className={`block overflow-hidden bg-surface ${className}`}>
      <Image
        src={`/materiaux/${code.toLowerCase()}.webp`}
        alt=""
        width={960}
        height={560}
        sizes={sizes}
        className={`size-full object-cover ${close ? "scale-125 sm:scale-150" : ""}`}
      />
    </span>
  );
}
