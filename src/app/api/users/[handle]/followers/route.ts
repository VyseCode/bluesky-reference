import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { listFollowers } from "@/lib/services/users";

type Ctx = { params: Promise<{ handle: string }> };

export async function GET(request: Request, ctx: Ctx) {
  try {
    const { handle } = await ctx.params;
    const session = await requireSession();
    const url = new URL(request.url);
    const result = await listFollowers(
      decodeURIComponent(handle),
      session.userId,
      url.searchParams.get("cursor"),
      url.searchParams.get("limit"),
    );
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
