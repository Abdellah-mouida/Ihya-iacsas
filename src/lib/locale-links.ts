const LOCALIZABLE_STATIC_PATHS = new Set([
  "/",
  "/about",
  "/activities",
  "/events",
  "/gallery",
  "/branches",
  "/contact",
  "/search",
  "/terms",
  "/privacy",
]);

export const PUBLIC_LOCALIZABLE_PATTERN =
  /^\/(?:about|activities(?:\/[^/]+)?|events(?:\/(?!book$)[^/]+)?|gallery(?:\/albums\/[^/]+)?|branches(?:\/[^/]+(?:\/gallery)?)?|contact|search|terms|privacy)?$/;

export function isLocalizablePublicPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const [pathOnly] = pathname.split(/[?#]/);
  const base = stripEnglishPrefix(pathOnly === "/" ? "/" : pathOnly.replace(/\/+$/, "") || "/");
  if (LOCALIZABLE_STATIC_PATHS.has(base)) return true;
  return PUBLIC_LOCALIZABLE_PATTERN.test(base);
}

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
  const normalized = pathOnly === "/" ? "/" : pathOnly.replace(/\/+$/, "") || "/";
  if (normalized === "/") return `/en${suffix}`;
  if (isLocalizablePublicPath(normalized)) {
    return `/en${normalized}${suffix}`;
  }
  return href;
}
