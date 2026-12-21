import { useEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { copyTextToClipboard } from '@/utils/dom';

interface CopyButtonProps {
  text: string;
  label?: string;
}

export function CopyButton({ text, label = 'Copy Context' }: CopyButtonProps) {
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

  return (
    <button
      type="button"
      disabled={isEmpty}
      onClick={() => void handleCopy()}
      className={`inline-flex items-center gap-1.5 rounded-md bg-indigo-500/20 px-2.5 py-1 text-xs font-medium text-indigo-300 ring-1 ring-indigo-400/30 transition hover:bg-indigo-500/30 active:scale-[0.98] ${
        isEmpty ? 'cursor-not-allowed opacity-40' : ''
      }`}
    >
      {status === 'copied' ? (
        <Check className="h-3.5 w-3.5 text-emerald-400" />
      ) : status === 'failed' ? (
        <X className="h-3.5 w-3.5 text-rose-400" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      <span>{status === 'copied' ? 'Copied' : status === 'failed' ? 'Copy failed' : label}</span>
    </button>
  );
}
