import { ArrowUpRight } from "lucide-react";

export const LAW = {
  text2001: "https://www.joradp.dz/FTP/JO-FRANCAIS/2001/F2001077.pdf",
  text2025: "https://www.joradp.dz/FTP/JO-FRANCAIS/2025/F2025012.pdf",
};

/** Colonne de gauche : citations exactes de l'article 2. Colonne de droite : la plateforme. */
const PRINCIPLES = [
  [
    "la prévention et la réduction de la production et de la nocivité des déchets à la source",
    "L’estimation donne les quantités avant la démolition. Un surplus de chantier peut être revendu avant de devenir un déchet.",
  ],
  [
    "l’organisation du tri, de la collecte, du transport et du traitement des déchets",
    "Un lot contient un seul matériau. Le transport est négocié et suivi, trajet par trajet.",
  ],
  [
    "la valorisation des déchets par leur réemploi, leur recyclage ou toute autre action visant à obtenir, à partir de ces déchets, des matériaux réutilisables ou de l’énergie",
    "Les lots sont proposés aux usines et aux constructeurs qui peuvent les utiliser.",
  ],
  [
    "le traitement écologiquement rationnel des déchets",
    "Hors de la plateforme : le traitement relève des installations et des procédures prévues par la loi.",
  ],
] as const;

function Source({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="link inline-flex items-baseline gap-1">
      {children}
      <ArrowUpRight aria-hidden className="size-3.5 self-center" />
      <span className="sr-only">(PDF, nouvel onglet)</span>
    </a>
  );
}

export function Law() {
  return (
    <section id="cadre" className="bg-background">
      <div className="mx-auto max-w-[100rem] px-5 py-24 sm:px-8 lg:px-12 lg:py-36">
        <h2 className="title reveal max-w-[20ch]">
          Une économie circulaire qui s’inscrit dans le cadre réglementaire algérien.
        </h2>

        <div className="mt-14 grid gap-x-16 gap-y-10 lg:mt-20 lg:grid-cols-[20rem_1fr]">
          <div className="reveal self-start">
            <p className="font-mono text-[clamp(3.5rem,7vw,6rem)] leading-none font-medium tracking-[-0.06em]">
              01-19
            </p>
            <p className="mt-4 font-medium">
              Loi n° 01-19 du 12 décembre 2001 relative à la gestion, au contrôle et à l’élimination
              des déchets
            </p>
            <p className="mt-3 text-sm text-muted">
              Modifiée et complétée par la loi n° 25-02 du 20 février 2025, qui y fait entrer
              l’économie circulaire.
            </p>
            <ul className="mt-5 grid gap-2 text-sm">
              <li><Source href={LAW.text2001}>Journal officiel n° 77, 2001</Source></li>
              <li><Source href={LAW.text2025}>Journal officiel n° 12, 2025</Source></li>
            </ul>
          </div>

          <div>
            <div aria-hidden className="hidden gap-10 border-b border-foreground pb-3 text-sm font-medium md:grid md:grid-cols-[1.25fr_1fr]">
              <p>Ce que dit la loi (article 2)</p>
              <p>Ce que fait SYMBIOSE</p>
            </div>
            <ol className="max-md:border-t max-md:border-foreground">
              {PRINCIPLES.map(([quote, answer]) => (
                <li key={quote} className="reveal grid gap-x-10 gap-y-4 border-b border-line py-7 md:grid-cols-[1.25fr_1fr]">
                  <div>
                    <p className="mb-1 text-sm font-medium md:sr-only">Ce que dit la loi</p>
                    <blockquote cite={LAW.text2001} className="text-pretty text-lg leading-snug lg:text-xl">
                      « {quote} »
                    </blockquote>
                  </div>
                  <div className="self-start max-md:border-l-2 max-md:border-copper max-md:pl-4">
                    <p className="mb-1 text-sm font-medium md:sr-only">Ce que fait SYMBIOSE</p>
                    <p className="max-w-[48ch] text-muted">{answer}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-7 max-w-[68ch] text-sm text-muted">
              SYMBIOSE est un outil de travail. Il ne garantit pas la conformité d’un chantier et ne
              remplace aucune démarche, autorisation ou déclaration officielle. Le texte publié au
              Journal officiel fait foi.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
