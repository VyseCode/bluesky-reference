import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models";
import { ApiError, handleError, ok, readJson } from "@/lib/api";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth";
import { registerSchema } from "@/lib/schemas";
import { meUser } from "@/lib/serialize";

const AVATAR_COLORS = [
  "#0085ff", "#f91880", "#00ba7c", "#f59e0b", "#8b5cf6",
  "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#0ea5e9",
];

export async function POST(request: Request) {
  try {
    const body = registerSchema.parse(await readJson(request));
    await connectDB();

    if (await User.exists({ email: body.email })) {
      throw new ApiError("An account with that email already exists.", 409, "conflict");
    }
    if (await User.exists({ handle: body.handle })) {
      throw new ApiError("That handle is already taken. Try adding numbers.", 409, "conflict");
    }

    const passwordHash = await bcrypt.hash(body.password, 12);
    const color = AVATAR_COLORS[body.handle.length % AVATAR_COLORS.length];
    const user = await User.create({
      email: body.email,
      password: passwordHash,
      handle: body.handle,
      displayName: body.displayName,
      avatarColor: color,
      bio: "",
    });

    const token = await signSession({ userId: user._id.toString(), email: user.email });
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());

    return ok({ user: meUser(user.toObject() as never) }, 201);
  } catch (error) {
    return handleError(error);
  }
}
