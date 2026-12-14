import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { listMyBookmarks } from "@/lib/services/posts";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const url = new URL(request.url);
    const result = await listMyBookmarks(
      session.userId,
      url.searchParams.get("cursor"),
      url.searchParams.get("limit"),
    );
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
