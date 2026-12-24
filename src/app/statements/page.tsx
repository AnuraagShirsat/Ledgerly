import React from "react";
import { AppShell } from "@/components/AppShell";
import { StatementsWorkspace } from "@/components/StatementsWorkspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function StatementsPage() {
  let userEmail: string | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userEmail = user?.email ?? null;
  } catch {
    userEmail = null;
  }

  return (
    <AppShell
      userEmail={userEmail}
      sessionExpired={!userEmail}
      navLinks={[
        { label: "Upload", href: "/upload" },
        { label: "Payees", href: "/payees" },
        { label: "Statements", href: "/statements", active: true },
      ]}
    >
      <StatementsWorkspace />
    </AppShell>
  );
}
