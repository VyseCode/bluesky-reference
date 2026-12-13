import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getStarterPack } from "@/lib/services/social";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const session = await requireSession();
    const pack = await getStarterPack(id, session.userId);
    return ok({ pack });
  } catch (error) {
    return handleError(error);
  }
}
