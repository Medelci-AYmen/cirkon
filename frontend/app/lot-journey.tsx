import { count } from "@/lib/lots";
import { LOT_STEPS, ROLES, type Role } from "@/lib/roles";
import { Panel } from "./ui";

/** Les étapes d'un lot. Avec `statuses`, affiche aussi combien de lots sont à chaque étape. */
export function LotJourney({ role, statuses }: { role: Role; statuses?: string[] }) {
  return (
    <Panel
      title="Le parcours d’un lot"
      intro={role === "admin" ? undefined : "Vos étapes sont marquées en cuivre."}
    >
      <ol className="grid xl:grid-cols-8">
        {LOT_STEPS.map((step, index) => {
          const here = statuses?.filter((status) => status === step.code).length ?? 0;
          const own = step.role === role;
          return (
            <li
              key={step.code}
              className="relative grid grid-cols-[1.5rem_1fr_auto] items-start gap-x-3 pb-5 before:absolute before:top-2 before:left-[7px] before:h-full before:w-px before:bg-line-strong last:before:hidden xl:flex xl:flex-col xl:gap-3 xl:pr-4 xl:pb-0 xl:before:h-px xl:before:w-full"
            >
              <span
                aria-hidden
                className={`relative mt-0.5 size-[15px] border-[1.5px] border-foreground xl:mt-0 ${own ? "bg-copper" : "bg-background"}`}
              />
              <span>
                <span className={`block text-sm ${own ? "font-medium" : ""}`}>
                  {index + 1}. {step.action}
                </span>
                <span className="block text-sm text-muted">{ROLES[step.role].label}</span>
              </span>
              {here > 0 && (
                <span className="display text-xl font-medium whitespace-nowrap xl:mt-auto">
                  {count(here, "lot")}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
