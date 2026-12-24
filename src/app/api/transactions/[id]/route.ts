import { NextResponse } from "next/server";
import { PatchTransactionRequestSchema } from "../../../../types";
import {
  isValidUuid,
  jsonError,
  parseJsonBody,
  requireUserSession,
} from "../../../../lib/db/api-helpers";
import {
  deleteTransactionById,
  patchTransaction,
} from "../../../../lib/db/transactions";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!isValidUuid(id)) return jsonError("not_found", 404);

  const parsed = await parseJsonBody(
    request,
    PatchTransactionRequestSchema,
    "validation_failed"
  );
  if (parsed.errorResponse) return parsed.errorResponse;

  const result = await patchTransaction(
    auth.supabase,
    auth.userId,
    id,
    parsed.data
  );
  if (!result) return jsonError("not_found", 404);

  return NextResponse.json(result, { status: 200 });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!isValidUuid(id)) return jsonError("not_found", 404);

  const deleted = await deleteTransactionById(auth.supabase, auth.userId, id);
  if (!deleted) return jsonError("not_found", 404);

  return NextResponse.json({ deleted: true }, { status: 200 });
}
