import { requireSession } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/api";
import { createFeedSchema } from "@/lib/schemas";
import { listFeeds, createFeed } from "@/lib/services/feeds";

export async function GET() {
  try {
    const session = await requireSession();
    const result = await listFeeds(session.userId);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = createFeedSchema.parse(await readJson(request));
    const feed = await createFeed(session.userId, body);
    return ok({ feed }, 201);
  } catch (error) {
    return handleError(error);
  }
}
