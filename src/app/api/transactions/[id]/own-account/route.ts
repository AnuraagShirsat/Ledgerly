import { NextResponse } from "next/server";
import { OwnAccountRequestSchema } from "../../../../../types";
import {
  isValidUuid,
  jsonError,
  parseJsonBody,
  requireUserSession,
} from "../../../../../lib/db/api-helpers";
import { setTransactionOwnAccount } from "../../../../../lib/db/transactions";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!isValidUuid(id)) return jsonError("not_found", 404);

  const parsed = await parseJsonBody(
    request,
    OwnAccountRequestSchema,
    "validation_failed"
  );
  if (parsed.errorResponse) return parsed.errorResponse;

  const transaction = await setTransactionOwnAccount(
    auth.supabase,
    auth.userId,
    id,
    parsed.data.is_own_account
  );
  if (!transaction) return jsonError("not_found", 404);

  return NextResponse.json({ transaction }, { status: 200 });
}
