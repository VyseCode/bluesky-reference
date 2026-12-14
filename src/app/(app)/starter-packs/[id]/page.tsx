"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { apiGet, apiPost } from "@/lib/api-client";
import type { MeUser, StarterPack } from "@/lib/types";
import { Avatar, Button, ErrorState, SkeletonPost, formatCount, useToasts, Toasts } from "@/components/ui/primitives";
import { BackIcon, CheckIcon, HeartIcon, PackIcon } from "@/components/icons";

export default function StarterPackDetailPage() {
  const params = useParams<{ id: string }>();
  const packId = params.id ?? "";
  const router = useRouter();
  const [me, setMe] = useState<MeUser | null>(null);
  const [pack, setPack] = useState<StarterPack | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [followingAll, setFollowingAll] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ followed: number; skipped: number } | null>(null);
  const { toasts, push } = useToasts();

  const load = useCallback(async () => {
    const [meRes, packRes] = await Promise.all([
      apiGet<{ user: MeUser | null }>("/api/auth/me"),
      apiGet<{ pack: StarterPack }>(`/api/starter-packs/${packId}`),
    ]);
    setMe(meRes.user);
    setPack(packRes.pack);
  }, [packId]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load this starter pack.");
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
    if (!pack) return;
    const prevLiked = Boolean(pack.likedByMe);
    const prevCount = pack.likeCount ?? 0;
    setPack({ ...pack, likedByMe: !prevLiked, likeCount: Math.max(0, prevCount + (prevLiked ? -1 : 1)) });
    try {
      const res = await apiPost<{ liked: boolean; likeCount: number }>(`/api/starter-packs/${pack.id}/like`);
      setPack((prev) => (prev ? { ...prev, likedByMe: res.liked, likeCount: res.likeCount } : prev));
    } catch (err) {
      setPack((prev) => (prev ? { ...prev, likedByMe: prevLiked, likeCount: prevCount } : prev));
      push(err instanceof Error ? err.message : "Could not update like.", "error");
    }
  };

  const followAll = async () => {
    if (!pack) return;
    setFollowingAll(true);
    setResult(null);
    // Animated progress while the server follows everyone in one request.
    setProgress({ done: 0, total: pack.memberCount });
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (!prev) return prev;
        const next = Math.min(prev.total, prev.done + 1);
        return { ...prev, done: next };
      });
    }, 120);
    try {
      const res = await apiPost<{ followed: number; skipped: number; total: number }>(
        `/api/starter-packs/${packId}/follow-all`,
      );
      window.clearInterval(timer);
      setProgress({ done: res.total, total: res.total });
      setResult({ followed: res.followed, skipped: res.skipped });
      push(`Followed ${res.followed} people from this pack.`);
      await load();
    } catch (err) {
      window.clearInterval(timer);
      setProgress(null);
      push(err instanceof Error ? err.message : "Could not follow everyone.", "error");
    } finally {
      setFollowingAll(false);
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

  if (error || !pack) {
    return (
      <div>
        <div className="flex items-center gap-4 px-4 py-3">
          <button type="button" aria-label="Go back" onClick={() => router.back()} className="rounded-full p-2 hover:bg-bg-hover">
            <BackIcon size={20} />
          </button>
          <h1 className="text-[19px] font-bold">Starter pack</h1>
        </div>
        <ErrorState message={error ?? "Starter pack not found."} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  const pct = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div>
      <div className="sticky top-[49px] z-30 flex items-center gap-4 border-b border-border-subtle bg-white/85 px-4 py-2 backdrop-blur sm:top-0">
        <button type="button" aria-label="Go back" onClick={() => router.back()} className="rounded-full p-2 transition-colors hover:bg-bg-hover">
          <BackIcon size={20} />
        </button>
        <h1 className="truncate text-[19px] font-bold">Starter pack</h1>
      </div>

      <div className="border-b border-border-subtle px-4 py-4">
        <div className="flex items-start gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent/10 text-accent">
            <PackIcon size={28} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[20px] font-bold">{pack.name}</h2>
            {pack.description ? <p className="mt-0.5 text-[15px] text-text-secondary">{pack.description}</p> : null}
            <p className="mt-1 text-[13px] text-text-muted">
              {pack.memberCount} people · created by {pack.owner ? `@${pack.owner.handle}` : "someone"}
            </p>
            <button
              type="button"
              aria-label={pack.likedByMe ? "Unlike starter pack" : "Like starter pack"}
              aria-pressed={Boolean(pack.likedByMe)}
              onClick={toggleLike}
              className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] transition-colors hover:text-like ${pack.likedByMe ? "text-like" : "text-text-secondary"}`}
            >
              <HeartIcon size={15} filled={Boolean(pack.likedByMe)} /> {formatCount(pack.likeCount ?? 0)} likes
            </button>
          </div>
        </div>

        <div className="mt-4">
          <Button onClick={followAll} loading={followingAll} className="w-full sm:w-auto">
            Follow all {pack.memberCount} people
          </Button>
          {progress ? (
            <div className="mt-3" role="status" aria-live="polite">
              <div className="h-2 overflow-hidden rounded-full bg-bg-active">
                <div className="h-full rounded-full bg-accent transition-all duration-150" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1.5 text-[13px] text-text-secondary">
                {progress.done} of {progress.total} processed…
              </p>
            </div>
          ) : null}
          {result ? (
            <p className="mt-3 flex items-center gap-1.5 text-[14px] text-repost" role="status">
              <CheckIcon size={16} /> Followed {result.followed} new people
              {result.skipped > 0 ? ` · skipped ${result.skipped} (already following, muted, or blocked)` : ""}.
            </p>
          ) : pack.alreadyFollowing ? (
            <p className="mt-2 text-[13px] text-text-muted">
              You already follow {pack.alreadyFollowing} of {pack.memberCount} people in this pack.
            </p>
          ) : null}
        </div>
      </div>

      <ul className="divide-y divide-border-subtle">
        {pack.members.map((member) => (
          <li key={member.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-bg-hover">
            <Link href={`/profile/${encodeURIComponent(member.handle)}`}>
              <Avatar name={member.displayName} color={member.avatarColor} size={44} />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/profile/${encodeURIComponent(member.handle)}`} className="block truncate text-[15px] font-bold hover:underline">
                {member.displayName}
              </Link>
              <p className="truncate text-[14px] text-text-secondary">@{member.handle}</p>
              {member.bio ? <p className="truncate text-[14px] text-text-secondary">{member.bio}</p> : null}
            </div>
            {me && member.id === me.id ? (
              <span className="rounded-full bg-bg-input px-3 py-1 text-[13px] font-bold text-text-secondary">You</span>
            ) : null}
          </li>
        ))}
      </ul>
      <Toasts toasts={toasts} />
    </div>
  );
}
