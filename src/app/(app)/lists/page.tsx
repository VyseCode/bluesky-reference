"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiDelete, apiGet, apiPost } from "@/lib/api-client";
import type { MeUser, ModList } from "@/lib/types";
import { Avatar, Button, EmptyState, ErrorState, Field, Modal, SkeletonPost, inputClass, useToasts, Toasts } from "@/components/ui/primitives";
import { BlockIcon, MuteIcon, PlusIcon, TrashIcon } from "@/components/icons";

export default function ListsPage() {
  const [, setMe] = useState<MeUser | null>(null);
  const [lists, setLists] = useState<ModList[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<"mute" | "block">("mute");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [addHandle, setAddHandle] = useState<Record<string, string>>({});
  const { toasts, push } = useToasts();

  const load = useCallback(async () => {
    const [meRes, listsRes] = await Promise.all([
      apiGet<{ user: MeUser | null }>("/api/auth/me"),
      apiGet<{ lists: ModList[] }>("/api/lists"),
    ]);
    setMe(meRes.user);
    setLists(listsRes.lists);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load your lists.");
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

  const create = async () => {
    if (!name.trim()) {
      setFormError("Give your list a name.");
      return;
    }
    setCreating(true);
    setFormError(null);
    try {
      await apiPost("/api/lists", { name: name.trim(), description: description.trim(), type });
      setCreateOpen(false);
      setName("");
      setDescription("");
      push("Moderation list created.");
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create list.");
    } finally {
      setCreating(false);
    }
  };

  const addMember = async (list: ModList) => {
    const handle = (addHandle[list.id] ?? "").trim().toLowerCase();
    if (!handle) return;
    try {
      const res = await apiPost<{ list: ModList }>(`/api/lists/${list.id}/members`, { handle });
      setLists((prev) => prev.map((l) => (l.id === list.id ? res.list : l)));
      setAddHandle((prev) => ({ ...prev, [list.id]: "" }));
      push(
        list.type === "mute"
          ? `Muted @${handle}. Their posts are now filtered from your feeds.`
          : `Blocked @${handle}.`,
      );
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not add to list.", "error");
    }
  };

  const removeMember = async (list: ModList, handle: string) => {
    try {
      const res = await apiFetchDelete(list.id, handle);
      setLists((prev) => prev.map((l) => (l.id === list.id ? res : l)));
      push(`Removed @${handle} from the list.`);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not remove from list.", "error");
    }
  };

  const apiFetchDelete = async (listId: string, handle: string): Promise<ModList> => {
    const res = await fetch(`/api/lists/${listId}/members`, {
      method: "DELETE",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle }),
    });
    const body = (await res.json()) as { ok: boolean; data?: { list: ModList }; error?: { message: string } };
    if (!body.ok || !body.data) throw new Error(body.error?.message ?? "Request failed.");
    return body.data.list;
  };

  const removeList = async (list: ModList) => {
    try {
      await apiDelete(`/api/lists/${list.id}`);
      setLists((prev) => prev.filter((l) => l.id !== list.id));
      push("List deleted.");
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not delete list.", "error");
    }
  };

  return (
    <div>
      <div className="sticky top-[49px] z-30 flex items-center justify-between border-b border-border-subtle bg-white/85 px-4 py-3 backdrop-blur sm:top-0">
        <h1 className="text-[19px] font-bold">Moderation lists</h1>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <PlusIcon size={15} /> New list
        </Button>
      </div>

      <p className="border-b border-border-subtle px-4 py-3 text-[14px] text-text-secondary">
        Adding someone to a mute or block list applies it immediately — their posts disappear from your Following,
        Discover, and custom feeds.
      </p>

      {loading ? (
        <div aria-busy="true">
          <SkeletonPost />
          <SkeletonPost />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : lists.length === 0 ? (
        <EmptyState
          title="No moderation lists"
          message="Create a mute or block list to filter accounts out of your feeds in bulk."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <PlusIcon size={15} /> Create a list
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border-subtle">
          {lists.map((list) => (
            <li key={list.id} className="px-4 py-4">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-bg-panel text-text-secondary">
                  {list.type === "mute" ? <MuteIcon size={20} /> : <BlockIcon size={20} />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-bold">{list.name}</p>
                  {list.description ? <p className="text-[14px] text-text-secondary">{list.description}</p> : null}
                  <p className="mt-0.5 text-[13px] text-text-muted">
                    {list.type === "mute" ? "Mute list" : "Block list"} · {list.memberCount} people
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Delete list ${list.name}`}
                  onClick={() => removeList(list)}
                  className="rounded-full p-2 text-text-secondary transition-colors hover:bg-danger/10 hover:text-danger"
                >
                  <TrashIcon size={17} />
                </button>
              </div>

              {list.members.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {list.members.map((m) => (
                    <li key={m.id} className="flex items-center gap-2.5">
                      <Link href={`/profile/${encodeURIComponent(m.handle)}`}>
                        <Avatar name={m.displayName} color={m.avatarColor} size={32} />
                      </Link>
                      <span className="min-w-0 flex-1 truncate text-[14px]">
                        <span className="font-bold">{m.displayName}</span>{" "}
                        <span className="text-text-secondary">@{m.handle}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeMember(list, m.handle)}
                        className="rounded-full px-3 py-1 text-[13px] font-bold text-text-secondary transition-colors hover:bg-bg-hover hover:text-danger"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[13px] text-text-muted">No members yet.</p>
              )}

              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void addMember(list);
                }}
              >
                <label htmlFor={`add-${list.id}`} className="sr-only">
                  Add handle to {list.name}
                </label>
                <input
                  id={`add-${list.id}`}
                  value={addHandle[list.id] ?? ""}
                  onChange={(e) => setAddHandle((prev) => ({ ...prev, [list.id]: e.target.value }))}
                  placeholder="Add handle, e.g. spammy.atmos.test"
                  className="min-w-0 flex-1 rounded-full border border-border-subtle bg-white px-3.5 py-2 text-[14px] outline-none placeholder:text-text-muted focus:border-accent"
                />
                <Button type="submit" size="sm" variant="outline">
                  Add
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create moderation list">
        <div className="space-y-4">
          <Field label="List name" htmlFor="list-name">
            <input id="list-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Crypto spam" className={inputClass} maxLength={60} />
          </Field>
          <Field label="Description" htmlFor="list-desc">
            <input id="list-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this list for?" className={inputClass} maxLength={300} />
          </Field>
          <div>
            <span className="mb-1.5 block text-[14px] font-bold">List type</span>
            <div className="flex gap-2" role="radiogroup" aria-label="List type">
              <button
                type="button"
                role="radio"
                aria-checked={type === "mute"}
                onClick={() => setType("mute")}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-bold transition-colors ${
                  type === "mute" ? "bg-text-primary text-white" : "bg-bg-input text-text-secondary hover:bg-bg-active"
                }`}
              >
                <MuteIcon size={15} /> Mute
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={type === "block"}
                onClick={() => setType("block")}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-bold transition-colors ${
                  type === "block" ? "bg-text-primary text-white" : "bg-bg-input text-text-secondary hover:bg-bg-active"
                }`}
              >
                <BlockIcon size={15} /> Block
              </button>
            </div>
            <p className="mt-1.5 text-[13px] text-text-muted">
              {type === "mute"
                ? "Muted accounts' posts are hidden from your feeds, but they can still see and interact with you."
                : "Blocked accounts can't see or interact with you, and follows are severed both ways."}
            </p>
          </div>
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
              Create list
            </Button>
          </div>
        </div>
      </Modal>
      <Toasts toasts={toasts} />
    </div>
  );
}
