"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { apiGet, apiPost } from "@/lib/api-client";
import type { MeUser, Paged, PublicUser, SerializedPost } from "@/lib/types";
import { PostCard } from "@/components/PostCard";
import { Composer } from "@/components/Composer";
import { AnalyticsPanel } from "@/components/AnalyticsPanel";
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Modal,
  SkeletonPost,
  Spinner,
  formatCount,
  useToasts,
  Toasts,
} from "@/components/ui/primitives";
import { BackIcon, MuteIcon, BlockIcon, MoreIcon } from "@/components/icons";

type Profile = {
  user: PublicUser;
  isMe: boolean;
  following: boolean;
  muted: boolean;
  blocked: boolean;
};

type Tab = "posts" | "replies" | "media" | "likes";

export default function ProfilePage() {
  const params = useParams<{ handle: string }>();
  const handle = decodeURIComponent(params.handle ?? "");
  const router = useRouter();
  const [me, setMe] = useState<MeUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState<Tab>("posts");
  const [posts, setPosts] = useState<SerializedPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [followBusy, setFollowBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [listKind, setListKind] = useState<"followers" | "following" | null>(null);
  const [listUsers, setListUsers] = useState<PublicUser[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [replyTo, setReplyTo] = useState<SerializedPost | null>(null);
  const [quoteOf, setQuoteOf] = useState<SerializedPost | null>(null);
  const [analyticsPostId, setAnalyticsPostId] = useState<string | null>(null);
  const { toasts, push } = useToasts();

  const loadProfile = useCallback(async () => {
    const [meRes, profileRes] = await Promise.all([
      apiGet<{ user: MeUser | null }>("/api/auth/me"),
      apiGet<{ profile: Profile }>(`/api/users/${encodeURIComponent(handle)}`),
    ]);
    setMe(meRes.user);
    setProfile(profileRes.profile);
  }, [handle]);

  const loadPosts = useCallback(
    async (append: boolean, cur: string | null) => {
      const res = await apiGet<Paged<SerializedPost>>(
        `/api/users/${encodeURIComponent(handle)}/posts?tab=${tab}&limit=20${cur ? `&cursor=${encodeURIComponent(cur)}` : ""}`,
      );
      setPosts((prev) => (append ? [...prev, ...res.items] : res.items));
      setCursor(res.nextCursor);
    },
    [handle, tab],
  );

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        await loadProfile();
        if (!cancelled) await loadPosts(false, null);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load this profile.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const t = window.setTimeout(load, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [loadProfile, loadPosts]);

  const toggleFollow = async () => {
    if (!profile) return;
    setFollowBusy(true);
    try {
      const res = await apiPost<{ following: boolean }>(`/api/users/${encodeURIComponent(handle)}/follow`);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              following: res.following,
              user: {
                ...prev.user,
                followersCount: prev.user.followersCount + (res.following ? 1 : -1),
              },
            }
          : prev,
      );
      push(res.following ? `Following ${profile.user.displayName}` : `Unfollowed ${profile.user.displayName}`);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not update follow.", "error");
    } finally {
      setFollowBusy(false);
    }
  };

  const toggleMute = async () => {
    setMenuOpen(false);
    try {
      const res = await apiPost<{ muted: boolean }>(`/api/users/${encodeURIComponent(handle)}/mute`);
      setProfile((prev) => (prev ? { ...prev, muted: res.muted } : prev));
      push(res.muted ? "Muted. Their posts will disappear from your feeds." : "Unmuted.");
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not update mute.", "error");
    }
  };

  const toggleBlock = async () => {
    setMenuOpen(false);
    try {
      const res = await apiPost<{ blocked: boolean }>(`/api/users/${encodeURIComponent(handle)}/block`);
      if (res.blocked) {
        push("Blocked. You won't see each other's posts.");
        router.push("/");
      } else {
        setProfile((prev) => (prev ? { ...prev, blocked: false } : prev));
        push("Unblocked.");
      }
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not update block.", "error");
    }
  };

  const openList = async (kind: "followers" | "following") => {
    setListKind(kind);
    setListLoading(true);
    try {
      const res = await apiGet<Paged<PublicUser>>(`/api/users/${encodeURIComponent(handle)}/${kind}?limit=50`);
      setListUsers(res.items);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not load list.", "error");
      setListUsers([]);
    } finally {
      setListLoading(false);
    }
  };

  if (loading && !profile) {
    return (
      <div aria-busy="true">
        <div className="atmos-skeleton h-[200px] w-full" />
        <SkeletonPost />
        <SkeletonPost />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div>
        <div className="flex items-center gap-4 px-4 py-3">
          <button type="button" aria-label="Go back" onClick={() => router.back()} className="rounded-full p-2 hover:bg-bg-hover">
            <BackIcon size={20} />
          </button>
          <h1 className="text-[19px] font-bold">Profile</h1>
        </div>
        <ErrorState message={error ?? "Profile not found."} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  const { user } = profile;
  const tabs: { key: Tab; label: string }[] = [
    { key: "posts", label: "Posts" },
    { key: "replies", label: "Replies" },
    { key: "media", label: "Media" },
    { key: "likes", label: "Likes" },
  ];

  return (
    <div>
      <div className="sticky top-[49px] z-30 flex items-center gap-4 border-b border-border-subtle bg-white/85 px-4 py-2 backdrop-blur sm:top-0">
        <button type="button" aria-label="Go back" onClick={() => router.back()} className="rounded-full p-2 transition-colors hover:bg-bg-hover">
          <BackIcon size={20} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-[19px] font-bold leading-tight">{user.displayName}</h1>
          <p className="text-[13px] text-text-secondary">{formatCount(user.postsCount)} posts</p>
        </div>
      </div>

      <div className="h-[200px] w-full" style={{ backgroundColor: user.bannerColor }} aria-hidden="true" />
      <div className="px-4">
        <div className="-mt-16 flex items-end justify-between">
          <div className="rounded-full border-4 border-white">
            <Avatar name={user.displayName} color={user.avatarColor} size={128} />
          </div>
          <div className="flex items-center gap-2 pb-2">
            {!profile.isMe ? (
              <div className="relative">
                <button
                  type="button"
                  aria-label="More actions"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((v) => !v)}
                  className="rounded-full border border-border-subtle p-2 transition-colors hover:bg-bg-hover"
                >
                  <MoreIcon size={18} />
                </button>
                {menuOpen ? (
                  <div role="menu" className="atmos-pop absolute right-0 top-11 z-30 w-56 overflow-hidden rounded-2xl border border-border-subtle bg-white py-1.5 shadow-xl">
                    <button type="button" role="menuitem" className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] hover:bg-bg-hover" onClick={toggleMute}>
                      <MuteIcon size={16} /> {profile.muted ? "Unmute" : "Mute"} @{user.handle}
                    </button>
                    <button type="button" role="menuitem" className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] text-danger hover:bg-bg-hover" onClick={toggleBlock}>
                      <BlockIcon size={16} /> {profile.blocked ? "Unblock" : "Block"} @{user.handle}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
            {profile.isMe ? (
              <Link href="/settings" className="rounded-full border border-border-subtle px-4 py-1.5 text-[15px] font-bold transition-colors hover:bg-bg-hover">
                Edit profile
              </Link>
            ) : (
              <Button
                variant={profile.following ? "outline" : "secondary"}
                loading={followBusy}
                onClick={toggleFollow}
                aria-pressed={profile.following}
              >
                {profile.following ? "Following" : "Follow"}
              </Button>
            )}
          </div>
        </div>

        <h2 className="mt-2 text-[20px] font-bold">{user.displayName}</h2>
        <p className="text-[15px] text-text-secondary">@{user.handle}</p>
        {user.bio ? <p className="mt-2 whitespace-pre-wrap text-[15px]">{user.bio}</p> : null}
        <p className="mt-2 text-[14px] text-text-secondary">
          Joined {new Date(user.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </p>
        <div className="mt-2 flex gap-4 text-[14px]">
          <button type="button" onClick={() => openList("following")} className="hover:underline">
            <span className="font-bold">{formatCount(user.followingCount)}</span>{" "}
            <span className="text-text-secondary">Following</span>
          </button>
          <button type="button" onClick={() => openList("followers")} className="hover:underline">
            <span className="font-bold">{formatCount(user.followersCount)}</span>{" "}
            <span className="text-text-secondary">Followers</span>
          </button>
        </div>
      </div>

      {profile.isMe && me ? (
        <div className="mt-4">
          <Composer
            me={me}
            replyTo={replyTo}
            quoteOf={quoteOf}
            onPosted={(post) => {
              if (!post.replyToId) setPosts((prev) => [post, ...prev]);
              setReplyTo(null);
              setQuoteOf(null);
              push(post.replyToId ? "Reply posted." : "Post sent.");
            }}
            onCancel={replyTo || quoteOf ? () => { setReplyTo(null); setQuoteOf(null); } : undefined}
          />
        </div>
      ) : replyTo || quoteOf ? (
        <div className="mt-4">
          <Composer
            me={me}
            replyTo={replyTo}
            quoteOf={quoteOf}
            onPosted={() => {
              setReplyTo(null);
              setQuoteOf(null);
              push("Posted.");
              void loadPosts(false, null);
            }}
            onCancel={() => {
              setReplyTo(null);
              setQuoteOf(null);
            }}
          />
        </div>
      ) : null}

      <div role="tablist" aria-label="Profile sections" className="mt-2 flex border-b border-border-subtle">
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className="relative flex-1 px-2 py-3.5 text-[15px] transition-colors hover:bg-bg-hover"
            >
              <span className={active ? "font-bold" : "text-text-secondary"}>{t.label}</span>
              {active ? <span className="absolute inset-x-6 bottom-0 h-1 rounded-full bg-accent" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div aria-busy="true">
          <SkeletonPost />
          <SkeletonPost />
        </div>
      ) : posts.length === 0 ? (
        <EmptyState
          title={tab === "likes" ? "No likes yet" : tab === "media" ? "No media yet" : "No posts yet"}
          message={
            tab === "likes"
              ? "Posts this account likes will show up here."
              : tab === "media"
                ? "Posts with images will show up here."
                : "When this account posts, it will show up here."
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
              onReply={(p) => setReplyTo(p)}
              onQuote={(p) => setQuoteOf(p)}
              onAnalytics={(p) => setAnalyticsPostId(p.id)}
              onDeleted={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
            />
          ))}
          {cursor ? (
            <div className="flex justify-center py-4">
              <Button
                variant="outline"
                loading={loading}
                onClick={async () => {
                  setLoading(true);
                  try {
                    await loadPosts(true, cursor);
                  } catch (err) {
                    push(err instanceof Error ? err.message : "Could not load more.", "error");
                  } finally {
                    setLoading(false);
                  }
                }}
              >
                Load more
              </Button>
            </div>
          ) : null}
        </>
      )}

      <Modal open={Boolean(listKind)} onClose={() => setListKind(null)} title={listKind === "followers" ? "Followers" : "Following"}>
        {listLoading ? (
          <div className="flex justify-center py-8 text-text-secondary">
            <Spinner />
          </div>
        ) : listUsers.length === 0 ? (
          <p className="py-6 text-center text-[15px] text-text-secondary">Nobody here yet.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {listUsers.map((u) => (
              <li key={u.id} className="flex items-center gap-3 py-3">
                <Link href={`/profile/${encodeURIComponent(u.handle)}`} onClick={() => setListKind(null)}>
                  <Avatar name={u.displayName} color={u.avatarColor} size={40} />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link href={`/profile/${encodeURIComponent(u.handle)}`} onClick={() => setListKind(null)} className="block truncate text-[15px] font-bold hover:underline">
                    {u.displayName}
                  </Link>
                  <p className="truncate text-[14px] text-text-secondary">@{u.handle}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      <AnalyticsPanel postId={analyticsPostId} open={Boolean(analyticsPostId)} onClose={() => setAnalyticsPostId(null)} />
      <Toasts toasts={toasts} />
    </div>
  );
}
