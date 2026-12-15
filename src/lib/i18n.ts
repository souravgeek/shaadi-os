import en from "../../messages/en.json";
import hi from "../../messages/hi.json";

// Localization framework from day one (brief §15). Add a catalogue per language; missing keys fall back to English.
export const CATALOGUES: Record<string, Record<string, string>> = { en, hi };
export const LANGUAGES = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
];

export function translator(lang: string) {
  const cat = CATALOGUES[lang] ?? en;
  return (key: keyof typeof en) => cat[key] ?? (en as Record<string, string>)[key] ?? key;
}
