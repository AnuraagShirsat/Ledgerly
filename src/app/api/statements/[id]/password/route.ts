import { NextResponse } from "next/server";
import { PasswordSubmitRequestSchema } from "../../../../../types";
import {
  isValidUuid,
  jsonError,
  parseJsonBody,
  requireUserSession,
} from "../../../../../lib/db/api-helpers";
import { submitStatementPassword } from "../../../../../lib/db/statements";
import { createSupabaseAdminClient } from "../../../../../lib/supabase/admin";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!isValidUuid(id)) return jsonError("not_found", 404);

  const parsed = await parseJsonBody(
    request,
    PasswordSubmitRequestSchema,
    "validation_failed"
  );
  if (parsed.errorResponse) return parsed.errorResponse;

  const adminSupabase = createSupabaseAdminClient();
  const outcome = await submitStatementPassword(
    auth.supabase,
    adminSupabase,
    auth.userId,
    id,
    parsed.data.password
  );

  if (outcome.status === "not_found") return jsonError("not_found", 404);
  if (outcome.status === "wrong_password") {
    return jsonError("wrong_password", 422);
  }
  if (outcome.status === "failed") {
    return NextResponse.json({ status: "failed" }, { status: 200 });
  }

  return NextResponse.json({ status: "processing" }, { status: 200 });
}
