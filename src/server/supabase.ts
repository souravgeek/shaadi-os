import type { DB } from "./store";

// Use the Data API over HTTPS so serverless functions need no Postgres sockets.
// Never pass these headers, connection settings or response bodies to clients.
export function supabaseStore(key: "db" | "trial_v1" = "db") {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !secret?.startsWith("sb_secret_")) {
    throw new Error("Configure SUPABASE_URL and a server-side SUPABASE_SECRET_KEY.");
  }

  async function request(method: "GET" | "POST" | "PATCH", query: string, body?: object) {
    const response = await fetch(`${url}/rest/v1/shaadi_store?${query}`, {
      method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
      headers: {
        apikey: secret!,
        "Content-Type": "application/json",
        ...(body && { Prefer: "return=representation" }),
      },
      body: body && JSON.stringify(body),
    });
    if (!response.ok) {
      // The first two requests may both find an empty store. Only one can insert.
      if (method === "POST" && response.status === 409 && (await response.json()).code === "23505") return [];
      throw Object.assign(new Error("Supabase store request failed"), { code: `HTTP_${response.status}` });
    }
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length > 1 || (rows.length && !Number.isSafeInteger(rows[0]?.version))) {
      throw new Error("Unexpected Supabase store response");
    }
    return rows;
  }

  return {
    async load(): Promise<{ doc: DB; version: string } | null> {
      const [row] = await request("GET", `key=eq.${key}&select=doc,version`);
      if (!row) return null;
      if (!Array.isArray(row.doc?.weddings) || !Array.isArray(row.doc?.events)) {
        throw new Error("Invalid Supabase wedding document");
      }
      return { doc: row.doc, version: String(row.version) };
    },
    async save(doc: DB, previous: string | null): Promise<string | null> {
      const [row] = previous === null
        ? await request("POST", "select=version", { key, doc, version: 1 })
        : await request("PATCH", `key=eq.${key}&version=eq.${previous}&select=version`, {
            doc, version: Number(previous) + 1, updated_at: new Date().toISOString(),
          });
      return row ? String(row.version) : null;
    },
  };
}
