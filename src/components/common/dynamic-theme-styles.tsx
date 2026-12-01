import { getCachedEnabledThemes } from "@/lib/theme-server";

const SAFE_SLUG_RE = /^[a-z0-9-]+$/i;
const SAFE_PROP_RE = /^--?[a-z0-9-]+$/i;
const UNSAFE_CSS_VALUE_RE = /[<>{};]|url\s*\(|expression\s*\(|@import/i;

export async function DynamicThemeStyles({ nonce }: { nonce?: string }) {
  const themes = await getCachedEnabledThemes();

  // Generate sanitized CSS rules for all enabled themes
  const rules = themes
    .filter((t) => SAFE_SLUG_RE.test(t.slug))
    .map((t) => {
      const tokenDeclarations = Object.entries(t.tokens)
        .filter(
          ([k, v]) =>
            SAFE_PROP_RE.test(k) &&
            typeof v === "string" &&
            v.length <= 256 &&
            !UNSAFE_CSS_VALUE_RE.test(v),
        )
        .map(([k, v]) => `  ${k}: ${v};`)
        .join("\n");

      return `html[data-theme="${t.slug}"] {\n${tokenDeclarations}\n}`;
    })
    .join("\n\n");

  return (
    <style
      id="ihyaa-dynamic-themes"
      nonce={nonce}
      dangerouslySetInnerHTML={{ __html: rules }}
    />
  );
}
