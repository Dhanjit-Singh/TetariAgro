import * as SecureStore from "expo-secure-store";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./languages/en";
import hi from "./languages/hi";

const LANGUAGE_KEY = "tetari-store-language";

export type AppLanguage = "en" | "hi";

let initializationPromise: Promise<void> | null = null;

export const initializeI18n = async (): Promise<void> => {
  if (i18n.isInitialized) return;

  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    const savedLanguage = await SecureStore.getItemAsync(LANGUAGE_KEY).catch(
      () => null,
    );

    const initialLanguage: AppLanguage = savedLanguage === "hi" ? "hi" : "en";

    await i18n.use(initReactI18next).init({
      compatibilityJSON: "v4",
      resources: {
        en: { translation: en },
        hi: { translation: hi },
      },
      lng: initialLanguage,
      fallbackLng: "en",
      interpolation: {
        escapeValue: false,
      },
      react: {
        useSuspense: false,
      },
    });
  })();

  return initializationPromise;
};

export const changeAppLanguage = async (
  language: AppLanguage,
): Promise<void> => {
  await i18n.changeLanguage(language);

  await SecureStore.setItemAsync(LANGUAGE_KEY, language);
};

export default i18n;
