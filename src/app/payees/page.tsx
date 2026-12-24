import Link from "next/link";
import React from "react";
import { AppShell } from "@/components/AppShell";
import { PayeesWorkspace } from "@/components/PayeesWorkspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PayeesPage() {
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
        { label: "Payees", href: "/payees", active: true },
        { label: "Statements", href: "/statements" },
      ]}
      headerAction={
        <Link
          href="/upload"
          className="inline-flex min-h-[var(--token-target-min)] items-center rounded-[var(--token-radius-control)] border border-gold bg-gold px-[var(--token-space-3)] font-data text-[length:var(--token-text-sm)] font-medium text-[var(--token-text-on-accent)] hover:bg-subtle hover:text-ink focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
        >
          Upload statement
        </Link>
      }
    >
      <PayeesWorkspace />
    </AppShell>
  );
}
