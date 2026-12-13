import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getTimeline } from "@/lib/services/feeds";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const url = new URL(request.url);
    const feedParam = url.searchParams.get("feed");
    const feed = feedParam === "discover" ? "discover" : "following";
    const result = await getTimeline(
      session.userId,
      feed,
      url.searchParams.get("cursor"),
      url.searchParams.get("limit"),
    );
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
