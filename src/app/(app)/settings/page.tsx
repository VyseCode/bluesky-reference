"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiGet, apiPatch, apiPost } from "@/lib/api-client";
import type { MeUser, PublicUser } from "@/lib/types";
import { Avatar, Button, ErrorState, Field, SkeletonPost, Switch, inputClass, useToasts, Toasts } from "@/components/ui/primitives";
import { ShieldIcon } from "@/components/icons";

const BANNER_COLORS = ["#7dd3fc", "#0085ff", "#f91880", "#00ba7c", "#f59e0b", "#8b5cf6", "#ec4899", "#14b8a6"];

export default function SettingsPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeUser | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [bannerColor, setBannerColor] = useState("#7dd3fc");
  const [prefs, setPrefs] = useState<MeUser["prefs"]>({
    notifyOnLike: true,
    notifyOnReply: true,
    notifyOnRepost: true,
    notifyOnFollow: true,
  });
  const [mutedUsers, setMutedUsers] = useState<PublicUser[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { toasts, push } = useToasts();

  const load = useCallback(async () => {
    const res = await apiGet<{ user: MeUser }>(`/api/users/me`);
    setMe(res.user);
    setDisplayName(res.user.displayName);
    setBio(res.user.bio);
    setBannerColor(res.user.bannerColor);
    setPrefs(res.user.prefs);
    // Resolve muted/blocked handles for display.
    const [muted, blocked] = await Promise.all([
      Promise.all(
        res.user.mutedIds.map(async (id) => {
          try {
            const r = await apiGet<{ profile: { user: PublicUser } }>(`/api/users/${id}`);
            return r.profile.user;
          } catch {
            return null;
          }
        }),
      ),
      Promise.all(
        res.user.blockedIds.map(async (id) => {
          try {
            const r = await apiGet<{ profile: { user: PublicUser } }>(`/api/users/${id}`);
            return r.profile.user;
          } catch {
            return null;
          }
        }),
      ),
    ]);
    setMutedUsers(muted.filter(Boolean) as PublicUser[]);
    setBlockedUsers(blocked.filter(Boolean) as PublicUser[]);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load settings.");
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

  const saveProfile = async () => {
    setSaving(true);
    try {
      const res = await apiPatch<{ user: MeUser }>("/api/users/me", {
        displayName: displayName.trim(),
        bio: bio.trim(),
        bannerColor,
      });
      setMe(res.user);
      push("Profile saved.");
      router.refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not save profile.", "error");
    } finally {
      setSaving(false);
    }
  };

  const savePrefs = async (next: MeUser["prefs"]) => {
    setPrefs(next);
    try {
      const res = await apiPatch<{ user: MeUser }>("/api/users/me", { prefs: next });
      setMe(res.user);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not save preferences.", "error");
    }
  };

  const unmute = async (user: PublicUser) => {
    try {
      await apiPost(`/api/users/${encodeURIComponent(user.handle)}/mute`);
      setMutedUsers((prev) => prev.filter((u) => u.id !== user.id));
      push(`Unmuted @${user.handle}.`);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not unmute.", "error");
    }
  };

  const unblock = async (user: PublicUser) => {
    try {
      await apiPost(`/api/users/${encodeURIComponent(user.handle)}/block`);
      setBlockedUsers((prev) => prev.filter((u) => u.id !== user.id));
      push(`Unblocked @${user.handle}.`);
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not unblock.", "error");
    }
  };

  const logout = async () => {
    await apiPost("/api/auth/logout").catch(() => undefined);
    router.push("/");
    router.refresh();
  };

  if (loading) {
    return (
      <div aria-busy="true">
        <SkeletonPost />
        <SkeletonPost />
      </div>
    );
  }

  if (error || !me) {
    return <ErrorState message={error ?? "Could not load settings."} onRetry={() => void load()} />;
  }

  const prefRows: { key: keyof MeUser["prefs"]; label: string; hint: string }[] = [
    { key: "notifyOnLike", label: "Likes", hint: "When someone likes your post." },
    { key: "notifyOnReply", label: "Replies & quotes", hint: "When someone replies to or quotes you." },
    { key: "notifyOnRepost", label: "Reposts", hint: "When someone reposts your post." },
    { key: "notifyOnFollow", label: "New followers", hint: "When someone follows you." },
  ];

  return (
    <div className="pb-10">
      <div className="sticky top-[49px] z-30 border-b border-border-subtle bg-white/85 px-4 py-3 backdrop-blur sm:top-0">
        <h1 className="text-[19px] font-bold">Settings</h1>
      </div>

      <section aria-label="Profile" className="border-b border-border-subtle px-4 py-4">
        <h2 className="mb-3 text-[17px] font-bold">Profile</h2>
        <div className="mb-4 h-[120px] w-full rounded-2xl" style={{ backgroundColor: bannerColor }} aria-hidden="true" />
        <div className="-mt-10 mb-4 flex items-center gap-3 px-1">
          <div className="rounded-full border-4 border-white">
            <Avatar name={displayName || me.displayName} color={me.avatarColor} size={72} />
          </div>
          <div>
            <p className="text-[16px] font-bold">{displayName || me.displayName}</p>
            <p className="text-[14px] text-text-secondary">@{me.handle}</p>
          </div>
        </div>
        <div className="space-y-4">
          <Field label="Display name" htmlFor="settings-name">
            <input id="settings-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={inputClass} maxLength={50} />
          </Field>
          <Field label="Bio" htmlFor="settings-bio" hint={`${bio.length}/160`}>
            <textarea id="settings-bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={3} className={inputClass} maxLength={160} />
          </Field>
          <div>
            <span className="mb-1.5 block text-[14px] font-bold">Banner color</span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Banner color">
              {BANNER_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={bannerColor === c}
                  aria-label={`Banner color ${c}`}
                  onClick={() => setBannerColor(c)}
                  className={`h-9 w-9 rounded-full transition-transform ${bannerColor === c ? "ring-2 ring-text-primary ring-offset-2" : "hover:scale-105"}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <Button onClick={saveProfile} loading={saving}>
            Save profile
          </Button>
        </div>
      </section>

      <section aria-label="Notifications" className="border-b border-border-subtle px-4 py-4">
        <h2 className="mb-1 text-[17px] font-bold">Notifications</h2>
        <p className="mb-3 text-[14px] text-text-secondary">Choose what lands in your notifications inbox.</p>
        <ul className="divide-y divide-border-subtle">
          {prefRows.map((row) => (
            <li key={row.key} className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="text-[15px] font-bold">{row.label}</p>
                <p className="text-[13px] text-text-secondary">{row.hint}</p>
              </div>
              <Switch
                checked={prefs[row.key]}
                label={row.label}
                onChange={(v) => void savePrefs({ ...prefs, [row.key]: v })}
              />
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Moderation" className="border-b border-border-subtle px-4 py-4">
        <h2 className="mb-1 flex items-center gap-2 text-[17px] font-bold">
          <ShieldIcon size={18} /> Moderation
        </h2>
        <p className="mb-3 text-[14px] text-text-secondary">
          Muted and blocked accounts are filtered from your feeds. Manage bulk lists on the{" "}
          <Link href="/lists" className="text-accent hover:underline">
            Moderation lists
          </Link>{" "}
          page.
        </p>
        <h3 className="mb-2 text-[15px] font-bold">Muted ({mutedUsers.length})</h3>
        {mutedUsers.length === 0 ? (
          <p className="mb-4 text-[14px] text-text-muted">You haven&rsquo;t muted anyone.</p>
        ) : (
          <ul className="mb-4 space-y-2">
            {mutedUsers.map((u) => (
              <li key={u.id} className="flex items-center gap-3">
                <Link href={`/profile/${encodeURIComponent(u.handle)}`}>
                  <Avatar name={u.displayName} color={u.avatarColor} size={36} />
                </Link>
                <span className="min-w-0 flex-1 truncate text-[14px]">
                  <span className="font-bold">{u.displayName}</span> <span className="text-text-secondary">@{u.handle}</span>
                </span>
                <Button size="sm" variant="outline" onClick={() => unmute(u)}>
                  Unmute
                </Button>
              </li>
            ))}
          </ul>
        )}
        <h3 className="mb-2 text-[15px] font-bold">Blocked ({blockedUsers.length})</h3>
        {blockedUsers.length === 0 ? (
          <p className="text-[14px] text-text-muted">You haven&rsquo;t blocked anyone.</p>
        ) : (
          <ul className="space-y-2">
            {blockedUsers.map((u) => (
              <li key={u.id} className="flex items-center gap-3">
                <Link href={`/profile/${encodeURIComponent(u.handle)}`}>
                  <Avatar name={u.displayName} color={u.avatarColor} size={36} />
                </Link>
                <span className="min-w-0 flex-1 truncate text-[14px]">
                  <span className="font-bold">{u.displayName}</span> <span className="text-text-secondary">@{u.handle}</span>
                </span>
                <Button size="sm" variant="outline" onClick={() => unblock(u)}>
                  Unblock
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Account" className="px-4 py-4">
        <h2 className="mb-2 text-[17px] font-bold">Account</h2>
        <p className="mb-3 text-[14px] text-text-secondary">
          Signed in as {me.email} · handle @{me.handle}
        </p>
        <Button variant="danger" onClick={logout}>
          Log out
        </Button>
      </section>
      <Toasts toasts={toasts} />
    </div>
  );
}
