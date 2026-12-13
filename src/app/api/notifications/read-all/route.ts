import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { markAllRead } from "@/lib/services/social";

export async function POST() {
  try {
    const session = await requireSession();
    const result = await markAllRead(session.userId);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
