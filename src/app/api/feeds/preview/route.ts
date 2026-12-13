import { requireSession } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/api";
import { feedPreviewSchema } from "@/lib/schemas";
import { queryFeedPosts } from "@/lib/services/feeds";

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = feedPreviewSchema.parse(await readJson(request));
    const result = await queryFeedPosts(
      session.userId,
      body.rules,
      null,
      body.limit ? String(body.limit) : "10",
    );
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
