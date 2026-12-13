"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { apiGet } from "@/lib/api-client";
import type { MeUser, Paged, SerializedPost } from "@/lib/types";
import { PostCard } from "@/components/PostCard";
import { Composer } from "@/components/Composer";
import { AnalyticsPanel } from "@/components/AnalyticsPanel";
import { Avatar, Button, EmptyState, ErrorState, SkeletonPost, formatCount, formatRelative, useToasts, Toasts } from "@/components/ui/primitives";
import { BackIcon, ReplyIcon, RepostIcon, HeartIcon, ViewsIcon } from "@/components/icons";

export default function PostDetailPage() {
  const params = useParams<{ id: string }>();
  const postId = params.id ?? "";
  const router = useRouter();
  const [me, setMe] = useState<MeUser | null>(null);
  const [post, setPost] = useState<SerializedPost | null>(null);
  const [replies, setReplies] = useState<SerializedPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<SerializedPost | null>(null);
  const [quoteOf, setQuoteOf] = useState<SerializedPost | null>(null);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const { toasts, push } = useToasts();

  const load = useCallback(async () => {
    const [meRes, postRes, repliesRes] = await Promise.all([
      apiGet<{ user: MeUser | null }>("/api/auth/me"),
      apiGet<{ post: SerializedPost }>(`/api/posts/${postId}`),
      apiGet<Paged<SerializedPost>>(`/api/posts/${postId}/replies?limit=20`),
    ]);
    setMe(meRes.user);
    setPost(postRes.post);
    setReplies(repliesRes.items);
    setCursor(repliesRes.nextCursor);
  }, [postId]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load this post.");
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

  if (error || !post || !post.author) {
    return (
      <div>
        <div className="flex items-center gap-4 px-4 py-3">
          <button type="button" aria-label="Go back" onClick={() => router.back()} className="rounded-full p-2 hover:bg-bg-hover">
            <BackIcon size={20} />
          </button>
          <h1 className="text-[19px] font-bold">Post</h1>
        </div>
        <ErrorState message={error ?? "This post doesn't exist."} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  const author = post.author;

  return (
    <div>
      <div className="sticky top-[49px] z-30 flex items-center gap-4 border-b border-border-subtle bg-white/85 px-4 py-2 backdrop-blur sm:top-0">
        <button type="button" aria-label="Go back" onClick={() => router.back()} className="rounded-full p-2 transition-colors hover:bg-bg-hover">
          <BackIcon size={20} />
        </button>
        <h1 className="text-[19px] font-bold">Post</h1>
      </div>

      <article className="px-4 py-3">
        <div className="flex items-center gap-3">
          <Link href={`/profile/${encodeURIComponent(author.handle)}`}>
            <Avatar name={author.displayName} color={author.avatarColor} size={44} />
          </Link>
          <div className="min-w-0">
            <Link href={`/profile/${encodeURIComponent(author.handle)}`} className="block truncate text-[16px] font-bold hover:underline">
              {author.displayName}
            </Link>
            <Link href={`/profile/${encodeURIComponent(author.handle)}`} className="block truncate text-[14px] text-text-secondary hover:underline">
              @{author.handle}
            </Link>
          </div>
        </div>
        <p className="mt-3 whitespace-pre-wrap break-words text-[17px] leading-relaxed">{post.text}</p>
        {post.imageUrl ? (
          <div className="mt-3 overflow-hidden rounded-2xl border border-border-subtle">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={post.imageUrl} alt={post.imageAlt || "Post image"} className="w-full object-cover" />
          </div>
        ) : null}
        {post.quote && post.quote.author ? (
          <Link href={`/post/${post.quote.id}`} className="mt-3 block rounded-2xl border border-border-subtle p-3 hover:bg-bg-hover">
            <p className="text-[14px] font-bold">
              {post.quote.author.displayName} <span className="font-normal text-text-secondary">@{post.quote.author.handle}</span>
            </p>
            <p className="mt-1 text-[15px]">{post.quote.text}</p>
          </Link>
        ) : null}
        <p className="mt-3 text-[14px] text-text-secondary">
          {new Date(post.createdAt).toLocaleString(undefined, { hour: "numeric", minute: "2-digit", month: "short", day: "numeric", year: "numeric" })}
          {" · "}
          <span className="font-bold text-text-primary">{formatCount(post.viewsCount)}</span> Views
        </p>
        <div className="mt-3 flex items-center justify-around border-y border-border-subtle py-1 text-text-secondary">
          <span className="flex items-center gap-1.5 text-[14px]">
            <ReplyIcon size={18} /> {formatCount(post.repliesCount)}
          </span>
          <span className="flex items-center gap-1.5 text-[14px]">
            <RepostIcon size={18} /> {formatCount(post.repostsCount)}
          </span>
          <span className="flex items-center gap-1.5 text-[14px]">
            <HeartIcon size={18} filled={post.likedByMe} /> {formatCount(post.likesCount)}
          </span>
          <button type="button" onClick={() => setAnalyticsOpen(true)} className="flex items-center gap-1.5 rounded-full px-2 py-1 text-[14px] hover:text-accent" aria-label="View analytics">
            <ViewsIcon size={18} /> Analytics
          </button>
        </div>
      </article>

      <Composer
        me={me}
        replyTo={replyTo ?? post}
        quoteOf={quoteOf}
        onPosted={(created) => {
          setReplies((prev) => [...prev, created]);
          setPost((prev) => (prev ? { ...prev, repliesCount: prev.repliesCount + 1 } : prev));
          setReplyTo(null);
          setQuoteOf(null);
          push("Your reply was posted.");
        }}
        onCancel={replyTo || quoteOf ? () => { setReplyTo(null); setQuoteOf(null); } : undefined}
      />

      <div className="px-4 py-2 text-[13px] text-text-muted">
        {formatRelative(post.createdAt)} · {replies.length} replies shown
      </div>

      {replies.length === 0 ? (
        <EmptyState title="No replies yet" message="Be the first to reply to this post." />
      ) : (
        <>
          {replies.map((reply) => (
            <PostCard
              key={reply.id}
              post={reply}
              meId={me?.id ?? null}
              showToast={push}
              onReply={(p) => setReplyTo(p)}
              onQuote={(p) => setQuoteOf(p)}
              onAnalytics={() => setAnalyticsOpen(true)}
              onDeleted={(id) => setReplies((prev) => prev.filter((p) => p.id !== id))}
            />
          ))}
          {cursor ? (
            <div className="flex justify-center py-4">
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    const res = await apiGet<Paged<SerializedPost>>(`/api/posts/${postId}/replies?limit=20&cursor=${encodeURIComponent(cursor)}`);
                    setReplies((prev) => [...prev, ...res.items]);
                    setCursor(res.nextCursor);
                  } catch (err) {
                    push(err instanceof Error ? err.message : "Could not load more replies.", "error");
                  }
                }}
              >
                Load more replies
              </Button>
            </div>
          ) : null}
        </>
      )}

      <AnalyticsPanel postId={post.id} open={analyticsOpen} onClose={() => setAnalyticsOpen(false)} />
      <Toasts toasts={toasts} />
    </div>
  );
}
