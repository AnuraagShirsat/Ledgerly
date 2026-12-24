import React from "react";
import { AppShell } from "@/components/AppShell";
import { PayeeDetailWorkspace } from "@/components/PayeeDetailWorkspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface PayeeDetailPageProps {
  params: Promise<{ payeeId: string }>;
}

export default async function PayeeDetailPage({ params }: PayeeDetailPageProps) {
  const { payeeId } = await params;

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
    >
      <PayeeDetailWorkspace payeeId={payeeId} />
    </AppShell>
  );
}
