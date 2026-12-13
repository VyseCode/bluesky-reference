import { requireSession } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/api";
import { addListMemberSchema } from "@/lib/schemas";
import { addListMember, removeListMember } from "@/lib/services/social";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const session = await requireSession();
    const body = addListMemberSchema.parse(await readJson(request));
    const list = await addListMember(id, session.userId, body.handle);
    return ok({ list });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const session = await requireSession();
    const body = addListMemberSchema.parse(await readJson(request));
    const list = await removeListMember(id, session.userId, body.handle);
    return ok({ list });
  } catch (error) {
    return handleError(error);
  }
}
