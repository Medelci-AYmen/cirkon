"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Brand } from "../brand";

const LINKS = [
  ["#ecosysteme", "Écosystème"],
  ["#bim", "BIM et IA"],
  ["#materiaux", "Matériaux"],
  ["#tracabilite", "Traçabilité"],
  ["#cadre", "Cadre légal"],
] as const;

/** `account` : le lien vers l'espace, calculé par le serveur. */
export function LandingHeader({ account }: { account: ReactNode }) {
  const menu = useRef<HTMLDialogElement>(null);
  const [solid, setSolid] = useState(false);

  useEffect(() => {
    const update = () => setSolid(window.scrollY > 24);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-10 transition-colors duration-300 ${solid ? "bg-background" : ""}`}
    >
      <div className="mx-auto flex h-16 max-w-[100rem] items-center gap-8 px-5 sm:px-8 lg:px-12">
        <Brand />
        <nav aria-label="Sections" className="ml-auto hidden lg:block">
          <ul className="flex gap-7 text-[0.9375rem]">
            {LINKS.map(([href, label]) => (
              <li key={href}>
                <a href={href} className="py-2 decoration-copper decoration-2 underline-offset-8 hover:underline">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto lg:ml-0">{account}</div>
        <button
          type="button"
          aria-label="Ouvrir le menu"
          onClick={() => menu.current?.showModal()}
          className="-mr-2 grid size-11 cursor-pointer place-items-center lg:hidden"
        >
          <Menu aria-hidden className="size-6" />
        </button>
      </div>
      <dialog
        ref={menu}
        aria-label="Menu"
        className="on-dark m-0 h-dvh max-h-none w-full max-w-none bg-dark px-5 text-on-dark backdrop:bg-transparent sm:px-8"
      >
        <div className="flex h-16 items-center justify-between">
          <Brand />
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => menu.current?.close()}
            className="-mr-2 grid size-11 cursor-pointer place-items-center"
          >
            <X aria-hidden className="size-6" />
          </button>
        </div>
        <ul className="mt-8 divide-y divide-white/20 border-y border-white/20">
          {LINKS.map(([href, label]) => (
            <li key={href}>
              <a
                href={href}
                onClick={() => menu.current?.close()}
                className="display block py-4 text-3xl font-medium tracking-tight"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
        <Link href="/espace" className="btn btn-primary mt-8 w-full">
          Accéder à la plateforme
        </Link>
      </dialog>
    </header>
  );
}
