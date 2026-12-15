import { cookies } from "next/headers";
import type { ActorRole } from "@/domain/types";
import { translator } from "./i18n";

export async function session() {
  const c = await cookies();
  const role = (c.get("role")?.value as ActorRole) || "owner";
  const lang = c.get("lang")?.value || "en";
  return { role, lang, t: translator(lang) };
}
