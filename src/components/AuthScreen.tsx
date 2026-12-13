"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiPost } from "@/lib/api-client";
import type { MeUser } from "@/lib/types";
import { Button, Field, inputClass } from "@/components/ui/primitives";
import { AtmosMark } from "@/components/icons";

type Mode = "login" | "register";

export function AuthScreen({ onAuthed }: { onAuthed?: (user: MeUser) => void }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("maya@atmos.test");
  const [password, setPassword] = useState("Demo1234!");
  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const path = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { email, password, handle: handle.trim().toLowerCase(), displayName: displayName.trim() };
      const res = await apiPost<{ user: MeUser }>(path, payload);
      onAuthed?.(res.user);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <AtmosMark size={56} />
          <h1 className="mt-3 text-[28px] font-bold tracking-tight">Happening now on Atmos</h1>
          <p className="mt-1 text-[15px] text-text-secondary">
            A fictional microblogging network inspired by Bluesky. Demo accounts are pre-filled — just hit Log in.
          </p>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-full bg-bg-input p-1" role="tablist" aria-label="Sign in or create account">
          {(["login", "register"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={`rounded-full py-2 text-[15px] font-bold transition-colors ${
                mode === m ? "bg-white text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {m === "login" ? "Log in" : "Create account"}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {mode === "register" ? (
            <>
              <Field label="Display name" htmlFor="auth-display-name">
                <input
                  id="auth-display-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Maya Chen"
                  className={inputClass}
                  autoComplete="name"
                  required
                />
              </Field>
              <Field
                label="Handle"
                htmlFor="auth-handle"
                hint="Looks like maya.atmos.test — letters, numbers, dots and dashes."
              >
                <input
                  id="auth-handle"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="maya.atmos.test"
                  className={inputClass}
                  autoComplete="username"
                  required
                />
              </Field>
            </>
          ) : null}
          <Field label="Email" htmlFor="auth-email">
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.test"
              className={inputClass}
              autoComplete="email"
              required
            />
          </Field>
          <Field label="Password" htmlFor="auth-password" hint={mode === "register" ? "At least 8 characters." : undefined}>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
            />
          </Field>
          {error ? (
            <p className="rounded-xl bg-danger/10 px-3 py-2.5 text-[14px] text-danger" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" loading={busy} className="w-full">
            {mode === "login" ? "Log in" : "Create account"}
          </Button>
        </form>

        <div className="mt-6 rounded-2xl bg-bg-panel p-4 text-[13px] leading-relaxed text-text-secondary">
          <p className="font-bold text-text-primary">Demo accounts (password: Demo1234!)</p>
          <ul className="mt-1 list-disc pl-5">
            <li>maya@atmos.test — Maya Chen (power user, follows many)</li>
            <li>leo@atmos.test — Leo Park (photographer)</li>
            <li>priya@atmos.test — Priya Nair (feed builder)</li>
          </ul>
          <p className="mt-2">Run <code className="rounded bg-bg-active px-1">npm run seed</code> to (re)create the demo world.</p>
        </div>
      </div>
    </div>
  );
}
