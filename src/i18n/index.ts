export const locales = ["en", "es"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "es";

/** Locale según la ruta: `/en` y `/en/*` son inglés, el resto español. */
export function localeFromPath(pathname: string): Locale {
  return pathname === "/en" || pathname.startsWith("/en/") ? "en" : "es";
}

/** Agrega o quita el prefijo `/en` de una ruta interna. */
export function localizePath(path: string, locale: Locale): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const withoutPrefix = normalized === "/en" ? "/" : normalized.replace(/^\/en(?=\/|$)/, "") || "/";

  if (locale === "es") return withoutPrefix;
  return withoutPrefix === "/" ? "/en" : `/en${withoutPrefix}`;
}

/** Locale BCP 47 para `Intl` y `toLocaleString`. */
export const intlLocale: Record<Locale, string> = {
  en: "en-US",
  es: "es-AR",
};
