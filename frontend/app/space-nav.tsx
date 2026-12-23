"use client";

import { LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";
import { ROLES, type Role } from "@/lib/roles";

/** La page ouverte est une dalle de la couleur du contenu : elle touche son bord. */
const ROW =
  "flex items-center gap-3 px-4 py-2.5 whitespace-nowrap text-on-dark-muted -outline-offset-4 transition-colors hover:bg-dark-hover hover:text-on-dark aria-[current=page]:bg-background aria-[current=page]:font-medium aria-[current=page]:text-foreground aria-[current=page]:outline-accent";

export function SpaceNav({
  role,
  counts = {},
}: {
  role: Role;
  /** Un compteur par adresse, calculé par le serveur. */
  counts?: Record<string, ReactNode>;
}) {
  const pathname = usePathname();
  const list = useRef<HTMLUListElement>(null);
  // Sur mobile, le menu défile : la page ouverte doit rester visible.
  useEffect(() => {
    list.current
      ?.querySelector("[aria-current=page]")
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);
  const home = `/${role}`;
  const pages = [
    { label: "Tableau de bord", href: home, icon: LayoutDashboard },
    ...ROLES[role].pages,
  ];

  return (
    <nav aria-label="Menu principal" className="text-[0.9375rem]">
      <ul ref={list} className="flex overflow-x-auto px-3 [scrollbar-width:none] lg:flex-col lg:gap-0.5 lg:pr-0 lg:pl-3">
        {pages.map(({ label, href, icon: Icon }) => {
          const current =
            pathname === href || (href !== home && pathname.startsWith(`${href}/`));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={ROW}
              >
                <Icon aria-hidden className="size-4.5" />
                <span className="lg:flex-1">{label}</span>
                {counts[href]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Le geste du quai de chargement, séparé des pages de gestion et toujours visible. */
export function QrLink({ role, count }: { role: Role; count?: ReactNode }) {
  const pathname = usePathname();
  const { qr } = ROLES[role];
  if (!qr) return null;
  const Icon = qr.icon;
  return (
    <Link
      href={qr.href}
      aria-current={pathname === qr.href ? "page" : undefined}
      className="flex min-h-11 items-center gap-3 rounded-[2px] bg-clay px-3 py-2 text-[0.9375rem] font-medium text-foreground transition-colors hover:bg-warn-soft aria-[current=page]:bg-background lg:min-h-16 lg:px-4"
    >
      <Icon aria-hidden className="size-5 lg:size-7" strokeWidth={1.75} />
      <span className="sr-only sm:not-sr-only lg:flex-1">{qr.label}</span>
      {count}
    </Link>
  );
}
