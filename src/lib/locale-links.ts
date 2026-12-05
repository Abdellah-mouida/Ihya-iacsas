const LOCALIZABLE_PREFIXES = [
  "/",
  "/events",
  "/gallery",
  "/terms",
  "/privacy",
] as const;

export function isEnglishPrefixedPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname === "/en" || pathname.startsWith("/en/");
}

export function stripEnglishPrefix(pathname: string | null | undefined): string {
  if (!pathname) return "/";
  if (pathname === "/en") return "/";
  if (pathname.startsWith("/en/")) return pathname.slice(3) || "/";
  return pathname;
}

export function localizePublicHref(href: string, isEnUrl: boolean): string {
  if (!isEnUrl) return href;
  if (href === "/") return "/en";
  if (href.startsWith("/#")) return `/en${href.slice(1)}`;
  const [pathOnly, suffix = ""] = href.split(/(?=[?#])/);
  if (
    LOCALIZABLE_PREFIXES.some(
      (p) => p !== "/" && (pathOnly === p || pathOnly.startsWith(`${p}/`)),
    )
  ) {
    return `/en${pathOnly}${suffix}`;
  }
  return href;
}
