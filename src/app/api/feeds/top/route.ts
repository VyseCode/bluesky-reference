import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getTopFeeds } from "@/lib/services/feeds";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const url = new URL(request.url);
    const feeds = await getTopFeeds(session.userId, url.searchParams.get("limit"));
    return ok({ feeds });
  } catch (error) {
    return handleError(error);
  }
}
