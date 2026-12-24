import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const DEMO_EMAIL = "demo@ledgerly.test";

async function resetDemo() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to reset demo in production.");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) throw listErr;

  const demoUser = listData.users.find((u) => u.email === DEMO_EMAIL);
  if (demoUser) {
    await supabase.from("statements").delete().eq("user_id", demoUser.id);
    await supabase.from("payee_merges").delete().eq("user_id", demoUser.id);
    await supabase.from("payees").delete().eq("user_id", demoUser.id);
  }

  execFileSync(process.execPath, ["scripts/seed.ts"], { stdio: "inherit" });
  console.log("Demo data reset complete.");
}

resetDemo().catch((err) => {
  console.error("Reset demo failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
