import { requireSession, getSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getPostDetail, deletePost } from "@/lib/services/posts";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const session = await getSession();
    const post = await getPostDetail(id, session?.userId ?? null);
    return ok({ post });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const session = await requireSession();
    const result = await deletePost(id, session.userId);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
