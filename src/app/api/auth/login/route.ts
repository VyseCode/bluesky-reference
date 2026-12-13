import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models";
import { ApiError, handleError, ok, readJson } from "@/lib/api";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth";
import { loginSchema } from "@/lib/schemas";
import { meUser } from "@/lib/serialize";

export async function POST(request: Request) {
  try {
    const body = loginSchema.parse(await readJson(request));
    await connectDB();

    const user = await User.findOne({ email: body.email }).select("+password");
    if (!user || !(await bcrypt.compare(body.password, user.password))) {
      throw new ApiError("Invalid email or password.", 401, "unauthorized");
    }

    const token = await signSession({ userId: user._id.toString(), email: user.email });
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());

    return ok({ user: meUser(user.toObject() as never) });
  } catch (error) {
    return handleError(error);
  }
}
