import { createContext, useContext, type ReactNode } from "react";

import type { Locale } from "./index";
import { appCopy, type AppCopy } from "./app";

type I18nValue = { locale: Locale; t: AppCopy };

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider(props: { locale: Locale; children: ReactNode }) {
  return (
    <I18nContext.Provider value={{ locale: props.locale, t: appCopy[props.locale] }}>
      {props.children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
