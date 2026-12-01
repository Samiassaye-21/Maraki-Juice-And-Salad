import React, { useState, useEffect } from 'react';

export default function ConfirmButton({
  label = 'Void',
  confirmLabel = 'Click again to void',
  onConfirm,
  disabled = false,
  className = ''
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return undefined;
    const timer = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(timer);
  }, [armed]);

  const handleClick = () => {
    if (disabled) return;
    if (!armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    onConfirm?.();
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={handleClick}
      className={`px-2.5 h-8 rounded-md text-xs font-medium transition-colors duration-100 disabled:opacity-40 ${
        armed
          ? 'bg-[#DC2626] text-white border border-[#DC2626]'
          : 'bg-white text-zinc-700 border border-zinc-200 hover:border-zinc-300 hover:text-[#DC2626]'
      } ${className}`}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}
