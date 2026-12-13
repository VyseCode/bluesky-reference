import { cookies } from "next/headers";
import { handleError, ok } from "@/lib/api";
import { SESSION_COOKIE } from "@/lib/auth";

export async function POST() {
  try {
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return ok({ loggedOut: true });
  } catch (error) {
    return handleError(error);
  }
}
