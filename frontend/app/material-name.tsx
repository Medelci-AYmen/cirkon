import { groupOf } from "./material-groups";
import { Hatch } from "./strata";

/** Nom d'un matériau avec la hachure et la couleur de sa famille. */
export function MaterialName({ code, label }: { code: string; label: string }) {
  return (
    <span className="inline-flex items-baseline gap-2.5">
      <Hatch id={groupOf(code).id} className="swatch self-center" />
      {label}
    </span>
  );
}
