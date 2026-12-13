import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { searchAtmos } from "@/lib/services/social";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim();
    if (q.length < 2) {
      return ok({ items: [], nextCursor: null, suggestions: [] });
    }
    const typeParam = url.searchParams.get("type");
    const type = typeParam === "people" ? "people" : "posts";
    const result = await searchAtmos(
      session.userId,
      q.slice(0, 100),
      type,
      url.searchParams.get("cursor"),
      url.searchParams.get("limit"),
    );
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
