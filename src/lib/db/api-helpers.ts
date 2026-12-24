import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "../supabase/server";

export const UuidSchema = z.string().uuid();

export function jsonError(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

export async function requireUserSession(): Promise<
  | { supabase: SupabaseClient; userId: string; errorResponse?: never }
  | { supabase?: never; userId?: never; errorResponse: NextResponse }
> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { errorResponse: jsonError("unauthorized", 401) };
  }

  return { supabase, userId: user.id };
}

export async function parseJsonBody<T>(
  request: Request,
  schema: z.ZodType<T>,
  errorCode = "validation_failed"
): Promise<
  | { data: T; errorResponse?: never }
  | { data?: never; errorResponse: NextResponse }
> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { errorResponse: jsonError(errorCode, 400) };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { errorResponse: jsonError(errorCode, 400) };
  }

  return { data: parsed.data };
}

export function isValidUuid(id: string): boolean {
  return UuidSchema.safeParse(id).success;
}
