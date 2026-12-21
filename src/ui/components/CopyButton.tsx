import { useEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { copyTextToClipboard } from '@/utils/dom';

interface CopyButtonProps {
  text: string;
  label?: string;
  className?: string;
}

export function CopyButton({ text, label = 'Copy', className = '' }: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const isEmpty = text.length === 0;

  const handleCopy = async () => {
    if (isEmpty) return;
    const ok = await copyTextToClipboard(text);
    setStatus(ok ? 'copied' : 'failed');
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setStatus('idle');
    }, 1500);
  };

  const textLabel = status === 'copied' ? 'Copied' : status === 'failed' ? 'Failed' : label;

  return (
    <button
      type="button"
      disabled={isEmpty}
      onClick={() => void handleCopy()}
      title={`Copy ${label}`}
      aria-label={`Copy ${label}`}
      className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-white/[0.04] px-2.5 text-[11px] font-medium text-ink-2 transition-colors hover:border-line-strong hover:bg-white/[0.07] hover:text-ink active:scale-[0.98] ${
        isEmpty ? 'cursor-not-allowed opacity-40' : ''
      } ${
        status === 'copied'
          ? 'border-good/40 text-good'
          : status === 'failed'
          ? 'border-bad/40 text-bad'
          : ''
      } ${className}`}
    >
      {status === 'copied' ? (
        <Check className="h-3.5 w-3.5 text-good" />
      ) : status === 'failed' ? (
        <X className="h-3.5 w-3.5 text-bad" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      <span className="truncate">{textLabel}</span>
    </button>
  );
}
