import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getProfile } from "@/lib/services/users";

type Ctx = { params: Promise<{ handle: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const { handle } = await ctx.params;
    const session = await requireSession();
    const profile = await getProfile(decodeURIComponent(handle), session.userId);
    return ok({ profile });
  } catch (error) {
    return handleError(error);
  }
}
