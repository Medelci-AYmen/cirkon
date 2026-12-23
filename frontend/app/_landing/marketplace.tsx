import Image from "next/image";
import { MaterialSample } from "../material-sample";

const SAMPLES = [
  ["CONCRETE", "Béton"],
  ["BRICK", "Brique"],
  ["STEEL", "Acier"],
  ["WOOD", "Bois"],
  ["GLASS", "Verre"],
  ["ALUMINIUM", "Aluminium"],
] as const;

function Photo({ src, alt, sizes, className }: { src: string; alt: string; sizes: string; className: string }) {
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <Image src={src} alt={alt} fill sizes={sizes} className="drift object-cover" />
    </div>
  );
}

function Kind({ title, text, terms }: { title: string; text: string; terms: string }) {
  return (
    <div className="mt-5">
      <h3 className="text-3xl font-medium tracking-tight">{title}</h3>
      <p className="mt-2 max-w-[44ch] text-pretty">{text}</p>
      <p className="mt-3 text-sm text-muted">{terms}</p>
    </div>
  );
}

export function Marketplace() {
  return (
    <section id="materiaux" className="bg-background">
      <div className="mx-auto max-w-[100rem] px-5 py-24 sm:px-8 lg:px-12 lg:py-36">
        <h2 className="title mb-12 lg:hidden">Trois matières, un même marché.</h2>
        <div className="grid gap-x-10 gap-y-16 lg:grid-cols-12">
          <article className="lg:col-span-7">
            <Photo
              src="/accueil/armatures.webp"
              alt="Armatures rouillées dans une fouille en béton, vues de dessus."
              sizes="(min-width: 1024px) 58vw, 100vw"
              className="aspect-[4/3]"
            />
            <Kind
              title="Déchets de chantier"
              text="Béton, acier, verre : ce que l’estimation a trouvé dans le bâtiment, publié en lots d’un seul matériau."
              terms="Vendus par les constructeurs aux usines, à prix négocié."
            />
          </article>
          <div className="flex flex-col gap-16 lg:col-span-5 lg:pl-6">
            <h2 className="title max-lg:hidden">Trois matières, un même marché.</h2>
            <article className="mt-auto">
              <Photo
                src="/accueil/briques.webp"
                alt="Briques de récupération empilées contre un mur."
                sizes="(min-width: 1024px) 40vw, 100vw"
                className="aspect-[5/4]"
              />
              <Kind
                title="Surplus réutilisables"
                text="Acheté, jamais posé, encore bon : le surplus d’un chantier sert au suivant."
                terms="Vendus aux usines et aux autres constructeurs, à prix négocié."
              />
            </article>
          </div>
          <article className="grid items-end gap-x-10 lg:col-span-12 lg:grid-cols-12">
            <div className="max-lg:order-last lg:col-span-4 lg:pb-2">
              <Kind
                title="Matériaux recyclés"
                text="Du béton concassé redevient granulat. L’usine le remet en vente, et la boucle se ferme."
                terms="Vendus par les usines aux constructeurs, à prix fixe."
              />
            </div>
            <Photo
              src="/accueil/granulats.webp"
              alt="Montagne de granulats de béton recyclé, chargés dans un camion."
              sizes="(min-width: 1024px) 66vw, 100vw"
              className="aspect-[16/9] lg:col-span-8"
            />
          </article>
        </div>

        <ul className="mt-20 grid grid-cols-3 gap-x-3 gap-y-6 sm:gap-x-5 lg:grid-cols-6" aria-label="Exemples de matériaux">
          {SAMPLES.map(([code, label]) => (
            <li key={code}>
              <MaterialSample code={code} sizes="(min-width: 1024px) 16vw, 33vw" className="aspect-square w-full" />
              <p className="mt-2 text-sm font-medium">{label}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
