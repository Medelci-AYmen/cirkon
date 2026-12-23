import { ArrowLeft, ArrowRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { statusLabel } from "@/lib/lots";
import { LOT_STEPS } from "@/lib/roles";

export function PageHeader({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  /** Actions principales de la page. */
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
      <div className="min-w-0">
        <h1 className="text-4xl font-medium tracking-tight break-words sm:text-5xl">{title}</h1>
        {intro && <p className="mt-3 max-w-[65ch] text-pretty text-muted">{intro}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-3">{children}</div>}
    </header>
  );
}

export function ButtonLink({
  href,
  icon: Icon,
  children,
}: {
  href: string;
  icon: LucideIcon;
  children: string;
}) {
  return (
    <Link href={href} className="btn btn-primary">
      <Icon aria-hidden className="size-4" />
      {children}
    </Link>
  );
}

/** Chiffres clés sur une seule ligne réglée, sans boîtes. */
export function StatTiles({
  tiles,
}: {
  tiles: { label: string; value: string; detail: string }[];
}) {
  return (
    <dl className="mt-10 grid grid-cols-2 border-t border-foreground xl:grid-cols-4">
      {tiles.map(({ label, value, detail }) => (
        <div
          key={label}
          className="flex flex-col border-line py-4 pr-4 even:border-l even:pl-4 nth-[n+3]:border-t sm:even:pl-6 xl:border-l xl:pl-6 xl:first:border-l-0 xl:first:pl-0 xl:nth-[n+3]:border-t-0"
        >
          <dt className="text-sm font-medium">{label}</dt>
          <dd className="pt-2">
            <span className="display block text-3xl font-medium tracking-tight sm:text-4xl">
              {value}
            </span>
            <span className="mt-1.5 block text-sm text-muted">{detail}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Panel({
  title,
  intro,
  link,
  children,
}: {
  title: string;
  intro?: string;
  link?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 border-t border-foreground pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-xl font-medium tracking-tight">{title}</h2>
        {link && (
          <Link href={link.href} className="link text-sm">
            {link.label}
          </Link>
        )}
      </div>
      {intro && <p className="mt-1 max-w-[70ch] text-sm text-muted">{intro}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

/** Barre horizontale. Le chiffre est toujours écrit à côté, jamais porté par la couleur seule. */
export function Bar({ share, title }: { share: number; title: string }) {
  return (
    <div title={title} className="h-1.5 bg-line">
      <div
        className="h-full bg-copper"
        style={{ width: `${Math.min(share, 1) * 100}%`, minWidth: share > 0 ? 3 : 0 }}
      />
    </div>
  );
}

export function Badge({ children }: { children: string }) {
  return (
    <span className="inline-block rounded-[2px] border border-line-strong px-2 py-0.5 text-sm">
      {children}
    </span>
  );
}

/** Vente, transport, livraison : la jauge monte d'un huitième à chaque étape. */
function tone(step: number) {
  if (step === LOT_STEPS.length) return "var(--sage)";
  return step < 5 ? "var(--copper)" : "var(--steel)";
}

export function StatusBadge({ status }: { status: string }) {
  const step = LOT_STEPS.findIndex(({ code }) => code === status) + 1;
  const height = step && 3 + ((step - 1) / (LOT_STEPS.length - 1)) * 11;
  return (
    <span className="inline-flex items-center gap-2 text-left text-sm font-medium">
      <svg aria-hidden viewBox="0 0 16 16" className="size-4 flex-none">
        <rect x="1" y={15 - height} width="14" height={height} fill={tone(step)} />
        <rect x=".75" y=".75" width="14.5" height="14.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        {step === 0 && <path d="M1 15L15 1" stroke="currentColor" strokeWidth="1.5" />}
        {step === LOT_STEPS.length && (
          <path d="M4.2 8.3l2.6 2.6 5-5.6" fill="none" stroke="currentColor" strokeWidth="1.7" />
        )}
      </svg>
      {statusLabel(status)}
    </span>
  );
}

/** Bandeau du tableau de bord : ce qui attend une action de l'utilisateur. */
export function Todo({ href, action, children }: { href: string; action: string; children: string }) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-warn-soft p-4 sm:px-6 [&+&]:mt-1">
      <p className="font-medium">{children}</p>
      <ButtonLink href={href} icon={ArrowRight}>
        {action}
      </ButtonLink>
    </div>
  );
}

/** Une page vide dit quoi faire ensuite. */
export function Empty({
  children,
  link,
}: {
  children: ReactNode;
  link?: { href: string; label: string };
}) {
  return (
    <div className="mt-10 max-w-[60ch] border-t border-foreground pt-4">
      <p className="text-lg text-muted">{children}</p>
      {link && (
        <p className="mt-6">
          <ButtonLink href={link.href} icon={ArrowRight}>{link.label}</ButtonLink>
        </p>
      )}
    </div>
  );
}

/** Retour à la liste, au-dessus du titre d'une page de détail. */
export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="mb-5 inline-flex items-center gap-2 text-sm text-muted hover:text-foreground hover:underline print:hidden">
      <ArrowLeft aria-hidden className="size-4" />
      {children}
    </Link>
  );
}
