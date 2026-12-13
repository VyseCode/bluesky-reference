"use client";

import { useState } from "react";
import { apiPost } from "@/lib/api-client";
import type { SerializedPost } from "@/lib/types";
import { Avatar, Button } from "@/components/ui/primitives";

export function Composer({
  me,
  replyTo,
  quoteOf,
  onPosted,
  onCancel,
  autoFocus,
}: {
  me: { displayName: string; avatarColor: string } | null;
  replyTo?: SerializedPost | null;
  quoteOf?: SerializedPost | null;
  onPosted?: (post: SerializedPost) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remaining = 300 - text.length;
  const ringColor = remaining < 0 ? "var(--danger)" : remaining <= 20 ? "#f59e0b" : "var(--accent)";
  const progress = Math.min(1, text.length / 300);
  const circumference = 2 * Math.PI * 9;

  const submit = async () => {
    const trimmed = text.trim();
    if (!trimmed || posting) return;
    setPosting(true);
    setError(null);
    try {
      const res = await apiPost<{ post: SerializedPost }>("/api/posts", {
        text: trimmed,
        replyToId: replyTo?.id,
        quoteOfId: quoteOf?.id,
        clientMutationId: `cm-${Date.now()}`,
      });
      setText("");
      onPosted?.(res.post);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post. Try again.");
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="border-b border-border-subtle px-4 py-3">
      {replyTo && replyTo.author ? (
        <p className="mb-2 text-[14px] text-text-secondary">
          Replying to <span className="text-accent">@{replyTo.author.handle}</span>
        </p>
      ) : null}
      {quoteOf && quoteOf.author ? (
        <div className="mb-2.5 rounded-2xl border border-border-subtle p-3">
          <p className="text-[13px] font-bold">
            {quoteOf.author.displayName} <span className="font-normal text-text-secondary">@{quoteOf.author.handle}</span>
          </p>
          <p className="mt-0.5 line-clamp-2 text-[14px] text-text-primary">{quoteOf.text}</p>
        </div>
      ) : null}
      <div className="flex gap-3">
        {me ? <Avatar name={me.displayName} color={me.avatarColor} size={40} /> : null}
        <div className="min-w-0 flex-1">
          <label htmlFor="composer-text" className="sr-only">
            {replyTo ? "Write your reply" : "What's happening?"}
          </label>
          <textarea
            id="composer-text"
            value={text}
            autoFocus={autoFocus}
            onChange={(e) => setText(e.target.value)}
            placeholder={replyTo ? "Post your reply" : "What's happening?"}
            rows={3}
            maxLength={320}
            className="w-full resize-none bg-transparent text-[19px] text-text-primary outline-none placeholder:text-text-muted"
          />
          {error ? (
            <p className="mb-2 text-[13px] text-danger" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex items-center justify-end gap-3 border-t border-border-subtle pt-2.5">
            {text.length > 0 ? (
              <span className="flex items-center gap-2" aria-label={`${remaining} characters remaining`}>
                <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" fill="none" stroke="var(--border-subtle)" strokeWidth="2" />
                  <circle
                    cx="12"
                    cy="12"
                    r="9"
                    fill="none"
                    stroke={ringColor}
                    strokeWidth="2"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - progress)}
                    transform="rotate(-90 12 12)"
                    strokeLinecap="round"
                  />
                </svg>
                <span className={`text-[14px] ${remaining < 0 ? "text-danger" : remaining <= 20 ? "text-amber-500" : "text-text-secondary"}`}>
                  {remaining}
                </span>
              </span>
            ) : null}
            {onCancel ? (
              <Button variant="ghost" size="sm" onClick={onCancel} disabled={posting}>
                Cancel
              </Button>
            ) : null}
            <Button
              size="md"
              loading={posting}
              disabled={!text.trim() || remaining < 0}
              onClick={submit}
            >
              {replyTo ? "Reply" : "Post"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
