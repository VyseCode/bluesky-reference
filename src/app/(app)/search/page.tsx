"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { apiGet, apiPost } from "@/lib/api-client";
import type { MeUser, Paged, PublicUser, SerializedPost } from "@/lib/types";
import { PostCard } from "@/components/PostCard";
import { AnalyticsPanel } from "@/components/AnalyticsPanel";
import { Avatar, Button, EmptyState, ErrorState, SkeletonPost, Spinner, useToasts, Toasts } from "@/components/ui/primitives";
import { SearchIcon, SparkleIcon } from "@/components/icons";

function SearchInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") ?? "";
  const [me, setMe] = useState<MeUser | null>(null);
  const [input, setInput] = useState(initialQ);
  const [q, setQ] = useState(initialQ);
  const [type, setType] = useState<"posts" | "people">("posts");
  const [posts, setPosts] = useState<SerializedPost[]>([]);
  const [people, setPeople] = useState<PublicUser[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analyticsPostId, setAnalyticsPostId] = useState<string | null>(null);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const { toasts, push } = useToasts();

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await apiGet<{ user: MeUser | null }>("/api/auth/me");
        if (!cancelled) setMe(res.user);
      } catch {
        if (!cancelled) setMe(null);
      }
    };
    const t = window.setTimeout(load, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, []);

  const runSearch = useCallback(
    async (append: boolean, cur: string | null) => {
      if (q.trim().length < 2) {
        setPosts([]);
        setPeople([]);
        setSuggestions([]);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const path = `/api/search?q=${encodeURIComponent(q.trim())}&type=${type}&limit=20${cur ? `&cursor=${encodeURIComponent(cur)}` : ""}`;
        if (type === "people") {
          const res = await apiGet<Paged<PublicUser> & { suggestions: string[] }>(path);
          setPeople((prev) => (append ? [...prev, ...res.items] : res.items));
          setSuggestions(res.suggestions ?? []);
          setCursor(res.nextCursor);
        } else {
          const res = await apiGet<Paged<SerializedPost> & { suggestions: string[] }>(path);
          setPosts((prev) => (append ? [...prev, ...res.items] : res.items));
          setSuggestions(res.suggestions ?? []);
          setCursor(res.nextCursor);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Search failed.");
      } finally {
        setLoading(false);
      }
    },
    [q, type],
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void runSearch(false, null);
    }, 0);
    return () => window.clearTimeout(t);
  }, [runSearch]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = input.trim();
    setQ(next);
    router.replace(`/search?q=${encodeURIComponent(next)}`);
  };

  const toggleFollow = async (user: PublicUser) => {
    const was = followingIds.has(user.id);
    setFollowingIds((prev) => {
      const next = new Set(prev);
      if (was) next.delete(user.id);
      else next.add(user.id);
      return next;
    });
    try {
      await apiPost(`/api/users/${encodeURIComponent(user.handle)}/follow`);
    } catch (err) {
      setFollowingIds((prev) => {
        const next = new Set(prev);
        if (was) next.add(user.id);
        else next.delete(user.id);
        return next;
      });
      push(err instanceof Error ? err.message : "Could not update follow.", "error");
    }
  };

  return (
    <div>
      <div className="sticky top-[49px] z-30 border-b border-border-subtle bg-white/85 px-4 py-3 backdrop-blur sm:top-0">
        <form role="search" onSubmit={submit} className="relative">
          <label htmlFor="search-input" className="sr-only">
            Search Atmos
          </label>
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary">
            <SearchIcon size={17} />
          </span>
          <input
            id="search-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search people or posts"
            className="w-full rounded-full border border-transparent bg-bg-input py-2.5 pl-11 pr-4 text-[15px] outline-none placeholder:text-text-secondary focus:border-accent focus:bg-white"
          />
        </form>
        <div role="tablist" aria-label="Search type" className="mt-2 flex gap-2">
          {(["posts", "people"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={type === t}
              onClick={() => setType(t)}
              className={`rounded-full px-4 py-1.5 text-[14px] font-bold transition-colors ${
                type === t ? "bg-text-primary text-white" : "bg-bg-input text-text-secondary hover:bg-bg-active"
              }`}
            >
              {t === "posts" ? "Posts" : "People"}
            </button>
          ))}
        </div>
      </div>

      {suggestions.length > 0 && q.trim().length >= 2 ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle bg-bg-panel px-4 py-3 text-[14px]">
          <SparkleIcon size={16} />
          <span className="text-text-secondary">Did you mean:</span>
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              className="font-bold text-accent hover:underline"
              onClick={() => {
                setInput(s);
                setQ(s);
                setType("people");
                router.replace(`/search?q=${encodeURIComponent(s)}`);
              }}
            >
              @{s}
            </button>
          ))}
        </div>
      ) : null}

      {loading && posts.length === 0 && people.length === 0 ? (
        <div aria-busy="true">
          <SkeletonPost />
          <SkeletonPost />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void runSearch(false, null)} />
      ) : q.trim().length < 2 ? (
        <EmptyState title="Search Atmos" message="Type at least 2 characters to search people and posts. Try a name, a handle, or a hashtag like #photography." />
      ) : type === "people" ? (
        people.length === 0 ? (
          <EmptyState title="No people found" message={`Nobody matches "${q}". Check the spelling or try a different name.`} />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {people.map((u) => (
              <li key={u.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-bg-hover">
                <Link href={`/profile/${encodeURIComponent(u.handle)}`}>
                  <Avatar name={u.displayName} color={u.avatarColor} size={44} />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link href={`/profile/${encodeURIComponent(u.handle)}`} className="block truncate text-[15px] font-bold hover:underline">
                    {u.displayName}
                  </Link>
                  <p className="truncate text-[14px] text-text-secondary">@{u.handle}</p>
                  {u.bio ? <p className="truncate text-[14px] text-text-secondary">{u.bio}</p> : null}
                </div>
                {me && u.id !== me.id ? (
                  <Button size="sm" variant={followingIds.has(u.id) ? "outline" : "secondary"} onClick={() => toggleFollow(u)} aria-pressed={followingIds.has(u.id)}>
                    {followingIds.has(u.id) ? "Following" : "Follow"}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )
      ) : posts.length === 0 ? (
        <EmptyState title="No results" message={`Nothing matches "${q}" yet. Try different keywords.`} />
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
        </>
      )}

      {cursor && !loading ? (
        <div className="flex justify-center py-4">
          <Button variant="outline" onClick={() => void runSearch(true, cursor)}>
            Load more
          </Button>
        </div>
      ) : null}
      {loading && (posts.length > 0 || people.length > 0) ? (
        <div className="flex justify-center py-4 text-text-secondary">
          <Spinner size={18} />
        </div>
      ) : null}

      <AnalyticsPanel postId={analyticsPostId} open={Boolean(analyticsPostId)} onClose={() => setAnalyticsPostId(null)} />
      <Toasts toasts={toasts} />
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true">
          <SkeletonPost />
        </div>
      }
    >
      <SearchInner />
    </Suspense>
  );
}
