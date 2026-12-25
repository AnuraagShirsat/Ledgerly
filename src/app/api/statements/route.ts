import { after, NextResponse } from "next/server";
import { DeleteAllStatementsRequestSchema } from "../../../types";
import {
  jsonError,
  parseJsonBody,
  requireUserSession,
} from "../../../lib/db/api-helpers";
import {
  MAX_UPLOAD_BYTES,
  createStatementWithFiles,
  deleteAllUserData,
  detectSourceType,
  listStatements,
  type UploadedStatementPage,
} from "../../../lib/db/statements";
import { createSupabaseAdminClient } from "../../../lib/supabase/admin";

export async function GET() {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const statements = await listStatements(auth.supabase, auth.userId);
  return NextResponse.json({ statements }, { status: 200 });
}

export async function POST(request: Request) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_UPLOAD_BYTES) {
      return jsonError("payload_too_large", 413);
    }
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("validation_failed", 400);
  }

  const rawFiles = [
    ...formData.getAll("files[]"),
    ...formData.getAll("files"),
  ].filter((entry): entry is File => entry instanceof File);

  if (rawFiles.length === 0) {
    return jsonError("validation_failed", 400);
  }

  const rawOrders = formData.getAll("page_order").map((v) => Number(v));

  let totalBytes = 0;
  const pages: UploadedStatementPage[] = [];

  for (let i = 0; i < rawFiles.length; i++) {
    const file = rawFiles[i];
    totalBytes += file.size;
    if (totalBytes > MAX_UPLOAD_BYTES) {
      return jsonError("payload_too_large", 413);
    }

    const sourceType = detectSourceType(file.name, file.type);
    if (!sourceType) {
      return jsonError("unsupported_file_type", 400);
    }

    const orderCandidate = rawOrders[i];
    const pageOrder =
      Number.isInteger(orderCandidate) && orderCandidate >= 1
        ? orderCandidate
        : i + 1;

    const bytes = new Uint8Array(await file.arrayBuffer());
    pages.push({
      page_order: pageOrder,
      source_type: sourceType,
      bytes,
      contentType: file.type || "application/octet-stream",
    });
  }

  const adminSupabase = createSupabaseAdminClient();
  const result = await createStatementWithFiles(
    auth.supabase,
    adminSupabase,
    auth.userId,
    pages,
    (task) => {
      try {
        after(task);
      } catch {
        // Vitest invokes route handlers outside Next.js request scope.
        void task();
      }
    }
  );

  return NextResponse.json(result, { status: 201 });
}

export async function DELETE(request: Request) {
  const auth = await requireUserSession();
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody(
    request,
    DeleteAllStatementsRequestSchema,
    "confirmation_required"
  );
  if (parsed.errorResponse) return parsed.errorResponse;

  const deletedCount = await deleteAllUserData(auth.supabase, auth.userId);
  return NextResponse.json({ deleted_count: deletedCount }, { status: 200 });
}
