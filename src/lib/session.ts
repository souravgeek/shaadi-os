import { cookies } from "next/headers";
import { translator } from "./i18n";

export async function session() {
  const c = await cookies();
  const lang = c.get("lang")?.value === "hi" ? "hi" : "en";
  return { lang, t: translator(lang), present: c.get("present")?.value === "1", clock: Number(c.get("tt")?.value ?? 0) || 0 };
}
