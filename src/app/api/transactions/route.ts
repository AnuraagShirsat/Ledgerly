import { NextResponse } from "next/server";
import { CreateTransactionRequestSchema } from "../../../types";
import {
  jsonError,
  parseJsonBody,
  requireUserSession,
} from "../../../lib/db/api-helpers";
import { createManualTransaction } from "../../../lib/db/transactions";

export async function POST(request: Request) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody(
    request,
    CreateTransactionRequestSchema,
    "validation_failed"
  );
  if (parsed.errorResponse) return parsed.errorResponse;

  const transaction = await createManualTransaction(
    auth.supabase,
    auth.userId,
    parsed.data
  );
  if (!transaction) return jsonError("not_found", 404);

  return NextResponse.json({ transaction }, { status: 201 });
}
