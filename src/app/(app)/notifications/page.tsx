"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiGet, apiPost } from "@/lib/api-client";
import type { AppNotification, Paged } from "@/lib/types";
import { Avatar, Button, EmptyState, ErrorState, SkeletonPost, useToasts, Toasts } from "@/components/ui/primitives";
import { HeartIcon, ReplyIcon, RepostIcon, ProfileIcon, QuoteIcon } from "@/components/icons";

const COPY: Record<AppNotification["type"], string> = {
  like: "liked your post",
  reply: "replied to your post",
  repost: "reposted your post",
  follow: "followed you",
  quote: "quoted your post",
};

function iconFor(type: AppNotification["type"]) {
  switch (type) {
    case "like":
      return <HeartIcon size={22} filled />;
    case "reply":
      return <ReplyIcon size={22} />;
    case "repost":
      return <RepostIcon size={22} />;
    case "follow":
      return <ProfileIcon size={22} />;
    case "quote":
      return <QuoteIcon size={22} />;
  }
}

function colorFor(type: AppNotification["type"]) {
  switch (type) {
    case "like":
      return "text-like";
    case "repost":
      return "text-repost";
    default:
      return "text-accent";
  }
}

export default function NotificationsPage() {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { toasts, push } = useToasts();

  const load = useCallback(async (append: boolean, cur: string | null) => {
    const res = await apiGet<Paged<AppNotification>>(
      `/api/notifications?limit=20${cur ? `&cursor=${encodeURIComponent(cur)}` : ""}`,
    );
    setItems((prev) => (append ? [...prev, ...res.items] : res.items));
    setCursor(res.nextCursor);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        await load(false, null);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load notifications.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const t = window.setTimeout(run, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [load]);

  const markAll = async () => {
    try {
      await apiPost("/api/notifications/read-all");
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      push("All notifications marked as read.");
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not mark as read.", "error");
    }
  };

  return (
    <div>
      <div className="sticky top-[49px] z-30 flex items-center justify-between border-b border-border-subtle bg-white/85 px-4 py-3 backdrop-blur sm:top-0">
        <h1 className="text-[19px] font-bold">Notifications</h1>
        <Button variant="ghost" size="sm" onClick={markAll}>
          Mark all read
        </Button>
      </div>

      {loading ? (
        <div aria-busy="true">
          <SkeletonPost />
          <SkeletonPost />
          <SkeletonPost />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load(false, null)} />
      ) : items.length === 0 ? (
        <EmptyState title="No notifications yet" message="When people like, reply, repost, or follow you, it will show up here." />
      ) : (
        <>
          <ul className="divide-y divide-border-subtle">
            {items.map((n) => (
              <li key={n.id} className={`transition-colors hover:bg-bg-hover ${n.read ? "" : "bg-accent/5"}`}>
                <div className="flex gap-3 px-4 py-3">
                  <span className={colorFor(n.type)}>{iconFor(n.type)}</span>
                  <div className="min-w-0 flex-1">
                    {n.actor ? (
                      <Link href={`/profile/${encodeURIComponent(n.actor.handle)}`} className="inline-flex items-center gap-2" aria-label={`View ${n.actor.displayName}`}>
                        <Avatar name={n.actor.displayName} color={n.actor.avatarColor} size={32} />
                      </Link>
                    ) : null}
                    <p className="mt-1 text-[15px]">
                      <span className="font-bold">{n.actor?.displayName ?? "Someone"}</span>{" "}
                      <span className="text-text-secondary">{COPY[n.type]}</span>
                    </p>
                    {n.postId ? (
                      <Link href={`/post/${n.postId}`} className="text-[14px] text-accent hover:underline">
                        View post
                      </Link>
                    ) : null}
                    {!n.read ? <span className="ml-2 inline-block h-2 w-2 rounded-full bg-accent align-middle" aria-label="Unread" /> : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {cursor ? (
            <div className="flex justify-center py-4">
              <Button variant="outline" onClick={() => void load(true, cursor).catch((e) => push(e instanceof Error ? e.message : "Could not load more.", "error"))}>
                Load more
              </Button>
            </div>
          ) : null}
        </>
      )}
      <Toasts toasts={toasts} />
    </div>
  );
}
