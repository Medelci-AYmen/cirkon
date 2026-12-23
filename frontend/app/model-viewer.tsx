"use client";

import { useEffect, useRef, useState } from "react";
import { legendOf } from "./material-groups";
import { Hatch } from "./strata";
import type { WorkerReply } from "./ifc-geometry.worker";
import type { showModel } from "./scene";

/** Utiliser avec une `key` différente pour chaque fichier. */
export function ModelViewer({
  file,
  elementMaterials,
}: {
  file: File;
  elementMaterials?: Record<string, string>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const view = useRef<ReturnType<typeof showModel>>(undefined);
  const [byMaterial, setByMaterial] = useState(true);
  const [status, setStatus] = useState<"loading" | "ready" | "empty" | "error">(
    "loading",
  );

  useEffect(() => {
    let stopped = false;
    const worker = new Worker(
      new URL("./ifc-geometry.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onerror = () => setStatus("error");
    worker.onmessage = async ({ data }: MessageEvent<WorkerReply>) => {
      worker.terminate();
      if ("error" in data) return setStatus("error");
      if (!data.groups.length) return setStatus("empty");
      try {
        const { showModel } = await import("./scene");
        if (stopped || !container.current) return;
        view.current = showModel(container.current, data.groups);
        setStatus("ready");
      } catch {
        if (!stopped) setStatus("error");
      }
    };
    worker.postMessage(file);
    return () => {
      stopped = true;
      worker.terminate();
      view.current?.dispose();
      view.current = undefined;
    };
  }, [file]);

  const materials =
    elementMaterials && Object.keys(elementMaterials).length > 0
      ? elementMaterials
      : undefined;
  const painted = byMaterial ? materials : undefined;
  useEffect(() => {
    if (status === "ready") view.current?.paint(painted);
  }, [status, painted]);

  return (
    <section aria-label="Maquette 3D" className="mt-8">
      <div className="relative h-72 overflow-hidden bg-surface sm:h-[28rem]">
        <div
          ref={container}
          role="img"
          aria-label={`Vue 3D de ${file.name}`}
          className="absolute inset-0"
        />
        {status !== "ready" && (
          <p
            role="status"
            className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted"
          >
            {status === "loading" && "Chargement de la maquette 3D…"}
            {status === "empty" && "Ce fichier ne contient pas de forme 3D."}
            {status === "error" &&
              "La vue 3D n’a pas pu s’afficher. L’estimation reste possible."}
          </p>
        )}
      </div>
      {status === "ready" && materials && (
        <div className="mt-3">
          <div role="group" aria-label="Couleurs de la maquette" className="flex gap-2">
            {[
              ["Par matériau", true],
              ["Couleurs du BIM", false],
            ].map(([label, value]) => (
              <button
                key={String(label)}
                type="button"
                aria-pressed={byMaterial === value}
                onClick={() => setByMaterial(Boolean(value))}
                className="btn btn-secondary btn-sm"
              >
                {label}
              </button>
            ))}
          </div>
          {byMaterial && (
            <>
              <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                {legendOf(materials).map(({ id, label }) => (
                  <li key={label} className="flex items-center gap-2">
                    <Hatch id={id} />
                    {label}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-muted">
                Un élément à plusieurs couches prend la couleur de son matériau
                principal.
              </p>
            </>
          )}
        </div>
      )}
      {status === "ready" && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
          <p>Glissez pour tourner, utilisez la molette ou deux doigts pour zoomer.</p>
          <button
            type="button"
            onClick={() => view.current?.reset()}
            className="btn btn-secondary btn-sm"
          >
            Recentrer
          </button>
        </div>
      )}
    </section>
  );
}
