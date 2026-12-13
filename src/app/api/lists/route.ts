import { requireSession } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/api";
import { createModListSchema } from "@/lib/schemas";
import { listModLists, createModList } from "@/lib/services/social";

export async function GET() {
  try {
    const session = await requireSession();
    const lists = await listModLists(session.userId);
    return ok({ lists });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = createModListSchema.parse(await readJson(request));
    const list = await createModList(session.userId, body);
    return ok({ list }, 201);
  } catch (error) {
    return handleError(error);
  }
}
