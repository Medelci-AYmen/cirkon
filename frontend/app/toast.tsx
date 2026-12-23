"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";

const EVENT = "symbiose:toast";

/** Confirme une action réussie. L'élément modifié a parfois déjà disparu de la page. */
export function notify(message: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));
}

export function Toaster() {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function show(event: Event) {
      clearTimeout(timer);
      setToast({ id: Date.now(), message: (event as CustomEvent<string>).detail });
      timer = setTimeout(() => setToast(null), 5000);
    }
    window.addEventListener(EVENT, show);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(EVENT, show);
    };
  }, []);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-20 flex justify-center sm:bottom-6 lg:justify-end lg:right-6 print:hidden"
    >
      {toast && (
        <p
          key={toast.id}
          className="toast flex items-center gap-3 bg-dark px-4 py-3 text-sm font-medium text-on-dark"
        >
          <Check aria-hidden className="size-4 flex-none text-sage" />
          {toast.message}
        </p>
      )}
    </div>
  );
}
