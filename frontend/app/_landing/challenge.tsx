import Image from "next/image";

const ISSUES = [
  ["Des flux dispersés", "Chaque chantier cherche ses propres débouchés, un appel après l’autre."],
  ["Des matériaux mal connus", "Sans inventaire avant la démolition, ce qui est réemployable part avec le reste."],
  ["Pas de trace commune", "Bons papier, messages, tableaux : il est difficile de dire où un chargement est arrivé."],
  ["Des acteurs mal coordonnés", "Vendeur, transporteur et usine n’ont ni le même calendrier, ni les mêmes informations."],
  ["De la valeur perdue", "Un matériau qui pourrait se vendre devient un coût d’évacuation."],
  ["Un poids pour l’environnement", "Ce qui n’est pas valorisé va en décharge, et il faut extraire de la matière neuve pour le remplacer."],
] as const;

export function Challenge() {
  return (
    <section id="constat" className="on-dark bg-dark text-on-dark">
      <div className="grid lg:grid-cols-[1fr_58%]">
        <div className="flex flex-col justify-end px-5 pt-20 pb-10 sm:px-8 lg:py-20 lg:pr-0 lg:pl-12">
          <h2 className="title reveal relative z-[1] lg:-mr-40 xl:-mr-56">
            La matière existe. Ce&nbsp;qui manque, c’est l’information.
          </h2>
        </div>
        <figure className="relative">
          <div className="relative aspect-[4/3] overflow-hidden lg:aspect-[8/7]">
            <Image
              src="/accueil/demolition.webp"
              alt="Des ouvriers récupèrent à la main les armatures d’un immeuble en cours de démolition."
              fill
              sizes="(min-width: 1024px) 58vw, 100vw"
              className="drift object-cover"
            />
            <div aria-hidden className="absolute inset-0 bg-dark/35 lg:bg-[linear-gradient(90deg,var(--basalt),transparent_55%)]" />
          </div>
        </figure>
      </div>
      <dl className="mx-auto grid max-w-[100rem] gap-x-12 px-5 pt-14 pb-24 sm:grid-cols-2 sm:px-8 lg:grid-cols-3 lg:px-12 lg:pt-20 lg:pb-32">
        {ISSUES.map(([title, text]) => (
          <div key={title} className="reveal border-t border-white/25 pt-4 pb-10">
            <dt className="display text-xl font-medium tracking-tight">{title}</dt>
            <dd className="mt-2 max-w-[42ch] text-on-dark-muted">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
