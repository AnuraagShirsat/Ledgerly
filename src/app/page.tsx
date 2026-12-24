import React from "react";
import { AppShell } from "@/components/AppShell";
import { LandingHero } from "@/components/LandingHero";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<{ auth_error?: string; next?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const isOAuthConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  let userEmail: string | null = null;
  if (isOAuthConfigured) {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      userEmail = user?.email ?? null;
    } catch {
      userEmail = null;
    }
  }

  return (
    <AppShell
      userEmail={userEmail}
      sessionExpired={Boolean(params.next && !userEmail)}
      navLinks={
        userEmail
          ? [
              { label: "Upload", href: "/upload" },
              { label: "Payees", href: "/payees" },
              { label: "Statements", href: "/statements" },
            ]
          : []
      }
    >
      <LandingHero
        isOAuthConfigured={isOAuthConfigured}
        authError={params.auth_error ?? null}
        userEmail={userEmail}
      />
    </AppShell>
  );
}
