import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getPostAnalytics } from "@/lib/services/posts";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    await requireSession();
    const analytics = await getPostAnalytics(id);
    return ok({ analytics });
  } catch (error) {
    return handleError(error);
  }
}
