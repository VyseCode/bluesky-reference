"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api-client";
import type { Analytics } from "@/lib/types";
import { Modal, Spinner, formatCount } from "@/components/ui/primitives";

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values);
  const w = 260;
  const h = 64;
  const step = w / Math.max(1, values.length - 1);
  const points = values
    .map((v, i) => `${(i * step).toFixed(1)},${(h - 4 - (v / max) * (h - 12)).toFixed(1)}`)
    .join(" ");
  const area = `0,${h} ${points} ${w},${h}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Engagement over time">
      <polygon points={area} fill={color} opacity="0.15" />
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {values.map((v, i) => (
        <circle key={i} cx={i * step} cy={h - 4 - (v / max) * (h - 12)} r="2.5" fill={color} />
      ))}
    </svg>
  );
}

export function AnalyticsPanel({
  postId,
  open,
  onClose,
}: {
  postId: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !postId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiGet<{ analytics: Analytics }>(`/api/posts/${postId}/analytics`);
        if (!cancelled) setData(res.analytics);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load analytics.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const t = window.setTimeout(load, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [open, postId]);

  return (
    <Modal open={open} onClose={onClose} title="Post analytics">
      {loading ? (
        <div className="flex items-center justify-center py-10 text-text-secondary">
          <Spinner />
        </div>
      ) : error ? (
        <p className="py-6 text-center text-[15px] text-danger" role="alert">
          {error}
        </p>
      ) : data ? (
        <div className="space-y-5">
          <div className="grid grid-cols-4 gap-3 text-center">
            {[
              { label: "Likes", value: data.totals.likes },
              { label: "Reposts", value: data.totals.reposts },
              { label: "Replies", value: data.totals.replies },
              { label: "Views", value: data.totals.views },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-bg-panel px-2 py-3">
                <p className="text-[20px] font-bold">{formatCount(s.value)}</p>
                <p className="text-[12px] text-text-secondary">{s.label}</p>
              </div>
            ))}
          </div>
          <div>
            <p className="mb-1 text-[13px] font-bold text-text-secondary">Likes over time</p>
            <Sparkline values={data.buckets.map((b) => b.likes)} color="var(--like)" />
          </div>
          <div>
            <p className="mb-1 text-[13px] font-bold text-text-secondary">Reposts over time</p>
            <Sparkline values={data.buckets.map((b) => b.reposts)} color="var(--repost)" />
          </div>
          <div>
            <p className="mb-1 text-[13px] font-bold text-text-secondary">Replies over time</p>
            <Sparkline values={data.buckets.map((b) => b.replies)} color="var(--accent)" />
          </div>
          <p className="text-[12px] text-text-muted">
            Buckets span the 24 hours before this post plus its lifetime activity window, derived from seeded
            engagement timestamps.
          </p>
        </div>
      ) : null}
    </Modal>
  );
}
