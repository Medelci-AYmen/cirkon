import { ActionButton } from "@/app/action-button";
import { setUserActive } from "@/app/actions";
import type { User } from "@/lib/roles";

export function ActiveToggle({ user }: { user: User }) {
  const verb = user.is_active ? "Désactiver" : "Activer";
  return (
    <ActionButton
      action={setUserActive.bind(null, user.id, !user.is_active)}
      done={`${user.username} : compte ${user.is_active ? "désactivé" : "activé"}.`}
      confirm={user.is_active ? `Désactiver le compte ${user.username} ? Il sera déconnecté tout de suite.` : undefined}
      label={`${verb} ${user.username}`}
    >
      {verb}
    </ActionButton>
  );
}
