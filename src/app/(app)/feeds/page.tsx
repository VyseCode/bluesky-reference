"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiDelete, apiGet, apiPost } from "@/lib/api-client";
import type { Feed, MeUser } from "@/lib/types";
import { FeedBuilder } from "@/components/FeedBuilder";
import { Button, EmptyState, ErrorState, Modal, SkeletonPost, formatCount, useToasts, Toasts } from "@/components/ui/primitives";
import { HeartIcon, PinIcon, PlusIcon, TrashIcon } from "@/components/icons";

export default function FeedsPage() {
  const [me, setMe] = useState<MeUser | null>(null);
  const [mine, setMine] = useState<Feed[]>([]);
  const [discover, setDiscover] = useState<Feed[]>([]);
  const [topFeeds, setTopFeeds] = useState<(Feed & { recentLikes?: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const { toasts, push } = useToasts();

  const load = useCallback(async () => {
    const [meRes, feedsRes, topRes] = await Promise.all([
      apiGet<{ user: MeUser | null }>("/api/auth/me"),
      apiGet<{ mine: Feed[]; discover: Feed[] }>("/api/feeds"),
      apiGet<{ feeds: (Feed & { recentLikes?: number })[] }>("/api/feeds/top?limit=5").catch(() => ({
        feeds: [] as (Feed & { recentLikes?: number })[],
      })),
    ]);
    setMe(meRes.user);
    setMine(feedsRes.mine);
    setDiscover(feedsRes.discover);
    setTopFeeds(topRes.feeds);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load feeds.");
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

  const togglePin = async (feed: Feed) => {
    try {
      const res = await apiPost<{ pinned: boolean }>(`/api/feeds/${feed.id}/pin`);
      const apply = (list: Feed[]) => list.map((f) => (f.id === feed.id ? { ...f, pinned: res.pinned } : f));
      setMine(apply);
      setDiscover(apply);
      push(res.pinned ? `Pinned “${feed.name}” to your home tabs.` : `Unpinned “${feed.name}”.`);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not update pin.", "error");
    }
  };

  const toggleLike = async (feed: Feed) => {
    const prevLiked = Boolean(feed.likedByMe);
    const prevCount = feed.likeCount;
    const apply = (list: Feed[]) =>
      list.map((f) =>
        f.id === feed.id
          ? { ...f, likedByMe: !prevLiked, likeCount: Math.max(0, prevCount + (prevLiked ? -1 : 1)) }
          : f,
      );
    setMine(apply);
    setDiscover(apply);
    setTopFeeds(apply);
    try {
      const res = await apiPost<{ liked: boolean; likeCount: number }>(`/api/feeds/${feed.id}/like`);
      const sync = (list: Feed[]) =>
        list.map((f) => (f.id === feed.id ? { ...f, likedByMe: res.liked, likeCount: res.likeCount } : f));
      setMine(sync);
      setDiscover(sync);
      setTopFeeds(sync);
    } catch (err) {
      const revert = (list: Feed[]) =>
        list.map((f) => (f.id === feed.id ? { ...f, likedByMe: prevLiked, likeCount: prevCount } : f));
      setMine(revert);
      setDiscover(revert);
      setTopFeeds(revert);
      push(err instanceof Error ? err.message : "Could not update like.", "error");
    }
  };

  const removeFeed = async (feed: Feed) => {
    try {
      await apiDelete(`/api/feeds/${feed.id}`);
      setMine((prev) => prev.filter((f) => f.id !== feed.id));
      push("Feed deleted.");
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not delete feed.", "error");
    }
  };

  const renderFeed = (feed: Feed) => (
    <li key={feed.id} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-bg-hover">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
        <PinIcon size={20} />
      </div>
      <div className="min-w-0 flex-1">
        <Link href={`/feeds/${feed.id}`} className="text-[16px] font-bold hover:underline">
          {feed.name}
        </Link>
        {feed.description ? <p className="truncate text-[14px] text-text-secondary">{feed.description}</p> : null}
        <p className="mt-0.5 text-[13px] text-text-muted">
          by {feed.owner ? `@${feed.owner.handle}` : "someone"}
          {feed.rules.keywords.length > 0 ? ` · keywords: ${feed.rules.keywords.join(", ")}` : ""}
          {feed.rules.includeFollowed ? " · includes followed accounts" : ""}
          {feed.rules.minLikes > 0 ? ` · min ${feed.rules.minLikes} likes` : ""}
        </p>
        <button
          type="button"
          aria-label={feed.likedByMe ? `Unlike feed ${feed.name}` : `Like feed ${feed.name}`}
          aria-pressed={Boolean(feed.likedByMe)}
          onClick={() => toggleLike(feed)}
          className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] transition-colors hover:text-like ${feed.likedByMe ? "text-like" : "text-text-secondary"}`}
        >
          <HeartIcon size={15} filled={Boolean(feed.likedByMe)} /> {formatCount(feed.likeCount)}
        </button>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button size="sm" variant={feed.pinned ? "outline" : "secondary"} onClick={() => togglePin(feed)} aria-pressed={Boolean(feed.pinned)}>
          {feed.pinned ? "Pinned" : "Pin"}
        </Button>
        {feed.mine ? (
          <button
            type="button"
            aria-label={`Delete feed ${feed.name}`}
            onClick={() => removeFeed(feed)}
            className="rounded-full p-2 text-text-secondary transition-colors hover:bg-danger/10 hover:text-danger"
          >
            <TrashIcon size={17} />
          </button>
        ) : null}
      </div>
    </li>
  );

  return (
    <div>
      <div className="sticky top-[49px] z-30 flex items-center justify-between border-b border-border-subtle bg-white/85 px-4 py-3 backdrop-blur sm:top-0">
        <h1 className="text-[19px] font-bold">Feeds</h1>
        <Button size="sm" onClick={() => setBuilderOpen(true)}>
          <PlusIcon size={15} /> Build a feed
        </Button>
      </div>

      {loading ? (
        <div aria-busy="true">
          <SkeletonPost />
          <SkeletonPost />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <>
          <section aria-label="Your feeds">
            <h2 className="px-4 pb-1 pt-4 text-[15px] font-bold">Your feeds</h2>
            {mine.length === 0 ? (
              <EmptyState
                title="No custom feeds yet"
                message="Build a feed from keywords and people you follow — with a live preview before you save."
                action={
                  <Button onClick={() => setBuilderOpen(true)}>
                    <PlusIcon size={15} /> Build your first feed
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-border-subtle">{mine.map(renderFeed)}</ul>
            )}
          </section>
          {topFeeds.length > 0 ? (
            <section aria-label="Top feeds this week">
              <h2 className="px-4 pb-1 pt-4 text-[15px] font-bold">Top feeds this week</h2>
              <ul className="divide-y divide-border-subtle">
                {topFeeds.map((feed, i) => (
                  <li key={feed.id} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-bg-hover">
                    <span className="w-5 shrink-0 text-center text-[15px] font-bold text-text-muted">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/feeds/${feed.id}`} className="truncate text-[15px] font-bold hover:underline">
                        {feed.name}
                      </Link>
                      <p className="truncate text-[13px] text-text-muted">
                        by {feed.owner ? `@${feed.owner.handle}` : "someone"} · {formatCount(feed.likeCount)} likes
                        {typeof feed.recentLikes === "number" ? ` · ${feed.recentLikes} this week` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={feed.likedByMe ? `Unlike feed ${feed.name}` : `Like feed ${feed.name}`}
                      aria-pressed={Boolean(feed.likedByMe)}
                      onClick={() => toggleLike(feed)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[13px] transition-colors hover:text-like ${feed.likedByMe ? "text-like" : "text-text-secondary"}`}
                    >
                      <HeartIcon size={15} filled={Boolean(feed.likedByMe)} /> {formatCount(feed.likeCount)}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section aria-label="Discover feeds">
            <h2 className="px-4 pb-1 pt-4 text-[15px] font-bold">Discover feeds</h2>
            {discover.length === 0 ? (
              <p className="px-4 py-4 text-[14px] text-text-secondary">No other feeds yet.</p>
            ) : (
              <ul className="divide-y divide-border-subtle">{discover.map(renderFeed)}</ul>
            )}
          </section>
        </>
      )}

      <Modal open={builderOpen} onClose={() => setBuilderOpen(false)} title="Build a feed">
        {me ? (
          <FeedBuilder
            meId={me.id}
            onSaved={() => {
              setBuilderOpen(false);
              void load();
            }}
            showToast={push}
          />
        ) : null}
      </Modal>
      <Toasts toasts={toasts} />
    </div>
  );
}
