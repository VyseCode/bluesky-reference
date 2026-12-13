"use client";

import { useState } from "react";
import { apiPost } from "@/lib/api-client";
import type { FeedRules, SerializedPost } from "@/lib/types";
import { PostCard } from "@/components/PostCard";
import { Button, Field, Spinner, Switch, inputClass } from "@/components/ui/primitives";
import { SparkleIcon } from "@/components/icons";

const EMPTY_RULES: FeedRules = {
  keywords: [],
  keywordMode: "any",
  includeFollowed: false,
  minLikes: 0,
  sort: "new",
};

export function FeedBuilder({
  meId,
  initial,
  onSaved,
  showToast,
}: {
  meId: string;
  initial?: FeedRules;
  onSaved?: () => void;
  showToast?: (msg: string, kind?: "success" | "error") => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [keywordText, setKeywordText] = useState(() => initial?.keywords.join(", ") ?? "");
  const [keywordMode, setKeywordMode] = useState<"any" | "all">(() => initial?.keywordMode ?? "any");
  const [includeFollowed, setIncludeFollowed] = useState(() => initial?.includeFollowed ?? false);
  const [minLikes, setMinLikes] = useState(() => initial?.minLikes ?? 0);
  const [sort, setSort] = useState<"new" | "top">(() => initial?.sort ?? "new");
  const [preview, setPreview] = useState<SerializedPost[]>([]);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rules = (): FeedRules => ({
    keywords: keywordText.split(",").map((k) => k.trim()).filter(Boolean).slice(0, 10),
    keywordMode,
    includeFollowed,
    minLikes,
    sort,
  });

  const runPreview = async () => {
    setPreviewing(true);
    setError(null);
    try {
      const res = await apiPost<{ items: SerializedPost[]; nextCursor: string | null }>("/api/feeds/preview", {
        rules: rules(),
        limit: 5,
      });
      setPreview(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not preview this feed.");
      setPreview([]);
    } finally {
      setPreviewing(false);
    }
  };

  const save = async () => {
    if (!name.trim()) {
      setError("Give your feed a name first.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiPost("/api/feeds", { name: name.trim(), description: description.trim(), rules: rules() });
      showToast?.("Feed created. Pin it to see it in your home tabs.");
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create feed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Field label="Feed name" htmlFor="feed-name">
        <input id="feed-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Photography finds" className={inputClass} maxLength={40} />
      </Field>
      <Field label="Description" htmlFor="feed-desc" hint="Optional, shown to people browsing feeds.">
        <input id="feed-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this feed for?" className={inputClass} maxLength={200} />
      </Field>
      <Field label="Keywords" htmlFor="feed-keywords" hint="Comma-separated. Posts matching these words will be included.">
        <input id="feed-keywords" value={keywordText} onChange={(e) => setKeywordText(e.target.value)} placeholder="photography, golden hour, film" className={inputClass} />
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <span className="mb-1 block text-[13px] font-bold text-text-secondary">Match</span>
          <div className="flex gap-2" role="radiogroup" aria-label="Keyword match mode">
            {(["any", "all"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={keywordMode === m}
                onClick={() => setKeywordMode(m)}
                className={`rounded-full px-3.5 py-1.5 text-[14px] font-bold transition-colors ${
                  keywordMode === m ? "bg-text-primary text-white" : "bg-bg-input text-text-secondary hover:bg-bg-active"
                }`}
              >
                {m === "any" ? "Any keyword" : "All keywords"}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="mb-1 block text-[13px] font-bold text-text-secondary">Sort</span>
          <div className="flex gap-2" role="radiogroup" aria-label="Feed sort">
            {(["new", "top"] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={sort === s}
                onClick={() => setSort(s)}
                className={`rounded-full px-3.5 py-1.5 text-[14px] font-bold transition-colors ${
                  sort === s ? "bg-text-primary text-white" : "bg-bg-input text-text-secondary hover:bg-bg-active"
                }`}
              >
                {s === "new" ? "Newest" : "Top"}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between rounded-2xl bg-bg-panel px-4 py-3">
        <div>
          <p className="text-[15px] font-bold">Include people I follow</p>
          <p className="text-[13px] text-text-secondary">Mix in posts from accounts you follow.</p>
        </div>
        <Switch checked={includeFollowed} onChange={setIncludeFollowed} label="Include people I follow" />
      </div>
      <Field label="Minimum likes" htmlFor="feed-minlikes" hint="Only include posts with at least this many likes. 0 means no minimum.">
        <input
          id="feed-minlikes"
          type="number"
          min={0}
          max={100000}
          value={minLikes}
          onChange={(e) => setMinLikes(Math.max(0, Number.parseInt(e.target.value || "0", 10) || 0))}
          className={inputClass}
        />
      </Field>

      {error ? (
        <p className="rounded-xl bg-danger/10 px-3 py-2.5 text-[14px] text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={runPreview} loading={previewing}>
          <SparkleIcon size={16} /> Preview feed
        </Button>
        <Button onClick={save} loading={saving}>
          Create feed
        </Button>
      </div>

      <div className="rounded-2xl border border-border-subtle">
        <p className="border-b border-border-subtle px-4 py-2.5 text-[14px] font-bold">Live preview</p>
        {previewing ? (
          <div className="flex justify-center py-8 text-text-secondary">
            <Spinner />
          </div>
        ) : preview.length === 0 ? (
          <p className="px-4 py-6 text-center text-[14px] text-text-secondary">
            Hit “Preview feed” to see matching posts before you save.
          </p>
        ) : (
          preview.map((post) => <PostCard key={post.id} post={post} meId={meId} />)
        )}
      </div>
    </div>
  );
}

export { EMPTY_RULES };
