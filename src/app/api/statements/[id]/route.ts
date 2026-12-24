import { NextResponse } from "next/server";
import {
  isValidUuid,
  jsonError,
  requireUserSession,
} from "../../../../lib/db/api-helpers";
import {
  deleteStatementById,
  getStatementWithFlaggedRows,
} from "../../../../lib/db/statements";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!isValidUuid(id)) return jsonError("not_found", 404);

  const result = await getStatementWithFlaggedRows(
    auth.supabase,
    auth.userId,
    id
  );
  if (!result) return jsonError("not_found", 404);

  return NextResponse.json(result, { status: 200 });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!isValidUuid(id)) return jsonError("not_found", 404);

  const deleted = await deleteStatementById(auth.supabase, auth.userId, id);
  if (!deleted) return jsonError("not_found", 404);

  return NextResponse.json({ deleted: true }, { status: 200 });
}
