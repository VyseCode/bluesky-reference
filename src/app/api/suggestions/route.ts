import { requireSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getSuggestions } from "@/lib/services/users";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const url = new URL(request.url);
    const suggestions = await getSuggestions(session.userId, url.searchParams.get("limit"));
    return ok({ suggestions });
  } catch (error) {
    return handleError(error);
  }
}
