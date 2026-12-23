"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Relit la page toutes les 4 secondes : le QR code change dès qu'il est scanné. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 4000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
