import type { Locale } from "./index";

export interface CommonCopy {
  skipToContent: string;
}

const en: CommonCopy = { skipToContent: "Skip to content" };
const es: CommonCopy = { skipToContent: "Saltar al contenido" };

export const commonCopy: Record<Locale, CommonCopy> = { en, es };
