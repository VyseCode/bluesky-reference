import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { listUserPosts } from "@/lib/services/posts";

type Ctx = { params: Promise<{ handle: string }> };

export async function GET(request: Request, ctx: Ctx) {
  try {
    const { handle } = await ctx.params;
    const session = await requireSession();
    const url = new URL(request.url);
    const tabParam = url.searchParams.get("tab");
    const tab = tabParam === "replies" || tabParam === "media" || tabParam === "likes" ? tabParam : "posts";
    const result = await listUserPosts(
      decodeURIComponent(handle),
      session.userId,
      tab,
      url.searchParams.get("cursor"),
      url.searchParams.get("limit"),
    );
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
