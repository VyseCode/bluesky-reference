import { connectDB } from "@/lib/db";
import { handleError, ok } from "@/lib/api";

export async function GET() {
  try {
    await connectDB();
    return ok({ status: "ok", db: "bluesky_ref" });
  } catch (error) {
    return handleError(error);
  }
}
