import { getActiveCodes } from "@/lib/codes";
import type { Role } from "@/lib/roles";
import { Todo } from "./ui";

/** Rappel du tableau de bord : un collecteur attend de scanner un code. */
export async function CodesTodo({ role }: { role: Role }) {
  const codes = await getActiveCodes();
  if (codes.length === 0) return null;
  return (
    <Todo href={`/${role}/qr`} action="Montrer">
      {codes.length > 1
        ? `${codes.length} QR codes sont à montrer au collecteur.`
        : "1 QR code est à montrer au collecteur."}
    </Todo>
  );
}
