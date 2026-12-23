"use client";

import jsQR from "jsqr";
import { Camera, ImageUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";

const MAX_SIDE = 1000;
const BUTTON = "btn btn-primary";

/** Lit un QR dans une image, réduite pour rester rapide sur un téléphone. */
function decode(source: CanvasImageSource, width: number, height: number) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context || !canvas.width || !canvas.height) return null;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const text = jsQR(data, canvas.width, canvas.height)?.data;
  return text?.match(/[?&]code=([A-Z2-9]{8})$/)?.[1] ?? null;
}

export function Scanner() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(false);
  const [error, setError] = useState("");

  function open(code: string) {
    setLive(false);
    router.push(`/collecteur/scan?code=${encodeURIComponent(code)}`);
  }

  useEffect(() => {
    if (!live) return;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    // Hors HTTPS, le navigateur ne donne pas accès à la caméra en direct.
    const camera = navigator.mediaDevices
      ? navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
      : Promise.reject(new Error("no camera"));
    camera
      .then(async (result) => {
        stream = result;
        const view = video.current;
        if (stopped || !view) return stream.getTracks().forEach((track) => track.stop());
        view.srcObject = stream;
        await view.play();
        timer = setInterval(() => {
          const code = decode(view, view.videoWidth, view.videoHeight);
          if (code) {
            clearInterval(timer);
            setLive(false);
            router.push(`/collecteur/scan?code=${code}`);
          }
        }, 250);
      })
      .catch(() => {
        if (stopped) return;
        setLive(false);
        setError("La caméra n’est pas disponible ici. Prenez une photo du QR code, ou tapez le code.");
      });
    return () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [live, router]);

  async function readPhoto(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      const image = await createImageBitmap(file);
      const code = decode(image, image.width, image.height);
      image.close();
      if (code) return open(code);
    } catch {
      // Image illisible : même message qu'une photo sans QR code.
    }
    setError("Aucun QR code SYMBIOSE lu sur cette photo. Rapprochez-vous et réessayez.");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    open(String(new FormData(event.currentTarget).get("code")).trim().toUpperCase());
  }

  return (
    <section className="grid gap-6 bg-surface p-5 sm:p-6">
      {live && (
        <video ref={video} muted playsInline className="aspect-square w-full bg-dark object-cover" />
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => { setError(""); setLive(!live); }} className={BUTTON}>
          <Camera aria-hidden className="size-4" />
          {live ? "Arrêter la caméra" : "Ouvrir la caméra"}
        </button>
        <label className={BUTTON}>
          <ImageUp aria-hidden className="size-4" />
          Prendre une photo
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(event) => {
              readPhoto(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="bg-warn-soft px-4 py-3 text-sm">{error}</p>
      )}
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3 border-t border-line pt-6">
        <label className="grid gap-1.5 text-sm font-medium">
          Ou tapez le code
          <input
            name="code"
            required
            minLength={8}
            maxLength={8}
            autoComplete="off"
            autoCapitalize="characters"
            className="field w-44 font-mono text-base tracking-widest uppercase"
          />
        </label>
        <button
          type="submit"
          className="btn btn-secondary"
        >
          Valider
        </button>
      </form>
    </section>
  );
}
