import type { Metadata } from "next";
import { Brand } from "../brand";
import { CoreSample } from "./core-sample";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion | SYMBIOSE" };

export default function LoginPage() {
  return (
    <main className="grid flex-1 grid-rows-[auto_1fr] lg:grid-cols-[1.5fr_1fr] lg:grid-rows-1">
      <section className="relative flex flex-col overflow-hidden bg-dark px-5 py-6 text-on-dark sm:px-10 lg:h-dvh lg:px-14 lg:py-12">
        <Brand />
        <h2 className="mt-8 max-w-[62%] text-3xl font-medium tracking-tight sm:text-4xl lg:mt-auto lg:max-w-[calc(100%-34dvh-0.5rem)] lg:text-4xl xl:max-w-[calc(100%-34dvh-5.5rem)] xl:text-5xl">
          Un bâtiment démoli est un stock de matériaux.
        </h2>
        <p className="mt-6 hidden max-w-[min(34ch,calc(100%-34dvh-0.5rem))] text-on-dark-muted lg:block">
          Estimez-le depuis le BIM, proposez-le aux factories, suivez-le jusqu’à la pesée.
        </p>
        <CoreSample />
      </section>
      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <h1 className="text-4xl font-medium tracking-tight">Connexion</h1>
          <p className="mt-2 text-muted">Choisissez votre espace.</p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
