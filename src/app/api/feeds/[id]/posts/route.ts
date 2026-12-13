import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getFeed, queryFeedPosts } from "@/lib/services/feeds";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const session = await requireSession();
    const feed = await getFeed(id, session.userId);
    const url = new URL(request.url);
    const result = await queryFeedPosts(
      session.userId,
      feed.rules ?? { keywords: [], keywordMode: "any", includeFollowed: false, minLikes: 0, sort: "new" },
      url.searchParams.get("cursor"),
      url.searchParams.get("limit"),
    );
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
