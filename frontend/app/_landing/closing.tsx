import { ArrowRight, ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Brand } from "../brand";
import { LAW } from "./law";

const PHOTOS = [
  ["Démolition", "Anna Frodesiak", "CC0", "https://commons.wikimedia.org/wiki/File:Metal_rebar_reclamation_for_recycling_at_building_demolition_site_-_02.jpg"],
  ["Armatures", "Roman Khadka", "CC0", "https://wordpress.org/photos/photo/9046ae3395/"],
  ["Briques", "Acabashi", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Kelvedon_Hall_reclaimed_brick_stack_Kelvedon_Hatch_Essex_England.jpg"],
  ["Granulats", "ChicagoConcrete", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Crushed_Concrete_Granular_Fill.jpg"],
  ["Pôle urbain, Algérie", "habib kaki", "CC BY 3.0", "https://commons.wikimedia.org/wiki/File:Pole_urbain_%D8%A7%D9%84%D9%82%D8%B7%D8%A8_%D8%A7%D9%84%D8%AD%D8%B8%D8%B1%D9%8A_-_panoramio_(2).jpg"],
] as const;

const NAVIGATION = [
  ["#constat", "Le constat"],
  ["#cadre", "Cadre légal"],
  ["#ecosysteme", "Écosystème"],
  ["#bim", "BIM et IA"],
  ["#materiaux", "Matériaux"],
  ["#tracabilite", "Traçabilité"],
  ["#impact", "Impact"],
] as const;

export function FinalCall() {
  return (
    <section className="relative isolate flex min-h-[44rem] flex-col justify-end overflow-hidden lg:min-h-[min(100svh,58rem)]">
      <Image
        src="/accueil/chantier.webp"
        alt="Immeubles en construction dans un pôle urbain, en Algérie."
        fill
        sizes="(min-width: 1024px) 100vw, 180vw"
        className="-z-10 object-cover object-[55%_50%]"
      />
      <div className="on-dark bg-accent px-5 py-10 text-white sm:px-8 lg:w-[56%] lg:py-14 lg:pr-16 lg:pl-12">
        <h2 className="title">Construisons un avenir où rien ne se perd.</h2>
        <p className="mt-5 max-w-[46ch] text-lg text-pretty">
          Rejoignez un écosystème qui transforme les flux de déchets en nouvelles opportunités.
        </p>
        <Link href="/espace" className="btn mt-8 min-h-13 bg-background px-6 text-base text-foreground hover:bg-surface">
          Découvrir SYMBIOSE
          <ArrowRight aria-hidden className="size-5" />
        </Link>
      </div>
    </section>
  );
}

function External({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="hover:underline">
      {children}
      <ArrowUpRight aria-hidden className="ml-0.5 inline size-3.5" />
      <span className="sr-only">(nouvel onglet)</span>
    </a>
  );
}

export function LandingFooter() {
  return (
    <footer className="on-dark bg-dark text-on-dark">
      <div className="mx-auto max-w-[100rem] px-5 pt-16 pb-10 sm:px-8 lg:px-12 lg:pt-24">
        <div className="grid gap-x-12 gap-y-12 lg:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <Brand />
            <p className="display mt-6 max-w-[18ch] text-3xl font-medium tracking-tight">
              Chaque matériau a une seconde vie.
            </p>
            <p className="mt-4 max-w-[44ch] text-on-dark-muted">
              Plateforme algérienne pour estimer, échanger et suivre les matériaux du bâtiment.
            </p>
          </div>
          <nav aria-label="Pied de page">
            <ul className="grid gap-2.5">
              {NAVIGATION.map(([href, label]) => (
                <li key={href}><a href={href} className="hover:underline">{label}</a></li>
              ))}
              <li><Link href="/login" className="hover:underline">Se connecter</Link></li>
            </ul>
          </nav>
          <div>
            <h2 className="font-medium">Références légales</h2>
            <ul className="mt-3 grid gap-2.5 text-on-dark-muted">
              <li><External href={LAW.text2001}>Loi n° 01-19 du 12 décembre 2001</External></li>
              <li><External href={LAW.text2025}>Loi n° 25-02 du 20 février 2025</External></li>
            </ul>
            <p className="mt-4 max-w-[40ch] text-sm text-on-dark-muted">
              Cette page informe, elle ne donne pas de conseil juridique.
            </p>
          </div>
        </div>
        <details className="mt-14 border-t border-white/20 pt-5 text-sm text-on-dark-muted">
          <summary className="w-fit cursor-pointer text-on-dark">Crédits photo</summary>
          <p className="mt-3 max-w-[75ch]">
            Photos d’illustration recadrées et retouchées en couleur. Les vues de matériaux et la
            maquette sont des images de synthèse.
          </p>
          <ul className="mt-3 grid gap-1.5">
            {PHOTOS.map(([title, author, licence, href]) => (
              <li key={title}>
                <External href={href}>{title}</External>, {author}, {licence}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </footer>
  );
}
