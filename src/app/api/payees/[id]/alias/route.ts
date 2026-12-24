import { NextResponse } from "next/server";
import { PatchAliasRequestSchema } from "../../../../../types";
import {
  isValidUuid,
  jsonError,
  parseJsonBody,
  requireUserSession,
} from "../../../../../lib/db/api-helpers";
import { updatePayeeAlias } from "../../../../../lib/db/payees";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!isValidUuid(id)) return jsonError("not_found", 404);

  const parsed = await parseJsonBody(
    request,
    PatchAliasRequestSchema,
    "validation_failed"
  );
  if (parsed.errorResponse) return parsed.errorResponse;

  const payee = await updatePayeeAlias(
    auth.supabase,
    auth.userId,
    id,
    parsed.data.alias
  );
  if (!payee) return jsonError("not_found", 404);

  return NextResponse.json({ payee }, { status: 200 });
}
