"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiGet } from "@/lib/api-client";
import type { MeUser, Paged, SerializedPost } from "@/lib/types";
import { PostCard } from "@/components/PostCard";
import { AnalyticsPanel } from "@/components/AnalyticsPanel";
import { Button, EmptyState, ErrorState, SkeletonPost, useToasts, Toasts } from "@/components/ui/primitives";

export default function BookmarksPage() {
  const [me, setMe] = useState<MeUser | null>(null);
  const [posts, setPosts] = useState<SerializedPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [analyticsPostId, setAnalyticsPostId] = useState<string | null>(null);
  const { toasts, push } = useToasts();

  const load = useCallback(async () => {
    const [meRes, res] = await Promise.all([
      apiGet<{ user: MeUser | null }>("/api/auth/me"),
      apiGet<Paged<SerializedPost>>("/api/users/me/bookmarks?limit=20"),
    ]);
    setMe(meRes.user);
    setPosts(res.items);
    setCursor(res.nextCursor);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load your bookmarks.");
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

  if (loading) {
    return (
      <div aria-busy="true">
        <SkeletonPost />
        <SkeletonPost />
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <div className="border-b border-border-subtle px-4 py-3">
          <h1 className="text-[19px] font-bold">Bookmarks</h1>
        </div>
        <ErrorState message={error} onRetry={() => void load()} />
        <Toasts toasts={toasts} />
      </div>
    );
  }

  return (
    <div>
      <div className="sticky top-[49px] z-30 border-b border-border-subtle bg-white/85 px-4 py-3 backdrop-blur sm:top-0">
        <h1 className="text-[19px] font-bold">Bookmarks</h1>
        <p className="text-[13px] text-text-secondary">Only you can see these.</p>
      </div>

      {posts.length === 0 ? (
        <EmptyState
          title="No bookmarks yet"
          message="Tap the bookmark icon on any post to save it here for later. Bookmarks are private — nobody else can see them."
          action={
            <Link href="/" className="text-[15px] font-bold text-accent hover:underline">
              Browse your timeline
            </Link>
          }
        />
      ) : (
        <>
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              meId={me?.id ?? null}
              showToast={push}
              onChanged={(updated) =>
                setPosts((prev) =>
                  updated.bookmarkedByMe
                    ? prev.map((p) => (p.id === updated.id ? updated : p))
                    : prev.filter((p) => p.id !== updated.id),
                )
              }
              onAnalytics={(p) => setAnalyticsPostId(p.id)}
              onDeleted={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
            />
          ))}
          {cursor ? (
            <div className="flex justify-center py-4">
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    const res = await apiGet<Paged<SerializedPost>>(
                      `/api/users/me/bookmarks?limit=20&cursor=${encodeURIComponent(cursor)}`,
                    );
                    setPosts((prev) => [...prev, ...res.items]);
                    setCursor(res.nextCursor);
                  } catch (err) {
                    push(err instanceof Error ? err.message : "Could not load more.", "error");
                  }
                }}
              >
                Load more
              </Button>
            </div>
          ) : null}
        </>
      )}

      <AnalyticsPanel postId={analyticsPostId} open={Boolean(analyticsPostId)} onClose={() => setAnalyticsPostId(null)} />
      <Toasts toasts={toasts} />
    </div>
  );
}
