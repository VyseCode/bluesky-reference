"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SerializedPost } from "@/lib/types";
import { apiPost, apiDelete } from "@/lib/api-client";
import { Avatar, formatCount, formatRelative } from "@/components/ui/primitives";
import {
  ReplyIcon,
  RepostIcon,
  HeartIcon,
  BookmarkIcon,
  ViewsIcon,
  ChartIcon,
  QuoteIcon,
  MoreIcon,
  TrashIcon,
} from "@/components/icons";

function linkify(text: string) {
  const parts = text.split(/(\s+)/);
  return parts.map((part, i) => {
    if (/^#[\p{L}\p{N}_]+$/u.test(part)) {
      return (
        <Link key={i} href={`/search?q=${encodeURIComponent(part)}`} className="text-accent hover:underline">
          {part}
        </Link>
      );
    }
    if (/^@[\w.]+$/.test(part)) {
      const handle = part.slice(1);
      return (
        <Link key={i} href={`/profile/${encodeURIComponent(handle)}`} className="text-accent hover:underline">
          {part}
        </Link>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function PostCard({
  post,
  meId,
  onChanged,
  onReply,
  onQuote,
  onAnalytics,
  onDeleted,
  showToast,
}: {
  post: SerializedPost;
  meId: string | null;
  onChanged?: (post: SerializedPost) => void;
  onReply?: (post: SerializedPost) => void;
  onQuote?: (post: SerializedPost) => void;
  onAnalytics?: (post: SerializedPost) => void;
  onDeleted?: (postId: string) => void;
  showToast?: (msg: string, kind?: "success" | "error") => void;
}) {
  const router = useRouter();
  const [liked, setLiked] = useState(post.likedByMe);
  const [likes, setLikes] = useState(post.likesCount);
  const [reposted, setReposted] = useState(post.repostedByMe);
  const [reposts, setReposts] = useState(post.repostsCount);
  const [bookmarked, setBookmarked] = useState(post.bookmarkedByMe);
  const [menuOpen, setMenuOpen] = useState(false);
  const [heartPop, setHeartPop] = useState(false);
  const author = post.author;
  const isMine = Boolean(meId && author && author.id === meId);

  const toggleLike = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const prevLiked = liked;
    const prevCount = likes;
    setLiked(!liked);
    setLikes(likes + (liked ? -1 : 1));
    if (!liked) {
      setHeartPop(true);
      window.setTimeout(() => setHeartPop(false), 260);
    }
    try {
      const res = await apiPost<{ liked: boolean; likesCount: number }>(`/api/posts/${post.id}/like`);
      setLiked(res.liked);
      setLikes(res.likesCount);
      onChanged?.({ ...post, likedByMe: res.liked, likesCount: res.likesCount });
    } catch (err) {
      setLiked(prevLiked);
      setLikes(prevCount);
      showToast?.(err instanceof Error ? err.message : "Could not update like.", "error");
    }
  };

  const toggleRepost = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const prev = reposted;
    const prevCount = reposts;
    setReposted(!reposted);
    setReposts(reposts + (reposted ? -1 : 1));
    try {
      const res = await apiPost<{ reposted: boolean; repostsCount: number }>(`/api/posts/${post.id}/repost`);
      setReposted(res.reposted);
      setReposts(res.repostsCount);
      onChanged?.({ ...post, repostedByMe: res.reposted, repostsCount: res.repostsCount });
    } catch (err) {
      setReposted(prev);
      setReposts(prevCount);
      showToast?.(err instanceof Error ? err.message : "Could not update repost.", "error");
    }
  };

  const toggleBookmark = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const prev = bookmarked;
    setBookmarked(!bookmarked);
    try {
      const res = await apiPost<{ bookmarked: boolean }>(`/api/posts/${post.id}/bookmark`);
      setBookmarked(res.bookmarked);
      onChanged?.({ ...post, bookmarkedByMe: res.bookmarked });
      if (res.bookmarked !== prev) {
        showToast?.(res.bookmarked ? "Added to your bookmarks." : "Removed from your bookmarks.");
      }
    } catch (err) {
      setBookmarked(prev);
      showToast?.(err instanceof Error ? err.message : "Could not update bookmark.", "error");
    }
  };

  const handleDelete = async () => {
    setMenuOpen(false);
    try {
      await apiDelete(`/api/posts/${post.id}`);
      onDeleted?.(post.id);
      showToast?.("Post deleted.");
      router.refresh();
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : "Could not delete post.", "error");
    }
  };

  if (!author) return null;

  return (
    <article className="relative border-b border-border-subtle transition-colors hover:bg-bg-hover/60">
      <div className="flex gap-3 px-4 py-3">
        <Link href={`/profile/${encodeURIComponent(author.handle)}`} className="shrink-0" aria-label={`View ${author.displayName}'s profile`}>
          <Avatar name={author.displayName} color={author.avatarColor} size={40} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[15px]">
            <Link
              href={`/profile/${encodeURIComponent(author.handle)}`}
              className="truncate font-bold text-text-primary hover:underline"
            >
              {author.displayName}
            </Link>
            <Link
              href={`/profile/${encodeURIComponent(author.handle)}`}
              className="truncate text-text-secondary hover:underline"
            >
              @{author.handle}
            </Link>
            <span className="shrink-0 text-text-muted">·</span>
            <Link href={`/post/${post.id}`} className="shrink-0 text-text-secondary hover:underline">
              {formatRelative(post.createdAt)}
            </Link>
            <div className="relative ml-auto shrink-0">
              <button
                type="button"
                aria-label="Post options"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                className="rounded-full p-1.5 text-text-secondary transition-colors hover:bg-accent/10 hover:text-accent"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setMenuOpen((v) => !v);
                }}
              >
                <MoreIcon size={16} />
              </button>
              {menuOpen ? (
                <div
                  role="menu"
                  className="atmos-pop absolute right-0 top-8 z-20 w-52 overflow-hidden rounded-2xl border border-border-subtle bg-white py-1.5 shadow-xl"
                >
                  {isMine ? (
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] text-danger hover:bg-bg-hover"
                      onClick={handleDelete}
                    >
                      <TrashIcon size={16} /> Delete post
                    </button>
                  ) : null}
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] hover:bg-bg-hover"
                    onClick={(e) => {
                      e.preventDefault();
                      setMenuOpen(false);
                      onQuote?.(post);
                    }}
                  >
                    <QuoteIcon size={16} /> Quote post
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] hover:bg-bg-hover"
                    onClick={(e) => {
                      e.preventDefault();
                      setMenuOpen(false);
                      onAnalytics?.(post);
                    }}
                  >
                    <ChartIcon size={16} /> View analytics
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          <Link href={`/post/${post.id}`} className="block">
            <p className="whitespace-pre-wrap break-words text-[15px] leading-snug text-text-primary">
              {linkify(post.text)}
            </p>
          </Link>

          {post.imageUrl ? (
            <div className="mt-2.5 overflow-hidden rounded-2xl border border-border-subtle">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={post.imageUrl} alt={post.imageAlt || "Post image"} className="max-h-80 w-full object-cover" loading="lazy" />
            </div>
          ) : null}

          {post.quote && post.quote.author ? (
            <Link
              href={`/post/${post.quote.id}`}
              className="mt-2.5 block rounded-2xl border border-border-subtle p-3 transition-colors hover:bg-bg-hover"
            >
              <div className="flex items-center gap-2 text-[14px]">
                <Avatar name={post.quote.author.displayName} color={post.quote.author.avatarColor} size={20} />
                <span className="font-bold">{post.quote.author.displayName}</span>
                <span className="truncate text-text-secondary">@{post.quote.author.handle}</span>
                <span className="text-text-muted">·</span>
                <span className="text-text-secondary">{formatRelative(post.quote.createdAt)}</span>
              </div>
              <p className="mt-1.5 line-clamp-3 text-[15px] text-text-primary">{post.quote.text}</p>
            </Link>
          ) : null}

          <div className="mt-2 flex max-w-md items-center justify-between text-text-secondary">
            <button
              type="button"
              aria-label={`Reply, ${formatCount(post.repliesCount)} replies`}
              className="group flex items-center gap-1 rounded-full py-1 pl-1 pr-2 text-[13px] transition-colors hover:text-accent"
              onClick={(e) => {
                e.preventDefault();
                onReply?.(post);
              }}
            >
              <span className="rounded-full p-1.5 transition-colors group-hover:bg-accent/10">
                <ReplyIcon size={17} />
              </span>
              {formatCount(post.repliesCount)}
            </button>
            <button
              type="button"
              aria-label={reposted ? "Undo repost" : "Repost"}
              aria-pressed={reposted}
              className={`group flex items-center gap-1 rounded-full py-1 pl-1 pr-2 text-[13px] transition-colors hover:text-repost ${reposted ? "text-repost" : ""}`}
              onClick={toggleRepost}
            >
              <span className="rounded-full p-1.5 transition-colors group-hover:bg-repost/10">
                <RepostIcon size={17} />
              </span>
              {formatCount(reposts)}
            </button>
            <button
              type="button"
              aria-label={liked ? "Unlike" : "Like"}
              aria-pressed={liked}
              className={`group flex items-center gap-1 rounded-full py-1 pl-1 pr-2 text-[13px] transition-colors hover:text-like ${liked ? "text-like" : ""}`}
              onClick={toggleLike}
            >
              <span className={`rounded-full p-1.5 transition-colors group-hover:bg-like/10 ${heartPop ? "atmos-heart-pop" : ""}`}>
                <HeartIcon size={17} filled={liked} />
              </span>
              {formatCount(likes)}
            </button>
            <Link
              href={`/post/${post.id}`}
              aria-label={`${formatCount(post.viewsCount)} views`}
              className="group flex items-center gap-1 rounded-full py-1 pl-1 pr-2 text-[13px] transition-colors hover:text-accent"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="rounded-full p-1.5 transition-colors group-hover:bg-accent/10">
                <ViewsIcon size={17} />
              </span>
              {formatCount(post.viewsCount)}
            </Link>
            <button
              type="button"
              aria-label="View analytics"
              className="group flex items-center rounded-full py-1 pl-1 pr-2 transition-colors hover:text-accent"
              onClick={(e) => {
                e.preventDefault();
                onAnalytics?.(post);
              }}
            >
              <span className="rounded-full p-1.5 transition-colors group-hover:bg-accent/10">
                <ChartIcon size={17} />
              </span>
            </button>
            {meId ? (
              <button
                type="button"
                aria-label={bookmarked ? "Remove bookmark" : "Bookmark"}
                aria-pressed={bookmarked}
                title={bookmarked ? "Remove bookmark" : "Bookmark (private)"}
                className={`group flex items-center rounded-full py-1 pl-1 pr-2 transition-colors hover:text-accent ${bookmarked ? "text-accent" : ""}`}
                onClick={toggleBookmark}
              >
                <span className="rounded-full p-1.5 transition-colors group-hover:bg-accent/10">
                  <BookmarkIcon size={17} filled={bookmarked} />
                </span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
