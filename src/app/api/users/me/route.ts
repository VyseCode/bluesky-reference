import { requireSession } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/api";
import { updateMeSchema } from "@/lib/schemas";
import { getMe, updateMe } from "@/lib/services/users";

export async function GET() {
  try {
    const session = await requireSession();
    const user = await getMe(session.userId);
    return ok({ user });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession();
    const body = updateMeSchema.parse(await readJson(request));
    const user = await updateMe(session.userId, body);
    return ok({ user });
  } catch (error) {
    return handleError(error);
  }
}
