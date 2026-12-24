import React from "react";
import { AppShell } from "@/components/AppShell";
import { ReviewWorkspace } from "@/components/ReviewWorkspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface ReviewPageProps {
  params: Promise<{ statementId: string }>;
}

export default async function ReviewPage({ params }: ReviewPageProps) {
  const { statementId } = await params;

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
        { label: "Statements", href: "/statements" },
      ]}
    >
      <ReviewWorkspace statementId={statementId} />
    </AppShell>
  );
}
