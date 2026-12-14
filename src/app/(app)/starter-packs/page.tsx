"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiGet, apiPost } from "@/lib/api-client";
import type { MeUser, StarterPack } from "@/lib/types";
import { Avatar, Button, EmptyState, ErrorState, Field, Modal, SkeletonPost, formatCount, inputClass, useToasts, Toasts } from "@/components/ui/primitives";
import { HeartIcon, PackIcon, PlusIcon } from "@/components/icons";

export default function StarterPacksPage() {
  const router = useRouter();
  const [, setMe] = useState<MeUser | null>(null);
  const [packs, setPacks] = useState<StarterPack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [handlesText, setHandlesText] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { toasts, push } = useToasts();

  const load = useCallback(async () => {
    const [meRes, packsRes] = await Promise.all([
      apiGet<{ user: MeUser | null }>("/api/auth/me"),
      apiGet<{ packs: StarterPack[] }>("/api/starter-packs"),
    ]);
    setMe(meRes.user);
    setPacks(packsRes.packs);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load starter packs.");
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

  const toggleLike = async (pack: StarterPack) => {
    const prevLiked = Boolean(pack.likedByMe);
    const prevCount = pack.likeCount ?? 0;
    setPacks((prev) =>
      prev.map((p) =>
        p.id === pack.id
          ? { ...p, likedByMe: !prevLiked, likeCount: Math.max(0, prevCount + (prevLiked ? -1 : 1)) }
          : p,
      ),
    );
    try {
      const res = await apiPost<{ liked: boolean; likeCount: number }>(`/api/starter-packs/${pack.id}/like`);
      setPacks((prev) =>
        prev.map((p) => (p.id === pack.id ? { ...p, likedByMe: res.liked, likeCount: res.likeCount } : p)),
      );
    } catch (err) {
      setPacks((prev) =>
        prev.map((p) => (p.id === pack.id ? { ...p, likedByMe: prevLiked, likeCount: prevCount } : p)),
      );
      push(err instanceof Error ? err.message : "Could not update like.", "error");
    }
  };

  const create = async () => {
    const memberHandles = handlesText.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
    if (!name.trim()) {
      setFormError("Give your pack a name.");
      return;
    }
    if (memberHandles.length === 0) {
      setFormError("Add at least one member handle, like maya.atmos.test.");
      return;
    }
    setCreating(true);
    setFormError(null);
    try {
      const res = await apiPost<{ pack: StarterPack }>("/api/starter-packs", {
        name: name.trim(),
        description: description.trim(),
        memberHandles,
      });
      setCreateOpen(false);
      setName("");
      setDescription("");
      setHandlesText("");
      push("Starter pack created.");
      router.push(`/starter-packs/${res.pack.id}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create pack.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div>
      <div className="sticky top-[49px] z-30 flex items-center justify-between border-b border-border-subtle bg-white/85 px-4 py-3 backdrop-blur sm:top-0">
        <h1 className="text-[19px] font-bold">Starter packs</h1>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <PlusIcon size={15} /> New pack
        </Button>
      </div>

      {loading ? (
        <div aria-busy="true">
          <SkeletonPost />
          <SkeletonPost />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : packs.length === 0 ? (
        <EmptyState
          title="No starter packs yet"
          message="Starter packs bundle accounts around a topic so newcomers can follow everyone with one click."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <PlusIcon size={15} /> Create a pack
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border-subtle">
          {packs.map((pack) => (
            <li key={pack.id}>
              <Link href={`/starter-packs/${pack.id}`} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-bg-hover">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
                  <PackIcon size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-bold">{pack.name}</p>
                  {pack.description ? <p className="truncate text-[14px] text-text-secondary">{pack.description}</p> : null}
                  <p className="mt-0.5 text-[13px] text-text-muted">
                    {pack.memberCount} people · by {pack.owner ? `@${pack.owner.handle}` : "someone"}
                    {pack.mine ? " · yours" : ""}
                  </p>
                  <div className="mt-1.5 flex -space-x-2">
                    {pack.members.slice(0, 5).map((m) => (
                      <span key={m.id} className="rounded-full ring-2 ring-white">
                        <Avatar name={m.displayName} color={m.avatarColor} size={28} />
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-label={pack.likedByMe ? `Unlike starter pack ${pack.name}` : `Like starter pack ${pack.name}`}
                    aria-pressed={Boolean(pack.likedByMe)}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void toggleLike(pack);
                    }}
                    className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] transition-colors hover:text-like ${pack.likedByMe ? "text-like" : "text-text-secondary"}`}
                  >
                    <HeartIcon size={15} filled={Boolean(pack.likedByMe)} /> {formatCount(pack.likeCount ?? 0)}
                  </button>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create starter pack">
        <div className="space-y-4">
          <Field label="Pack name" htmlFor="pack-name">
            <input id="pack-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Indie photographers" className={inputClass} maxLength={60} />
          </Field>
          <Field label="Description" htmlFor="pack-desc">
            <input id="pack-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Who is this pack for?" className={inputClass} maxLength={300} />
          </Field>
          <Field label="Member handles" htmlFor="pack-handles" hint="Comma-separated handles, e.g. maya.atmos.test, leo.atmos.test">
            <textarea id="pack-handles" value={handlesText} onChange={(e) => setHandlesText(e.target.value)} rows={3} placeholder="maya.atmos.test, leo.atmos.test" className={inputClass} />
          </Field>
          {formError ? (
            <p className="rounded-xl bg-danger/10 px-3 py-2.5 text-[14px] text-danger" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={create} loading={creating}>
              Create pack
            </Button>
          </div>
        </div>
      </Modal>
      <Toasts toasts={toasts} />
    </div>
  );
}
