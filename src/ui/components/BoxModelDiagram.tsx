import type { BoxSpacing } from '@/store/inspector-store';

interface BoxModelDiagramProps {
  width: number;
  height: number;
  margin: BoxSpacing;
  border: BoxSpacing;
  padding: BoxSpacing;
}

export function BoxModelDiagram({
  width,
  height,
  margin,
  border,
  padding,
}: BoxModelDiagramProps) {
  return (
    <div className="rounded-lg border border-dashed border-amber-400/40 bg-amber-500/10 p-2 text-center font-mono text-[10px] tabular-nums text-amber-200">
      <div className="flex items-center justify-between px-1 text-[9px] text-amber-300/80">
        <span>margin</span>
        <span>{margin.top}</span>
        <span className="w-6" />
      </div>
      <div className="my-1 flex items-center gap-1">
        <span className="w-5 text-right">{margin.left}</span>
        <div className="flex-1 rounded border border-zinc-500/50 bg-zinc-800/70 p-1.5 text-zinc-300">
          <div className="flex items-center justify-between text-[9px] text-zinc-400">
            <span>border</span>
            <span>{border.top}</span>
            <span className="w-5" />
          </div>
          <div className="my-1 flex items-center gap-1">
            <span className="w-4 text-right">{border.left}</span>
            <div className="flex-1 rounded border border-emerald-400/40 bg-emerald-500/10 p-1.5 text-emerald-200">
              <div className="flex items-center justify-between text-[9px] text-emerald-300/80">
                <span>padding</span>
                <span>{padding.top}</span>
                <span className="w-5" />
              </div>
              <div className="my-1 flex items-center gap-1">
                <span className="w-4 text-right">{padding.left}</span>
                <div className="flex-1 rounded bg-indigo-500/25 py-1.5 text-[11px] font-semibold text-indigo-200 ring-1 ring-indigo-400/40">
                  {width} × {height}
                </div>
                <span className="w-4 text-left">{padding.right}</span>
              </div>
              <div>{padding.bottom}</div>
            </div>
            <span className="w-4 text-left">{border.right}</span>
          </div>
          <div>{border.bottom}</div>
        </div>
        <span className="w-5 text-left">{margin.right}</span>
      </div>
      <div>{margin.bottom}</div>
    </div>
  );
}
