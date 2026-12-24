import { NextResponse } from "next/server";
import {
  isValidUuid,
  jsonError,
  requireUserSession,
} from "../../../../lib/db/api-helpers";
import { getPayeeDetail } from "../../../../lib/db/payees";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!isValidUuid(id)) return jsonError("not_found", 404);

  const detail = await getPayeeDetail(auth.supabase, auth.userId, id);
  if (!detail) return jsonError("not_found", 404);

  return NextResponse.json(detail, { status: 200 });
}
