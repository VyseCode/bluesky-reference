import { ApiError } from "@/lib/api";

export function clampLimit(raw: string | null | undefined, fallback = 20): number {
  const n = raw === null || raw === undefined ? NaN : Number.parseInt(raw, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(100, Math.max(1, n));
}

export type Cursor = { createdAt: Date; id: string };

export function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ c: createdAt.toISOString(), i: id })).toString(
    "base64url",
  );
}

export function decodeCursor(raw: string | null | undefined): Cursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as {
      c?: unknown;
      i?: unknown;
    };
    if (typeof parsed.c !== "string" || typeof parsed.i !== "string") {
      throw new Error("bad cursor");
    }
    const createdAt = new Date(parsed.c);
    if (Number.isNaN(createdAt.getTime()) || !/^[a-f\d]{24}$/i.test(parsed.i)) {
      throw new Error("bad cursor");
    }
    return { createdAt, id: parsed.i };
  } catch {
    throw new ApiError("Invalid pagination cursor.", 400, "validation");
  }
}

export function cursorFilter(cursor: Cursor | null) {
  if (!cursor) return {};
  return {
    $or: [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
    ],
  };
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
