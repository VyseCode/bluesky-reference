import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { unreadCount } from "@/lib/services/social";

export async function GET() {
  try {
    const session = await requireSession();
    const result = await unreadCount(session.userId);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
