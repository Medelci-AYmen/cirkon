import { LogOut } from "lucide-react";
import { Suspense, type ReactNode } from "react";
import { countToAnswer, getActiveCodes } from "@/lib/codes";
import { ROLES, type Role } from "@/lib/roles";
import { requireRole } from "@/lib/session";
import { logout } from "./actions";
import { Brand } from "./brand";
import { LoadingText } from "./loading-text";
import { QrLink, SpaceNav } from "./space-nav";

type Props = { role: Role; children: ReactNode };

/** Rien quand il n'y a rien à faire. `what` complète le nombre pour les lecteurs d'écran. */
async function Count({ of, what }: { of: () => Promise<number>; what: string }) {
  const value = await of();
  if (value === 0) return null;
  return (
    <span className="relative min-w-6 rounded-[2px] bg-accent px-1.5 text-center text-sm font-medium text-white tabular-nums">
      {value}
      <span className="sr-only"> {what}</span>
    </span>
  );
}

const countCodes = async () => (await getActiveCodes()).length;

async function SpaceContent({ role, children }: Props) {
  const user = await requireRole(role);
  const { label, qr } = ROLES[role];
  const trades = role !== "admin";
  return (
    <div className="flex-1 print:block lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#contenu"
        className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-10"
      >
        Aller au contenu
      </a>
      <div className="on-dark bg-dark text-on-dark print:hidden">
        <div className="flex flex-wrap items-center gap-y-3 pt-4 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-0 lg:overflow-y-auto lg:py-7">
          <div className="mr-auto px-5 lg:mr-0 lg:px-6">
            <Brand href={`/${role}`} />
          </div>
          <div className="order-last w-full min-w-0 lg:order-none lg:mt-12 lg:w-auto lg:flex-1">
            <SpaceNav
              role={role}
              counts={
                trades
                  ? {
                      [`/${role}/demandes`]: (
                        <Suspense>
                          <Count of={countToAnswer} what="à vous de répondre" />
                        </Suspense>
                      ),
                    }
                  : undefined
              }
            />
          </div>
          {qr && (
            <div className="lg:mx-3 lg:my-6">
              <QrLink
                role={role}
                count={
                  role !== "collecteur" && (
                    <Suspense>
                      <Count of={countCodes} what="à montrer" />
                    </Suspense>
                  )
                }
              />
            </div>
          )}
          <div className="flex items-center gap-3 pr-3 pl-1 lg:mx-6 lg:border-t lg:border-white/20 lg:px-0 lg:pt-4">
            <p className="hidden min-w-0 flex-1 text-sm lg:block">
              <span className="block truncate font-medium">{user.username}</span>
              <span className="block text-on-dark-muted">{label}</span>
            </p>
            <form action={logout}>
              <button
                type="submit"
                aria-label="Se déconnecter"
                title="Se déconnecter"
                className="grid size-11 cursor-pointer place-items-center rounded-[2px] transition-colors hover:bg-dark-hover"
              >
                <LogOut aria-hidden className="size-5" />
              </button>
            </form>
          </div>
        </div>
      </div>
      <main
        id="contenu"
        tabIndex={-1}
        className="w-full max-w-[80rem] px-5 py-9 outline-none sm:px-8 sm:py-12 xl:px-14"
      >
        {children}
      </main>
    </div>
  );
}

/** Cadre commun à tous les espaces : contrôle du rôle, menu et compte connecté. */
export function Space(props: Props) {
  return (
    <Suspense
      fallback={
        <div className="px-5 sm:px-8">
          <LoadingText />
        </div>
      }
    >
      <SpaceContent {...props} />
    </Suspense>
  );
}
