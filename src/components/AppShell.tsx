"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { apiGet, apiPost } from "@/lib/api-client";
import type { MeUser } from "@/lib/types";
import { Avatar, Toasts, useToasts } from "@/components/ui/primitives";
import { RightRail } from "@/components/RightRail";
import { Composer } from "@/components/Composer";
import { Modal } from "@/components/ui/primitives";
import {
  AtmosMark,
  HomeIcon,
  SearchIcon,
  BellIcon,
  FeedIcon,
  ListIcon,
  PackIcon,
  ProfileIcon,
  SettingsIcon,
  MoreIcon,
  PlusIcon,
  BookmarkIcon,
} from "@/components/icons";

type NavItem = {
  href: string;
  label: string;
  icon: (active: boolean) => ReactNode;
  badge?: number;
};

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<MeUser | null>(null);
  const [unread, setUnread] = useState(0);
  const [composeOpen, setComposeOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { toasts, push } = useToasts();

  const refreshMe = useCallback(async () => {
    try {
      const res = await apiGet<{ user: MeUser | null }>("/api/auth/me");
      setMe(res.user);
    } catch {
      setMe(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      await refreshMe();
      if (cancelled) return;
      try {
        const res = await apiGet<{ count: number }>("/api/notifications/unread-count");
        if (!cancelled) setUnread(res.count);
      } catch {
        if (!cancelled) setUnread(0);
      }
    };
    const t = window.setTimeout(load, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [refreshMe, pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (typing) return;
      if (e.key === "/") {
        e.preventDefault();
        router.push("/search");
      }
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setComposeOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [router]);

  const logout = async () => {
    await apiPost("/api/auth/logout").catch(() => undefined);
    setMe(null);
    router.push("/");
    router.refresh();
  };

  const navItems: NavItem[] = [
    { href: "/", label: "Home", icon: (a) => <HomeIcon size={26} filled={a} /> },
    { href: "/search", label: "Explore", icon: () => <SearchIcon size={26} /> },
    { href: "/notifications", label: "Notifications", icon: (a) => <BellIcon size={26} filled={a} />, badge: unread },
    { href: "/feeds", label: "Feeds", icon: () => <FeedIcon size={26} /> },
    { href: "/lists", label: "Moderation lists", icon: () => <ListIcon size={26} /> },
    { href: "/starter-packs", label: "Starter packs", icon: () => <PackIcon size={26} /> },
    ...(me
      ? [
          { href: "/bookmarks", label: "Bookmarks", icon: () => <BookmarkIcon size={26} /> },
          { href: `/profile/${encodeURIComponent(me.handle)}`, label: "Profile", icon: () => <ProfileIcon size={26} /> },
        ]
      : []),
    { href: "/settings", label: "Settings", icon: () => <SettingsIcon size={26} /> },
  ];

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <div className="mx-auto flex min-h-full max-w-[1265px] justify-center">
      {/* Left rail */}
      <header className="sticky top-0 hidden h-screen w-[72px] shrink-0 flex-col items-center px-2 py-2 sm:flex lg:w-[275px] lg:items-stretch lg:px-3">
        <Link href="/" className="mb-1 flex items-center gap-3 rounded-full p-2 transition-colors hover:bg-bg-hover lg:px-3" aria-label="Atmos home">
          <AtmosMark size={32} />
          <span className="hidden text-[22px] font-bold tracking-tight lg:block">Atmos</span>
        </Link>
        <nav aria-label="Primary" className="flex flex-col items-center gap-1 lg:items-stretch">
          {navItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href + item.label}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="group flex w-fit items-center gap-4 rounded-full p-2.5 transition-colors hover:bg-bg-hover lg:py-2.5 lg:pl-3 lg:pr-6"
              >
                <span className="relative text-text-primary">
                  {item.icon(active)}
                  {item.badge ? (
                    <span className="absolute -right-2 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-white">
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  ) : null}
                </span>
                <span className={`hidden text-[19px] lg:block ${active ? "font-bold" : ""}`}>{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="mt-3 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-accent text-white shadow-sm transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-accent lg:h-auto lg:w-[90%] lg:px-6 lg:py-3.5"
            aria-label="Compose new post"
          >
            <span className="lg:hidden">
              <PlusIcon size={24} />
            </span>
            <span className="hidden text-[17px] font-bold lg:block">Post</span>
          </button>
        </nav>

        {me ? (
          <div className="relative mt-auto">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex w-full items-center gap-3 rounded-full p-2.5 transition-colors hover:bg-bg-hover lg:p-3"
            >
              <Avatar name={me.displayName} color={me.avatarColor} size={40} />
              <span className="hidden min-w-0 flex-1 text-left lg:block">
                <span className="block truncate text-[15px] font-bold">{me.displayName}</span>
                <span className="block truncate text-[14px] text-text-secondary">@{me.handle}</span>
              </span>
              <span className="hidden text-text-secondary lg:block">
                <MoreIcon size={18} />
              </span>
            </button>
            {menuOpen ? (
              <div role="menu" className="atmos-pop absolute bottom-full left-0 z-30 mb-2 w-64 overflow-hidden rounded-2xl border border-border-subtle bg-white py-1.5 shadow-xl">
                <Link href={`/profile/${encodeURIComponent(me.handle)}`} role="menuitem" className="block px-4 py-2.5 text-[15px] hover:bg-bg-hover" onClick={() => setMenuOpen(false)}>
                  View profile
                </Link>
                <Link href="/bookmarks" role="menuitem" className="block px-4 py-2.5 text-[15px] hover:bg-bg-hover" onClick={() => setMenuOpen(false)}>
                  Bookmarks
                </Link>
                <Link href="/settings" role="menuitem" className="block px-4 py-2.5 text-[15px] hover:bg-bg-hover" onClick={() => setMenuOpen(false)}>
                  Settings
                </Link>
                <button type="button" role="menuitem" className="block w-full px-4 py-2.5 text-left text-[15px] text-danger hover:bg-bg-hover" onClick={logout}>
                  Log out @{me.handle}
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <Link href="/" className="mt-auto hidden rounded-full bg-accent px-4 py-2.5 text-center text-[15px] font-bold text-white hover:bg-accent-hover lg:block">
            Log in
          </Link>
        )}
      </header>

      {/* Center column */}
      <main className="min-h-screen w-full max-w-[600px] border-x border-border-subtle pb-20 sm:pb-0">{children}</main>

      {/* Right rail */}
      <aside className="hidden w-[350px] shrink-0 xl:block" aria-label="Trends and suggestions">
        <RightRail meId={me?.id ?? null} />
      </aside>

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-40 flex items-center justify-between border-b border-border-subtle bg-white/90 px-4 py-2 backdrop-blur sm:hidden">
        {me ? (
          <Link href={`/profile/${encodeURIComponent(me.handle)}`} aria-label="Your profile">
            <Avatar name={me.displayName} color={me.avatarColor} size={32} />
          </Link>
        ) : (
          <span className="w-8" />
        )}
        <Link href="/" aria-label="Atmos home" className="flex items-center gap-2">
          <AtmosMark size={26} />
          <span className="text-[18px] font-bold">Atmos</span>
        </Link>
        <span className="w-8" />
      </div>

      {/* Mobile bottom bar */}
      <nav aria-label="Mobile" className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-border-subtle bg-white py-2 sm:hidden">
        {navItems.slice(0, 4).map((item) => (
          <Link key={item.label} href={item.href} aria-label={item.label} aria-current={isActive(item.href) ? "page" : undefined} className="relative rounded-full p-2 text-text-primary">
            {item.icon(isActive(item.href))}
            {item.badge ? (
              <span className="absolute right-0.5 top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
                {item.badge > 99 ? "99+" : item.badge}
              </span>
            ) : null}
          </Link>
        ))}
        <button type="button" onClick={() => setComposeOpen(true)} aria-label="Compose new post" className="rounded-full bg-accent p-2.5 text-white">
          <PlusIcon size={20} />
        </button>
      </nav>

      <Modal open={composeOpen} onClose={() => setComposeOpen(false)} title="New post">
        <Composer
          me={me}
          autoFocus
          onCancel={() => setComposeOpen(false)}
          onPosted={() => {
            setComposeOpen(false);
            push("Your post was sent.");
            router.refresh();
          }}
        />
      </Modal>
      <Toasts toasts={toasts} />
    </div>
  );
}
