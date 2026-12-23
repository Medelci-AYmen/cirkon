"use client";

import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { ModelViewer } from "./model-viewer";
import { Results } from "./results";
import { SaveProject } from "./save-project";
import type { Estimate, MaterialOption } from "./types";

const MAX_BYTES = 100 * 1024 * 1024;

async function readError(response: Response) {
  const body = await response.json().catch(() => null);
  return typeof body?.detail === "string"
    ? body.detail
    : "L’analyse a échoué. Vérifiez les champs et le fichier.";
}

export function Estimator() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [materials, setMaterials] = useState<MaterialOption[]>([]);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [error, setError] = useState("");
  const [fileId, setFileId] = useState(0);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);

  function selectFile(next: File | undefined) {
    if (!next) return;
    setEstimate(null);
    setChoices({});
    if (!next.name.toLowerCase().endsWith(".ifc")) {
      setFile(null);
      setError("Choisissez un fichier au format .ifc.");
    } else if (next.size > MAX_BYTES) {
      setFile(null);
      setError("Ce fichier dépasse 100 Mo.");
    } else {
      setFile(next);
      setFileId((id) => id + 1);
      setError("");
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (!loading) selectFile(event.dataTransfer.files[0]);
  }

  async function analyse(event?: FormEvent) {
    event?.preventDefault();
    if (!file || loading) return;
    setLoading(true);
    setError("");
    const body = new FormData();
    body.set("file", file);
    const chosen = Object.entries(choices).filter(([, code]) => code);
    if (chosen.length) {
      body.set("material_overrides", JSON.stringify(Object.fromEntries(chosen)));
    }
    try {
      const response = await fetch("/api/estimate", { method: "POST", body });
      if (!response.ok) throw new Error(await readError(response));
      const next: Estimate = await response.json();
      if (next.unresolved.length && !materials.length) {
        const list = await fetch("/api/materials");
        if (!list.ok) throw new Error(await readError(list));
        setMaterials((await list.json()).materials);
      }
      setEstimate(next);
    } catch (cause) {
      setError(
        cause instanceof Error && !(cause instanceof TypeError)
          ? cause.message
          : "Connexion impossible. Réessayez.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form onSubmit={analyse} className="grid gap-5">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
          data-active={dragging}
          className="crop-marks px-6 py-14 text-center"
        >
          <p className="text-xl font-medium tracking-tight break-all">
            {file ? file.name : "Glissez votre fichier IFC ici"}
          </p>
          <p className="mt-1 text-sm text-muted">
            {file
              ? `${(file.size / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`
              : "Format .ifc, 100 Mo maximum"}
          </p>
          <input
            ref={input}
            type="file"
            accept=".ifc"
            className="sr-only"
            tabIndex={-1}
            aria-label="Fichier IFC"
            onChange={(event) => {
              selectFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => input.current?.click()}
            className="btn btn-secondary mt-4"
          >
            {file ? "Changer de fichier" : "Choisir un fichier"}
          </button>
        </div>

        <button
          type="submit"
          disabled={!file || loading}
          className="btn btn-primary justify-self-start"
        >
          {loading ? "Analyse en cours…" : "Estimer les déchets"}
        </button>
      </form>

      <div aria-live="polite">
        {loading && (
          <p className="mt-4 text-sm text-muted">
            Lecture du modèle. Un gros fichier peut prendre une minute.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-4 bg-warn-soft px-4 py-3">
            {error}
          </p>
        )}
      </div>

      {file && (
        <ModelViewer
          key={fileId}
          file={file}
          elementMaterials={estimate?.element_materials}
        />
      )}

      {estimate && (
        <Results
          estimate={estimate}
          materials={materials}
          choices={choices}
          loading={loading}
          onChoose={(name, code) =>
            setChoices((current) => ({ ...current, [name]: code }))
          }
          onReset={() => setChoices({})}
          onRecalculate={() => analyse()}
        />
      )}

      {file && estimate?.outcome === "ESTIMATED" && !loading && (
        <SaveProject estimate={estimate} fileName={file.name} />
      )}
    </>
  );
}
