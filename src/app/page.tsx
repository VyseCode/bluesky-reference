"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api-client";
import type { MeUser } from "@/lib/types";
import { AppShell } from "@/components/AppShell";
import { AuthScreen } from "@/components/AuthScreen";
import { FeedView } from "@/components/FeedView";
import { Spinner } from "@/components/ui/primitives";

export default function HomePage() {
  const [me, setMe] = useState<MeUser | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await apiGet<{ user: MeUser | null }>("/api/auth/me");
        if (!cancelled) setMe(res.user);
      } catch {
        if (!cancelled) setMe(null);
      } finally {
        if (!cancelled) setChecked(true);
      }
    };
    const t = window.setTimeout(load, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, []);

  if (!checked) {
    return (
      <div className="flex min-h-screen items-center justify-center text-text-secondary" aria-busy="true">
        <Spinner size={28} />
      </div>
    );
  }

  if (!me) {
    return <AuthScreen onAuthed={(user) => setMe(user)} />;
  }

  return (
    <AppShell>
      <FeedView me={me} />
    </AppShell>
  );
}
