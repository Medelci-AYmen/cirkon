"use client";

import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useActionState, useState } from "react";
import { ROLES } from "@/lib/roles";
import { login } from "../actions";
import { keepFields } from "../keep-fields";

/** Un compte par rôle, et un second constructeur pour les achats entre constructeurs. */
const ACCOUNTS = Object.entries({
  ...ROLES,
  constructeur2: { label: "Constructeur 2", summary: "Second compte, achats" },
});

export function LoginForm() {
  const [state, action, pending] = useActionState(login, { error: "" });
  const [username, setUsername] = useState("");
  const [visible, setVisible] = useState(false);

  return (
    <form onSubmit={keepFields(action)} className="mt-6 grid gap-6">
      <fieldset>
        <legend className="sr-only">Votre espace</legend>
        <div className="divide-y divide-line border-y border-foreground">
          {ACCOUNTS.map(([name, { label, summary }]) => (
            <label
              key={name}
              className="group flex cursor-pointer items-center gap-4 px-1 py-3 transition-[background-color,padding] duration-200 hover:bg-surface has-checked:bg-dark has-checked:px-4 has-checked:text-on-dark has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="username"
                value={name}
                required
                checked={username === name}
                onChange={() => setUsername(name)}
                className="sr-only"
              />
              <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:justify-between sm:gap-4">
                <span className="block font-medium whitespace-nowrap">{label}</span>
                <span className="block text-sm text-muted group-has-checked:text-on-dark-muted sm:text-right">
                  {summary}
                </span>
              </span>
              <span
                aria-hidden
                className="size-3.5 flex-none border border-line-strong group-has-checked:border-clay group-has-checked:bg-clay"
              />
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-1.5">
        <label htmlFor="password" className="text-sm font-medium">
          Mot de passe
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            required
            maxLength={200}
            autoComplete="current-password"
            className="field h-12 pr-12"
          />
          <button
            type="button"
            onClick={() => setVisible(!visible)}
            aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            className="absolute inset-y-1 right-1 grid w-10 place-items-center cursor-pointer hover:bg-hover"
          >
            {visible ? (
              <EyeOff aria-hidden className="size-5" />
            ) : (
              <Eye aria-hidden className="size-5" />
            )}
          </button>
        </div>
      </div>

      {state.error && (
        <p role="alert" className="bg-warn-soft px-4 py-3 text-sm">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="btn btn-primary min-h-12"
      >
        {pending ? "Connexion…" : "Se connecter"}
        {!pending && <ArrowRight aria-hidden className="size-4" />}
      </button>
    </form>
  );
}
