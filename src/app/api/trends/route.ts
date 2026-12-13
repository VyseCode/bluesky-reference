import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getTrends } from "@/lib/services/feeds";

export async function GET(request: Request) {
  try {
    await requireSession();
    const url = new URL(request.url);
    const trends = await getTrends(url.searchParams.get("limit"));
    return ok({ trends });
  } catch (error) {
    return handleError(error);
  }
}
