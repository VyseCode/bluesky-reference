import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { toggleStarterPackLike } from "@/lib/services/social";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const session = await requireSession();
    const result = await toggleStarterPackLike(id, session.userId);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
