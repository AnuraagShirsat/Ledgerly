import { NextResponse } from "next/server";
import {
  isValidUuid,
  jsonError,
  requireUserSession,
} from "../../../../../lib/db/api-helpers";
import { unmergePayee } from "../../../../../lib/db/payees";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!isValidUuid(id)) return jsonError("not_found", 404);

  const outcome = await unmergePayee(auth.supabase, auth.userId, id);
  if (outcome.status === "not_found") return jsonError("not_found", 404);
  if (outcome.status === "not_merged") return jsonError("not_merged", 400);

  return NextResponse.json({ payee: outcome.payee }, { status: 200 });
}
