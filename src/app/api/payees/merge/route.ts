import { NextResponse } from "next/server";
import { MergePayeesRequestSchema } from "../../../../types";
import {
  jsonError,
  parseJsonBody,
  requireUserSession,
} from "../../../../lib/db/api-helpers";
import { mergePayees } from "../../../../lib/db/payees";

export async function POST(request: Request) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody(
    request,
    MergePayeesRequestSchema,
    "validation_failed"
  );
  if (parsed.errorResponse) return parsed.errorResponse;

  const outcome = await mergePayees(
    auth.supabase,
    auth.userId,
    parsed.data.primary_payee_id,
    parsed.data.merged_payee_id
  );

  if (outcome.status === "cannot_merge_self") {
    return jsonError("cannot_merge_self", 400);
  }
  if (outcome.status === "not_found") {
    return jsonError("not_found", 404);
  }

  return NextResponse.json(
    { primary_payee: outcome.primary_payee },
    { status: 200 }
  );
}
