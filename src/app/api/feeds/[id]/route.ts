import { requireSession } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/api";
import { updateFeedSchema } from "@/lib/schemas";
import { getFeed, updateFeed, deleteFeed } from "@/lib/services/feeds";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const session = await requireSession();
    const feed = await getFeed(id, session.userId);
    return ok({ feed });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const session = await requireSession();
    const body = updateFeedSchema.parse(await readJson(request));
    const feed = await updateFeed(id, session.userId, body);
    return ok({ feed });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const session = await requireSession();
    const result = await deleteFeed(id, session.userId);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
