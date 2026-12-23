"use client";

import { Printer } from "lucide-react";

export function PrintButton({ children }: { children: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="btn btn-primary print:hidden"
    >
      <Printer aria-hidden className="size-4" />
      {children}
    </button>
  );
}
