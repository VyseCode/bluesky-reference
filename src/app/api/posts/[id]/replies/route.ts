import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { listReplies } from "@/lib/services/posts";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const session = await requireSession();
    const url = new URL(request.url);
    const result = await listReplies(id, session.userId, url.searchParams.get("cursor"), url.searchParams.get("limit"));
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
