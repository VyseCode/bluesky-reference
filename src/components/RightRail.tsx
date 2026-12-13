"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiGet, apiPost } from "@/lib/api-client";
import type { PublicUser } from "@/lib/types";
import { Avatar, Button, Spinner } from "@/components/ui/primitives";
import { SearchIcon } from "@/components/icons";

export function RightRail({ meId }: { meId: string | null }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [trends, setTrends] = useState<{ tag: string; count: number }[]>([]);
  const [suggestions, setSuggestions] = useState<PublicUser[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [t, s] = await Promise.all([
          apiGet<{ trends: { tag: string; count: number }[] }>("/api/trends?limit=6"),
          apiGet<{ suggestions: PublicUser[] }>("/api/suggestions?limit=5"),
        ]);
        if (cancelled) return;
        setTrends(t.trends);
        setSuggestions(s.suggestions);
      } catch {
        // Rail is decorative when signed out; failures stay silent.
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const timer = window.setTimeout(load, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const toggleFollow = async (user: PublicUser) => {
    const wasFollowing = followingIds.has(user.id);
    setFollowingIds((prev) => {
      const next = new Set(prev);
      if (wasFollowing) next.delete(user.id);
      else next.add(user.id);
      return next;
    });
    try {
      await apiPost(`/api/users/${encodeURIComponent(user.handle)}/follow`);
      router.refresh();
    } catch {
      setFollowingIds((prev) => {
        const next = new Set(prev);
        if (wasFollowing) next.add(user.id);
        else next.delete(user.id);
        return next;
      });
    }
  };

  return (
    <div className="sticky top-0 flex max-h-screen flex-col gap-4 overflow-y-auto px-4 py-3 atmos-scroll">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (query.trim().length >= 2) router.push(`/search?q=${encodeURIComponent(query.trim())}`);
        }}
        className="relative"
      >
        <label htmlFor="rail-search" className="sr-only">
          Search Atmos
        </label>
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary">
          <SearchIcon size={17} />
        </span>
        <input
          id="rail-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Atmos"
          className="w-full rounded-full border border-transparent bg-bg-input py-2.5 pl-11 pr-4 text-[15px] outline-none transition-colors placeholder:text-text-secondary focus:border-accent focus:bg-white"
        />
      </form>

      <section aria-label="Trending" className="overflow-hidden rounded-2xl bg-bg-panel">
        <h2 className="px-4 pb-1 pt-3 text-[19px] font-bold">What&rsquo;s happening</h2>
        {loading ? (
          <div className="flex justify-center py-6 text-text-secondary">
            <Spinner size={18} />
          </div>
        ) : trends.length === 0 ? (
          <p className="px-4 py-4 text-[14px] text-text-secondary">No trending topics yet.</p>
        ) : (
          <ul>
            {trends.map((t) => (
              <li key={t.tag}>
                <Link
                  href={`/search?q=${encodeURIComponent(t.tag)}`}
                  className="block px-4 py-2.5 transition-colors hover:bg-bg-hover"
                >
                  <span className="block text-[13px] text-text-secondary">Trending</span>
                  <span className="block text-[15px] font-bold">{t.tag}</span>
                  <span className="block text-[13px] text-text-secondary">{t.count} posts</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Who to follow" className="overflow-hidden rounded-2xl bg-bg-panel">
        <h2 className="px-4 pb-1 pt-3 text-[19px] font-bold">Who to follow</h2>
        {loading ? (
          <div className="flex justify-center py-6 text-text-secondary">
            <Spinner size={18} />
          </div>
        ) : suggestions.length === 0 ? (
          <p className="px-4 py-4 text-[14px] text-text-secondary">You&rsquo;re following everyone here.</p>
        ) : (
          <ul>
            {suggestions.map((u) => (
              <li key={u.id} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-bg-hover">
                <Link href={`/profile/${encodeURIComponent(u.handle)}`} aria-label={`View ${u.displayName}`}>
                  <Avatar name={u.displayName} color={u.avatarColor} size={40} />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link href={`/profile/${encodeURIComponent(u.handle)}`} className="block truncate text-[15px] font-bold hover:underline">
                    {u.displayName}
                  </Link>
                  <Link href={`/profile/${encodeURIComponent(u.handle)}`} className="block truncate text-[14px] text-text-secondary hover:underline">
                    @{u.handle}
                  </Link>
                </div>
                {meId && u.id !== meId ? (
                  <Button
                    size="sm"
                    variant={followingIds.has(u.id) ? "outline" : "secondary"}
                    onClick={() => toggleFollow(u)}
                    aria-pressed={followingIds.has(u.id)}
                  >
                    {followingIds.has(u.id) ? "Following" : "Follow"}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <Link href="/search" className="block px-4 py-3 text-[15px] text-accent hover:bg-bg-hover">
          Show more
        </Link>
      </section>

      <p className="px-2 text-[13px] leading-relaxed text-text-muted">
        Atmos is a fictional reference network inspired by Bluesky. All accounts and posts are invented demo data.
      </p>
    </div>
  );
}
