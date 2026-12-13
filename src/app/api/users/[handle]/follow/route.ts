import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { toggleFollow } from "@/lib/services/users";

type Ctx = { params: Promise<{ handle: string }> };

export async function POST(_request: Request, ctx: Ctx) {
  try {
    const { handle } = await ctx.params;
    const session = await requireSession();
    const result = await toggleFollow(session.userId, decodeURIComponent(handle));
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
