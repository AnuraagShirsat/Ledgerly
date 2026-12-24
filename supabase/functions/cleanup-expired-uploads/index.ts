// 1-hour backstop cleanup job for statement-uploads (ARCHITECTURE §4).
// Runs in Supabase Edge Function (Deno) using only @supabase/supabase-js;
// does not import Node-only PDF/OCR dependencies from src/lib/ai.

// @ts-expect-error Deno Edge Function URL import resolved by Deno runtime
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

declare const Deno:
  | {
      env: { get(key: string): string | undefined };
      serve(handler: () => Promise<Response> | Response): void;
    }
  | undefined;

const BUCKET = "statement-uploads";
const ONE_HOUR_MS = 60 * 60 * 1000;

export async function sweepExpiredUploads(
  supabaseUrl: string,
  serviceRoleKey: string,
  nowMs = Date.now()
): Promise<{ deleted: number }> {
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: folders, error } = await supabase.storage
    .from(BUCKET)
    .list("", { limit: 1000 });
  if (error || !folders) {
    throw error ?? new Error("Failed to list storage bucket");
  }

  const cutoff = nowMs - ONE_HOUR_MS;
  const expiredPaths: string[] = [];

  for (const entry of folders) {
    if (entry.id) {
      const createdAt = entry.created_at ? Date.parse(entry.created_at) : nowMs;
      if (createdAt < cutoff) {
        expiredPaths.push(entry.name);
      }
      continue;
    }

    const { data: children } = await supabase.storage
      .from(BUCKET)
      .list(entry.name, { limit: 1000 });
    for (const child of children ?? []) {
      const createdAt = child.created_at ? Date.parse(child.created_at) : nowMs;
      if (createdAt < cutoff) {
        expiredPaths.push(`${entry.name}/${child.name}`);
      }
    }
  }

  if (expiredPaths.length > 0) {
    const { error: removeError } = await supabase.storage
      .from(BUCKET)
      .remove(expiredPaths);
    if (removeError) throw removeError;
  }

  return { deleted: expiredPaths.length };
}

if (typeof Deno !== "undefined" && "serve" in Deno) {
  Deno.serve(async () => {
    const url = Deno.env.get("SUPABASE_URL") ?? "";
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!url || !key) {
      return new Response(JSON.stringify({ error: "missing_env" }), {
        status: 500,
      });
    }
    const result = await sweepExpiredUploads(url, key);
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
}
