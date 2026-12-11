export const locales = ["en", "es"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

/** Locale según la ruta: `/es` y `/es/*` son español, el resto inglés. */
export function localeFromPath(pathname: string): Locale {
  return pathname === "/es" || pathname.startsWith("/es/") ? "es" : "en";
}

/** Agrega o quita el prefijo `/es` de una ruta interna. */
export function localizePath(path: string, locale: Locale): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const withoutPrefix =
    normalized === "/es" ? "/" : normalized.replace(/^\/es(?=\/|$)/, "") || "/";

  if (locale === "en") return withoutPrefix;
  return withoutPrefix === "/" ? "/es" : `/es${withoutPrefix}`;
}

/** Locale BCP 47 para `Intl` y `toLocaleString`. */
export const intlLocale: Record<Locale, string> = {
  en: "en-US",
  es: "es-AR",
};
