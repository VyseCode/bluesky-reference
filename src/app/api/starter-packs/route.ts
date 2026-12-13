import { requireSession } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/api";
import { createStarterPackSchema } from "@/lib/schemas";
import { listStarterPacks, createStarterPack } from "@/lib/services/social";

export async function GET() {
  try {
    const session = await requireSession();
    const packs = await listStarterPacks(session.userId);
    return ok({ packs });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = createStarterPackSchema.parse(await readJson(request));
    const pack = await createStarterPack(session.userId, body);
    return ok({ pack }, 201);
  } catch (error) {
    return handleError(error);
  }
}
