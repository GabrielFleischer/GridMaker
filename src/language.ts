import { computed, ref, watchEffect } from 'vue'
import { createGlobalState, useEventListener, useStorage } from '@vueuse/core'
import en from './locales/en'
import fr from './locales/fr'
import de from './locales/de'
import it from './locales/it'
import es from './locales/es'

/** Supported languages with the regional tag used for the document. */
export const languages = {
  en: { name: 'English', tag: 'en-GB' },
  fr: { name: 'Français', tag: 'fr' },
  de: { name: 'Deutsch', tag: 'de' },
  it: { name: 'Italiano', tag: 'it' },
  es: { name: 'Español', tag: 'es' },
}

type Language = keyof typeof languages
const translations: Record<Language, typeof en> = { en, fr, de, it, es }

function supported(code: string): code is Language {
  return Object.hasOwn(languages, code)
}

/** Use the saved choice or the first supported browser language, defaulting to British English. */
export function resolveLanguage(choice: string, preferences: readonly string[]): Language {
  if (supported(choice)) return choice
  for (const tag of preferences) {
    const code = tag.split('-')[0].toLowerCase()
    if (supported(code)) return code
  }
  return 'en'
}

function browserLanguages() {
  try {
    return navigator.languages?.length ? navigator.languages : [navigator.language || '']
  } catch {
    return []
  }
}

/** Share one language preference across the editor, preview and accessible labels. */
export const useLanguage = createGlobalState(() => {
  const choice = useStorage('grid-maker.language', 'auto', undefined, { writeDefaults: false })
  if (!supported(choice.value)) choice.value = 'auto'
  const preferences = ref(browserLanguages())
  useEventListener(window, 'languagechange', () => { preferences.value = browserLanguages() })
  const language = computed(() => resolveLanguage(choice.value, preferences.value))
  const t = computed(() => translations[language.value])
  watchEffect(() => { document.documentElement.lang = languages[language.value].tag })
  return { choice, language, t }
})
