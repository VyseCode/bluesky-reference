import { requireSession } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/api";
import { createPostSchema } from "@/lib/schemas";
import { createPost } from "@/lib/services/posts";

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = createPostSchema.parse(await readJson(request));
    const post = await createPost(session.userId, body);
    return ok({ post }, 201);
  } catch (error) {
    return handleError(error);
  }
}
