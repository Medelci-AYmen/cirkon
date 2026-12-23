"use client";

import { useEffect, useRef, useState } from "react";
import type { Anchor } from "./bim-scene";

/** Du haut vers le bas de la maquette. `lift` : le niveau dans la scène 3D. */
const LEVELS = [
  { lift: 3, name: "Toiture", detail: "À vérifier par l’utilisateur" },
  { lift: 2, name: "Façade", detail: "Verre 127 t, aluminium 94,8 t, pierre 56,6 t" },
  { lift: 1, name: "Murs", detail: "Parpaing 334,3 t, plâtre 143,4 t" },
  { lift: 0, name: "Structure", detail: "Béton 2 442,5 t" },
];

type Scene = Awaited<ReturnType<(typeof import("./bim-scene"))["createBimScene"]>>;

export function BimStage() {
  const track = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLLIElement | null)[]>([]);
  const scene = useRef<Scene | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [state, setState] = useState<"waiting" | "ready" | "failed">("waiting");

  useEffect(() => {
    const element = track.current!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let stopped = false;

    /** 0 : bâtiment fermé. 1 : niveaux séparés. */
    function progress() {
      if (still) return 1;
      const { top, height } = element.getBoundingClientRect();
      const share = -top / ((height - window.innerHeight) * 0.75);
      const value = Math.min(Math.max(share, 0), 1);
      return value * value * (3 - 2 * value);
    }

    function place(anchors: Anchor[]) {
      const shown = Math.min(Math.max((progress() - 0.45) / 0.4, 0), 1);
      LEVELS.forEach(({ lift }, index) => {
        const label = labels.current[index];
        if (!label) return;
        label.style.setProperty("--x", `${anchors[lift].x}px`);
        label.style.setProperty("--y", `${anchors[lift].y}px`);
        label.style.setProperty("--shown", String(shown));
      });
    }

    const onScroll = () => scene.current?.setProgress(progress());

    // La 3D (three.js et la maquette) n'est chargée qu'à l'approche de la section.
    const observer = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        try {
          const { createBimScene } = await import("./bim-scene");
          const created = await createBimScene(view.current!, "/accueil/maquette.bin", place);
          if (stopped) return created.dispose();
          scene.current = created;
          onScroll();
          setState("ready");
        } catch {
          if (!stopped) setState("failed");
        }
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(element);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      stopped = true;
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  function isolate(lift: number | null) {
    setActive(lift);
    scene.current?.isolate(lift);
  }

  return (
    <div ref={track} className={state === "failed" ? "" : "h-[260svh] motion-reduce:h-auto"}>
      <div
        className={`flex flex-col overflow-hidden pt-16 lg:relative lg:block ${state === "failed" ? "" : "sticky top-0 h-svh lg:sticky"}`}
      >
        {state !== "failed" && (
          <div
            ref={view}
            role="img"
            aria-label="Maquette 3D d’un bâtiment, séparée en quatre niveaux : structure, murs, façade, toiture."
            className="min-h-0 flex-1 cursor-grab touch-pan-y active:cursor-grabbing lg:absolute lg:inset-y-16 lg:left-0 lg:w-[68%] lg:[mask-image:linear-gradient(90deg,#000_88%,transparent)]"
          >
            {state === "waiting" && (
              <p role="status" className="p-12 text-center text-on-dark-muted">Chargement de la maquette…</p>
            )}
          </div>
        )}
        <ul
          className={`divide-y divide-white/20 px-5 pb-6 sm:px-8 ${state === "failed" ? "lg:px-12" : "lg:pointer-events-none lg:absolute lg:inset-x-0 lg:inset-y-16 lg:divide-y-0 lg:p-0"}`}
        >
          {LEVELS.map(({ lift, name, detail }, index) => (
            <li
              key={name}
              ref={(node) => {
                labels.current[index] = node;
              }}
              className={state === "failed" ? "py-3" : "bim-label"}
            >
              <button
                type="button"
                aria-pressed={active === lift}
                onClick={() => isolate(active === lift ? null : lift)}
                className={`w-full cursor-pointer py-2.5 text-left transition-opacity lg:pointer-events-auto lg:w-[25rem] lg:py-0 lg:pl-4 ${active === null || active === lift ? "" : "opacity-50"}`}
              >
                <span className="display flex items-baseline justify-between gap-4 text-lg font-medium tracking-tight lg:text-2xl">
                  {name}
                  <span className="font-sans text-sm font-normal tracking-normal text-on-dark-muted underline decoration-white/40 underline-offset-4">
                    {active === lift ? "Tout montrer" : "Isoler"}
                  </span>
                </span>
                <span className="block font-mono text-sm text-on-dark-muted">{detail}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
