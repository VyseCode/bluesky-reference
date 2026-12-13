"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet } from "@/lib/api-client";
import type { Feed, MeUser, Paged, SerializedPost } from "@/lib/types";
import { PostCard } from "@/components/PostCard";
import { Composer } from "@/components/Composer";
import { AnalyticsPanel } from "@/components/AnalyticsPanel";
import { EmptyState, ErrorState, SkeletonPost, Button, useToasts, Toasts } from "@/components/ui/primitives";
import { SparkleIcon } from "@/components/icons";

type Tab = { key: string; label: string; kind: "following" | "discover" | "custom"; feedId?: string };

export function FeedView({ me }: { me: MeUser }) {
  const [tabs, setTabs] = useState<Tab[]>([
    { key: "following", label: "Following", kind: "following" },
    { key: "discover", label: "Discover", kind: "discover" },
  ]);
  const [activeKey, setActiveKey] = useState("following");
  const [posts, setPosts] = useState<SerializedPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<SerializedPost | null>(null);
  const [quoteOf, setQuoteOf] = useState<SerializedPost | null>(null);
  const [analyticsPostId, setAnalyticsPostId] = useState<string | null>(null);
  const { toasts, push } = useToasts();
  const sentinelRef = useRef<HTMLDivElement>(null);

  const activeTab = tabs.find((t) => t.key === activeKey) ?? tabs[0];

  const fetchPage = useCallback(
    async (append: boolean, cur: string | null) => {
      const path =
        activeTab.kind === "custom"
          ? `/api/feeds/${activeTab.feedId}/posts?limit=20${cur ? `&cursor=${encodeURIComponent(cur)}` : ""}`
          : `/api/timeline?feed=${activeTab.kind}&limit=20${cur ? `&cursor=${encodeURIComponent(cur)}` : ""}`;
      const res = await apiGet<Paged<SerializedPost>>(path);
      setPosts((prev) => (append ? [...prev, ...res.items] : res.items));
      setCursor(res.nextCursor);
      return res;
    },
    [activeTab],
  );

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await fetchPage(false, null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your feed.");
    } finally {
      setLoading(false);
    }
  }, [fetchPage]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadInitial();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadInitial]);

  useEffect(() => {
    let cancelled = false;
    const loadTabs = async () => {
      try {
        const res = await apiGet<{ mine: Feed[]; discover: Feed[] }>("/api/feeds");
        if (cancelled) return;
        const pinned = [...res.mine, ...res.discover].filter((f) => f.pinned);
        setTabs([
          { key: "following", label: "Following", kind: "following" },
          { key: "discover", label: "Discover", kind: "discover" },
          ...pinned.map((f) => ({ key: `feed-${f.id}`, label: f.name, kind: "custom" as const, feedId: f.id })),
        ]);
      } catch {
        // Keep default tabs.
      }
    };
    const t = window.setTimeout(loadTabs, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && cursor && !loading && !loadingMore) {
          setLoadingMore(true);
          fetchPage(true, cursor)
            .catch((err) => push(err instanceof Error ? err.message : "Could not load more posts.", "error"))
            .finally(() => setLoadingMore(false));
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [cursor, loading, loadingMore, fetchPage, push]);

  const handlePosted = (post: SerializedPost) => {
    if (post.replyToId) {
      setPosts((prev) =>
        prev.map((p) => (p.id === post.replyToId ? { ...p, repliesCount: p.repliesCount + 1 } : p)),
      );
      push("Your reply was posted.");
    } else {
      setPosts((prev) => [post, ...prev]);
      push("Your post was sent.");
    }
    setReplyTo(null);
    setQuoteOf(null);
  };

  return (
    <div>
      <div className="sticky top-[49px] z-30 border-b border-border-subtle bg-white/85 backdrop-blur sm:top-0">
        <div className="flex items-center gap-2 px-4 pt-3 sm:hidden">
          <SparkleIcon size={18} />
          <h1 className="text-[19px] font-bold">Home</h1>
        </div>
        <div role="tablist" aria-label="Feeds" className="flex overflow-x-auto">
          {tabs.map((tab) => {
            const active = tab.key === activeKey;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveKey(tab.key)}
                className="relative flex-1 whitespace-nowrap px-4 py-3.5 text-[15px] transition-colors hover:bg-bg-hover"
              >
                <span className={active ? "font-bold text-text-primary" : "font-medium text-text-secondary"}>
                  {tab.label}
                </span>
                {active ? (
                  <span className="absolute inset-x-4 bottom-0 h-1 rounded-full bg-accent" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab.kind !== "custom" ? (
        <Composer me={me} replyTo={replyTo} quoteOf={quoteOf} onPosted={handlePosted} onCancel={replyTo || quoteOf ? () => { setReplyTo(null); setQuoteOf(null); } : undefined} />
      ) : null}

      {loading ? (
        <div aria-busy="true" aria-label="Loading feed">
          <SkeletonPost />
          <SkeletonPost />
          <SkeletonPost />
          <SkeletonPost />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={loadInitial} />
      ) : posts.length === 0 ? (
        <EmptyState
          title={activeTab.kind === "following" ? "Your timeline is empty" : "Nothing here yet"}
          message={
            activeTab.kind === "following"
              ? "When you follow people, their posts will show up here. Try the Discover tab or a starter pack to get started."
              : "No posts match this feed yet. Check back soon or build your own feed."
          }
          action={
            activeTab.kind === "following" ? (
              <Button onClick={() => setActiveKey("discover")}>Explore Discover</Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              meId={me.id}
              showToast={push}
              onReply={(p) => {
                setReplyTo(p);
                setQuoteOf(null);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onQuote={(p) => {
                setQuoteOf(p);
                setReplyTo(null);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onAnalytics={(p) => setAnalyticsPostId(p.id)}
              onDeleted={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
            />
          ))}
          <div ref={sentinelRef} className="py-4 text-center">
            {loadingMore ? <p className="text-[14px] text-text-secondary">Loading more…</p> : null}
            {!cursor && posts.length > 0 ? (
              <p className="text-[14px] text-text-muted">You&rsquo;re all caught up.</p>
            ) : null}
          </div>
        </>
      )}

      <AnalyticsPanel postId={analyticsPostId} open={Boolean(analyticsPostId)} onClose={() => setAnalyticsPostId(null)} />
      <Toasts toasts={toasts} />
    </div>
  );
}
