"use client";

import { NextIntlClientProvider, AbstractIntlMessages } from "next-intl";
import { useEffect, useState, ReactNode } from "react";
import { useResolvedLanguage } from "@/store";
import { Locale } from "@ziziyi/utils";
import { getTimeZone } from "@/i18n/config";

// Cache for loaded messages
const messagesCache: Partial<Record<Locale, AbstractIntlMessages>> = {};
let cachedEnMessages: AbstractIntlMessages | null = null;

/** Deep-merge locale over English so nested namespaces (e.g. Enterprise.*) keep EN fallbacks. */
function deepMergeMessages(
  base: AbstractIntlMessages,
  override: AbstractIntlMessages,
): AbstractIntlMessages {
  const result: AbstractIntlMessages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const baseValue = result[key];
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      baseValue &&
      typeof baseValue === "object" &&
      !Array.isArray(baseValue)
    ) {
      result[key] = deepMergeMessages(
        baseValue as AbstractIntlMessages,
        value as AbstractIntlMessages,
      );
    } else {
      result[key] = value;
    }
  }
  return result;
}

async function getEnMessages(): Promise<AbstractIntlMessages> {
  if (cachedEnMessages) return cachedEnMessages;
  try {
    const en = (await import("@/messages/en.json")).default;
    cachedEnMessages = en;
    return en;
  } catch {
    return {};
  }
}

// Load messages for a locale (with seamless fallback to English for any missing keys)
async function loadMessages(locale: Locale): Promise<AbstractIntlMessages> {
  if (messagesCache[locale]) {
    return messagesCache[locale]!;
  }

  const enMessages = await getEnMessages();
  if (locale === Locale.EN) {
    messagesCache[locale] = enMessages;
    return enMessages;
  }

  try {
    const currentMessages = (await import(`@/messages/${locale}.json`)).default;
    const merged = deepMergeMessages(enMessages, currentMessages);
    messagesCache[locale] = merged;
    return merged;
  } catch {
    console.warn(`Messages for locale "${locale}" not found, falling back to English`);
    messagesCache[locale] = enMessages;
    return enMessages;
  }
}

interface I18nProviderProps {
  children: ReactNode;
  initialMessages: AbstractIntlMessages;
}

/**
 * Client-side i18n provider that switches language based on store setting.
 * Dynamically loads message files when language changes.
 */
export function I18nProvider({ children, initialMessages }: I18nProviderProps) {
  const locale = useResolvedLanguage();
  const [messages, setMessages] =
    useState<AbstractIntlMessages>(initialMessages);
  const [currentLocale, setCurrentLocale] = useState<Locale>(Locale.EN);

  useEffect(() => {
    // Load messages when locale changes
    loadMessages(locale).then((loadedMessages) => {
      setMessages(loadedMessages);
      setCurrentLocale(locale);
    });
  }, [locale]);

  return (
    <NextIntlClientProvider
      locale={currentLocale}
      messages={messages}
      timeZone={getTimeZone(currentLocale)}
      onError={(error) => {
        // 忽略 MISSING_MESSAGE 和 INVALID_MESSAGE 噪音，生产环境自动安全降级渲染
        if (error.code !== "MISSING_MESSAGE" && error.code !== "INVALID_MESSAGE") {
          console.error(error);
        }
      }}
      getMessageFallback={({ key }) => {
        if (typeof key === "string") return key;
        if (key && typeof key === "object") {
          return (key as any).message || (key as any).id || "";
        }
        return "";
      }}
    >
      {children}
    </NextIntlClientProvider>
  );
}
