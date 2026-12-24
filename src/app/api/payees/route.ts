import { NextResponse } from "next/server";
import {
  isValidUuid,
  jsonError,
  requireUserSession,
} from "../../../lib/db/api-helpers";
import { listRankedPayees } from "../../../lib/db/payees";

export async function GET(request: Request) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const statementId = searchParams.get("statement_id") ?? undefined;
  if (statementId !== undefined && !isValidUuid(statementId)) {
    return jsonError("validation_failed", 400);
  }

  const result = await listRankedPayees(auth.supabase, auth.userId, statementId);
  return NextResponse.json(result, { status: 200 });
}
