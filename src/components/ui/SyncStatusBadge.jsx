import React, { useState, useEffect } from 'react';
import { subscribeOutbox, dismissSyncException, drainOutbox } from '../../utils/offlineOutbox';
import Drawer from './Drawer';

export default function SyncStatusBadge({ compact = false }) {
  const [snap, setSnap] = useState({ pendingCount: 0, authPaused: false, exceptions: [] });
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => subscribeOutbox(setSnap), []);

  const hasExceptions = snap.exceptions.length > 0;
  const dotColor = hasExceptions
    ? 'bg-[#DC2626]'
    : snap.authPaused || snap.pendingCount > 0
      ? 'bg-[#B45309]'
      : 'bg-[#15803D]';

  const label = hasExceptions
    ? `${snap.exceptions.length} sync error`
    : snap.authPaused
      ? 'Auth paused'
      : snap.pendingCount > 0
        ? `${snap.pendingCount} pending`
        : 'Synced';

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (hasExceptions) setDrawerOpen(true);
          else drainOutbox();
        }}
        title={label}
        className="inline-flex items-center gap-2 text-xs text-zinc-600 hover:text-zinc-950 transition-colors duration-100"
      >
        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${dotColor}`} />
        {!compact && <span className="tabular-nums font-medium">{label}</span>}
      </button>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Sync Exceptions"
        subtitle="Terminal conflicts moved out of the main queue"
      >
        {snap.exceptions.length === 0 ? (
          <p className="text-sm text-zinc-500 text-center py-12">No sync exceptions.</p>
        ) : (
          <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-md">
            {snap.exceptions.map((ex) => (
              <div key={ex.idempotencyKey} className="p-3 space-y-2 bg-white">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-950">
                    {ex.meta?.label || ex.rpcName}
                  </span>
                  <span className="text-[11px] text-zinc-400 tabular-nums">
                    {new Date(ex.failedAt).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-red-200 rounded px-2 py-1.5 break-words">
                  {ex.error}
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => dismissSyncException(ex.idempotencyKey)}
                    className="px-2.5 h-7 rounded-md border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Drawer>
    </>
  );
}
