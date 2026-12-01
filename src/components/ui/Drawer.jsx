import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export default function Drawer({
  open,
  onClose,
  title,
  subtitle,
  widthClass = 'max-w-[440px]',
  footer,
  children
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-zinc-950/20 transition-opacity duration-150"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        className={`relative z-10 w-full ${widthClass} bg-white border-l border-zinc-200 h-full flex flex-col transition-transform duration-150 ease-out`}
      >
        <div className="h-12 px-4 border-b border-zinc-200 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold tracking-tight text-zinc-950 truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[11px] text-zinc-500 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-md border border-zinc-200 flex items-center justify-center text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 transition-colors duration-100"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">{children}</div>

        {footer && (
          <div className="px-4 py-3 border-t border-zinc-200 bg-neutral-50 flex items-center justify-end gap-2 flex-shrink-0">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}
