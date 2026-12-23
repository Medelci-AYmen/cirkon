"use client";

import type { ReactNode } from "react";
import { WILAYAS } from "@/lib/wilayas";

const LABEL = "grid gap-1.5 text-sm font-medium";

export function WilayaSelect({ name, label }: { name: string; label: string }) {
  return (
    <label className={LABEL}>
      {label}
      <select name={name} required defaultValue="" className="field text-base">
        <option value="" disabled>À choisir</option>
        {WILAYAS.map((wilaya) => (
          <option key={wilaya}>{wilaya}</option>
        ))}
      </select>
    </label>
  );
}

export function MaterialSelect({ materials }: { materials: Record<string, string> }) {
  return (
    <label className={LABEL}>
      Matériau
      <select name="material" required defaultValue="" className="field text-base">
        <option value="" disabled>À choisir</option>
        {Object.entries(materials).map(([code, label]) => (
          <option key={code} value={code}>{label}</option>
        ))}
      </select>
    </label>
  );
}

export function TonnesField({
  label = "Quantité en tonnes",
  max = 1_000_000,
  defaultValue,
}: {
  label?: string;
  max?: number;
  defaultValue?: number;
}) {
  return (
    <label className={LABEL}>
      {label}
      <input
        name="tonnes"
        type="number"
        required
        min={0.001}
        max={max}
        step={0.001}
        defaultValue={defaultValue}
        className="field text-base tabular-nums"
      />
    </label>
  );
}

export function PriceField({
  label = "Prix du lot en DA",
  ...input
}: {
  label?: string;
  defaultValue?: number;
  value?: string;
  onChange?: (value: string) => void;
}) {
  const { onChange, ...values } = input;
  return (
    <label className={LABEL}>
      {label}
      <input
        name="price"
        type="number"
        required
        min={0}
        max={1_000_000_000_000}
        step={1}
        className="field text-base tabular-nums"
        onChange={onChange && ((event) => onChange(event.target.value))}
        {...values}
      />
    </label>
  );
}

export function NoteField() {
  return (
    <label className={LABEL}>
      Précisions (facultatif)
      <textarea name="note" rows={2} maxLength={300} className="field text-base" />
    </label>
  );
}

export function FormError({ children }: { children: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="bg-warn-soft px-3 py-2 text-sm">
      {children}
    </p>
  );
}

export function SubmitButton({ pending, children }: { pending: boolean; children: string }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn btn-primary justify-self-start"
    >
      {pending ? "Envoi…" : children}
    </button>
  );
}

/** Formulaire replié derrière un bouton. */
export function Foldout({
  title,
  label,
  children,
}: {
  title: string;
  /** Ce que le bouton concerne, pour les lecteurs d'écran. */
  label?: string;
  children: ReactNode;
}) {
  return (
    <details className="min-w-0 open:basis-full">
      <summary
        aria-label={label}
        className="btn btn-secondary btn-sm flex w-fit sm:ml-auto"
      >
        {title}
      </summary>
      <div className="mt-3 max-w-md border-t border-line pt-4 text-left sm:ml-auto">{children}</div>
    </details>
  );
}
