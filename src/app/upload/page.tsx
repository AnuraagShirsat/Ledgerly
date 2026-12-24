import React from "react";
import { AppShell } from "@/components/AppShell";
import { UploadWorkspace } from "@/components/UploadWorkspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function UploadPage() {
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
        { label: "Upload", href: "/upload", active: true },
        { label: "Payees", href: "/payees" },
        { label: "Statements", href: "/statements" },
      ]}
    >
      <UploadWorkspace />
    </AppShell>
  );
}
