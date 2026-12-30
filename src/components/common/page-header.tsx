import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function PageHeader({
  kicker,
  title,
  lead,
  actions,
  meta,
  className,
}: {
  kicker: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "glass-strong relative isolate overflow-hidden rounded-3xl border border-border/60 p-6 shadow-layered sm:p-9 lg:p-10",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 end-8 z-[1] h-48 w-72 rounded-full bg-[radial-gradient(ellipse_at_center,color-mix(in_oklch,var(--main)_18%,transparent)_0%,transparent_72%)] blur-2xl"
      />
      <div className="relative z-10 flex flex-col items-start gap-4 text-start">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-2 rounded-full glass px-3.5 py-1.5 text-xs font-semibold tracking-wide text-foreground">
            <span className="size-1.5 shrink-0 rounded-full bg-brass" aria-hidden="true" />
            <span>{kicker}</span>
          </span>
          {meta}
        </div>

        <h1 className="max-w-3xl font-display text-3xl font-bold leading-snug text-balance sm:text-4xl sm:leading-tight lg:text-5xl lg:leading-tight">
          {title}
        </h1>

        {lead ? (
          <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            {lead}
          </p>
        ) : null}

        {actions ? (
          <div className="mt-1 flex w-full flex-wrap items-center gap-3">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}
