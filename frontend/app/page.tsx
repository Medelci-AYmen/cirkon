import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { getUser, SESSION_COOKIE } from "@/lib/session";
import { Bim } from "./_landing/bim";
import { Challenge } from "./_landing/challenge";
import { FinalCall, LandingFooter } from "./_landing/closing";
import { Ecosystem } from "./_landing/ecosystem";
import { LandingHeader } from "./_landing/header";
import { Hero } from "./_landing/hero";
import { Impact } from "./_landing/impact";
import { Law } from "./_landing/law";
import { Marketplace } from "./_landing/marketplace";
import { Traceability } from "./_landing/traceability";
import "./_landing/landing.css";

const title = "SYMBIOSE | Les matériaux du BTP ont une seconde vie";
const description =
  "Estimez les déchets d’un bâtiment depuis son modèle BIM, trouvez un acheteur et suivez chaque chargement jusqu’à la pesée. Plateforme algérienne d’économie circulaire du BTP.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website", locale: "fr_DZ", siteName: "SYMBIOSE" },
};

const ACCOUNT = "btn btn-secondary btn-sm whitespace-nowrap";

async function AccountLink() {
  const connected = (await cookies()).has(SESSION_COOKIE);
  // La page d'accueil doit s'afficher même si le backend est arrêté.
  const user = connected ? await getUser().catch(() => null) : null;
  return user ? (
    <Link href={`/${user.role}`} className={ACCOUNT}>Mon espace</Link>
  ) : (
    <Link href="/login" className={ACCOUNT}>Se connecter</Link>
  );
}

export default function LandingPage() {
  return (
    <div className="landing">
      <a href="#contenu" className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-20">
        Aller au contenu
      </a>
      <LandingHeader
        account={
          <Suspense fallback={<Link href="/login" className={ACCOUNT}>Se connecter</Link>}>
            <AccountLink />
          </Suspense>
        }
      />
      <main id="contenu" tabIndex={-1} className="outline-none">
        <Hero />
        <Challenge />
        <Law />
        <Ecosystem />
        <Bim />
        <Marketplace />
        <Traceability />
        <Impact />
        <FinalCall />
      </main>
      <LandingFooter />
    </div>
  );
}
