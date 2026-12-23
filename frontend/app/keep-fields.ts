import { type FormEvent, startTransition } from "react";

/**
 * Envoie un formulaire sans le vider. Avec `<form action>`, React efface les champs
 * après chaque envoi, même quand le serveur répond par une erreur.
 */
export function keepFields(action: (form: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => action(form));
  };
}
