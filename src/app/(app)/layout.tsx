"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { apiGet } from "@/lib/api-client";
import type { MeUser } from "@/lib/types";
import { AppShell } from "@/components/AppShell";
import { Spinner } from "@/components/ui/primitives";

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await apiGet<{ user: MeUser | null }>("/api/auth/me");
        if (cancelled) return;
        if (!res.user) {
          router.replace("/");
          return;
        }
        setReady(true);
      } catch {
        if (!cancelled) router.replace("/");
      }
    };
    const t = window.setTimeout(load, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [router]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center text-text-secondary" aria-busy="true">
        <Spinner size={28} />
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
