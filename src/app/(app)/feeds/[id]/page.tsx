"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { apiGet, apiPost } from "@/lib/api-client";
import type { Feed, MeUser, Paged, SerializedPost } from "@/lib/types";
import { PostCard } from "@/components/PostCard";
import { AnalyticsPanel } from "@/components/AnalyticsPanel";
import { Button, EmptyState, ErrorState, SkeletonPost, formatCount, useToasts, Toasts } from "@/components/ui/primitives";
import { BackIcon, HeartIcon } from "@/components/icons";

export default function FeedDetailPage() {
  const params = useParams<{ id: string }>();
  const feedId = params.id ?? "";
  const router = useRouter();
  const [me, setMe] = useState<MeUser | null>(null);
  const [feed, setFeed] = useState<Feed | null>(null);
  const [posts, setPosts] = useState<SerializedPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [analyticsPostId, setAnalyticsPostId] = useState<string | null>(null);
  const { toasts, push } = useToasts();

  const load = useCallback(async () => {
    const [meRes, feedRes, postsRes] = await Promise.all([
      apiGet<{ user: MeUser | null }>("/api/auth/me"),
      apiGet<{ feed: Feed }>(`/api/feeds/${feedId}`),
      apiGet<Paged<SerializedPost>>(`/api/feeds/${feedId}/posts?limit=20`),
    ]);
    setMe(meRes.user);
    setFeed(feedRes.feed);
    setPosts(postsRes.items);
    setCursor(postsRes.nextCursor);
  }, [feedId]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load this feed.");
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

  const toggleLike = async () => {
    if (!feed) return;
    const prevLiked = Boolean(feed.likedByMe);
    const prevCount = feed.likeCount;
    setFeed({ ...feed, likedByMe: !prevLiked, likeCount: Math.max(0, prevCount + (prevLiked ? -1 : 1)) });
    try {
      const res = await apiPost<{ liked: boolean; likeCount: number }>(`/api/feeds/${feed.id}/like`);
      setFeed((prev) => (prev ? { ...prev, likedByMe: res.liked, likeCount: res.likeCount } : prev));
    } catch (err) {
      setFeed((prev) => (prev ? { ...prev, likedByMe: prevLiked, likeCount: prevCount } : prev));
      push(err instanceof Error ? err.message : "Could not update like.", "error");
    }
  };

  const togglePin = async () => {
    if (!feed) return;
    try {
      const res = await apiPost<{ pinned: boolean }>(`/api/feeds/${feed.id}/pin`);
      setFeed({ ...feed, pinned: res.pinned });
      push(res.pinned ? "Pinned to your home tabs." : "Unpinned.");
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not update pin.", "error");
    }
  };

  if (loading) {
    return (
      <div aria-busy="true">
        <SkeletonPost />
        <SkeletonPost />
      </div>
    );
  }

  if (error || !feed) {
    return (
      <div>
        <div className="flex items-center gap-4 px-4 py-3">
          <button type="button" aria-label="Go back" onClick={() => router.back()} className="rounded-full p-2 hover:bg-bg-hover">
            <BackIcon size={20} />
          </button>
          <h1 className="text-[19px] font-bold">Feed</h1>
        </div>
        <ErrorState message={error ?? "Feed not found."} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  return (
    <div>
      <div className="sticky top-[49px] z-30 flex items-center gap-4 border-b border-border-subtle bg-white/85 px-4 py-2 backdrop-blur sm:top-0">
        <button type="button" aria-label="Go back" onClick={() => router.back()} className="rounded-full p-2 transition-colors hover:bg-bg-hover">
          <BackIcon size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[19px] font-bold leading-tight">{feed.name}</h1>
          <p className="truncate text-[13px] text-text-secondary">
            by {feed.owner ? `@${feed.owner.handle}` : "someone"}
          </p>
        </div>
        <button
          type="button"
          aria-label={feed.likedByMe ? "Unlike feed" : "Like feed"}
          aria-pressed={Boolean(feed.likedByMe)}
          onClick={toggleLike}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[14px] transition-colors hover:text-like ${feed.likedByMe ? "text-like" : "text-text-secondary"}`}
        >
          <HeartIcon size={17} filled={Boolean(feed.likedByMe)} /> {formatCount(feed.likeCount)}
        </button>
        <Button size="sm" variant={feed.pinned ? "outline" : "secondary"} onClick={togglePin} aria-pressed={Boolean(feed.pinned)}>
          {feed.pinned ? "Pinned" : "Pin feed"}
        </Button>
      </div>

      <div className="border-b border-border-subtle px-4 py-3">
        {feed.description ? <p className="text-[15px]">{feed.description}</p> : null}
        <p className="mt-1 text-[13px] text-text-muted">
          Rules:{" "}
          {[
            feed.rules.keywords.length > 0 ? `${feed.rules.keywordMode} of [${feed.rules.keywords.join(", ")}]` : null,
            feed.rules.includeFollowed ? "people you follow" : null,
            feed.rules.minLikes > 0 ? `at least ${feed.rules.minLikes} likes` : null,
            `sorted by ${feed.rules.sort === "top" ? "top posts" : "newest"}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <Link href="/feeds" className="mt-1 inline-block text-[13px] text-accent hover:underline">
          Browse all feeds
        </Link>
      </div>

      {posts.length === 0 ? (
        <EmptyState title="No posts match yet" message="This feed's rules don't match anything right now. New posts will appear here automatically." />
      ) : (
        <>
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              meId={me?.id ?? null}
              showToast={push}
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
                    const res = await apiGet<Paged<SerializedPost>>(`/api/feeds/${feedId}/posts?limit=20&cursor=${encodeURIComponent(cursor)}`);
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
