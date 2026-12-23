"use client";

import { useActionState } from "react";
import { notify } from "./toast";

type Props = {
  action: () => Promise<{ error: string }>;
  children: string;
  /** Ce que le bouton concerne, pour les lecteurs d'écran. */
  label?: string;
  /** Question posée avant une action qu'on ne peut pas annuler. */
  confirm?: string;
  primary?: boolean;
  /** Message affiché après une réussite. */
  done?: string;
};

export function ActionButton({ action, children, label, confirm, primary, done }: Props) {
  const [state, run, pending] = useActionState(async () => {
    const result = await action();
    if (!result.error && done) notify(done);
    return result;
  }, { error: "" });
  return (
    <form
      action={run}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      <button
        type="submit"
        disabled={pending}
        aria-label={label}
        className={`btn btn-sm whitespace-nowrap ${primary ? "btn-primary" : "btn-secondary"}`}
      >
        {children}
      </button>
      {state.error && (
        <p role="alert" className="mt-1 text-sm">{state.error}</p>
      )}
    </form>
  );
}
