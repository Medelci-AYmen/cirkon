import { ArrowDown, ArrowRight } from "lucide-react";
import { getImageProps } from "next/image";
import Link from "next/link";

const LINES = ["Et si les déchets", "de construction", "devenaient", "les ressources", "de demain ?"];

/** Un vrai modèle BIM, séparé en niveaux : toiture, façade, murs, structure. */
export function Hero() {
  const shared = { alt: "", sizes: "100vw", fetchPriority: "high", loading: "eager" } as const;
  const wide = getImageProps({ ...shared, src: "/accueil/maquette-large.webp", width: 2560, height: 1440 }).props;
  const { srcSet: tall, ...fallback } = getImageProps({
    ...shared,
    src: "/accueil/maquette-haute.webp",
    width: 1080,
    height: 1010,
  }).props;

  return (
    <section className="relative isolate flex flex-col overflow-hidden bg-[#e9dec9] lg:min-h-[max(100svh,40rem)]">
      <picture className="order-last lg:order-none">
        <source media="(min-width: 1024px)" srcSet={wide.srcSet} sizes="100vw" />
        <source srcSet={tall} sizes="100vw" />
        {/* eslint-disable-next-line jsx-a11y/alt-text -- décor, alt vide */}
        <img
          {...fallback}
          className="hero-image mx-auto w-full max-w-3xl [mask-image:linear-gradient(transparent,#000_10%)] lg:absolute lg:inset-0 lg:-z-10 lg:h-full lg:max-w-none lg:object-cover lg:object-[100%_100%] lg:[mask-image:none]"
        />
      </picture>
      <div className="mx-auto flex w-full max-w-[100rem] lg:flex-1 flex-col px-5 pt-24 pb-6 sm:px-8 lg:justify-center lg:px-12 lg:pt-16 lg:pb-10">
        <h1 className="hero-title">
          {LINES.map((line, index) => (
            <span key={line} className="hero-line block" style={{ "--i": index } as React.CSSProperties}>
              {line}{" "}
            </span>
          ))}
        </h1>
        <p className="mt-6 max-w-[42ch] text-pretty sm:text-lg lg:mt-8 lg:max-w-[36ch] xl:max-w-[42ch]">
          SYMBIOSE connecte les acteurs du BTP pour anticiper, valoriser et tracer les matériaux
          issus de la construction et de la démolition.
        </p>
        <div className="mt-7 flex flex-wrap gap-3 lg:mt-9">
          <Link href="/espace" className="btn btn-primary min-h-12 px-5">
            Accéder à la plateforme
            <ArrowRight aria-hidden className="size-4" />
          </Link>
          <a href="#bim" className="btn btn-secondary min-h-12 px-5">
            Voir une estimation
            <ArrowDown aria-hidden className="size-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
