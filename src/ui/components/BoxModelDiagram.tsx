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
    <div
      className="rounded-xl border border-dashed border-line-strong bg-white/[0.02] p-2.5 text-center font-mono text-[10px] tabular-nums text-ink-3"
      role="img"
      aria-label={`Margin ${margin.top} ${margin.right} ${margin.bottom} ${margin.left}, border ${border.top}, padding ${padding.top} ${padding.right} ${padding.bottom} ${padding.left}, content ${width} by ${height}`}
    >
      <div className="flex items-center justify-between px-1 text-[9px] uppercase tracking-wide">
        <span>margin</span>
        <span className="text-ink-2">{margin.top}</span>
        <span className="w-6" />
      </div>
      <div className="my-1 flex items-center gap-1">
        <span className="w-5 text-right text-ink-2">{margin.left}</span>
        <div className="flex-1 rounded-lg border border-warn/25 bg-warn/[0.05] p-1.5 text-warn/90">
          <div className="flex items-center justify-between px-0.5 text-[9px] uppercase tracking-wide">
            <span>border</span>
            <span>{border.top}</span>
            <span className="w-5" />
          </div>
          <div className="my-1 flex items-center gap-1">
            <span className="w-4 text-right">{border.left}</span>
            <div className="flex-1 rounded-lg border border-accent/25 bg-accent/[0.08] p-1.5 text-accent-strong">
              <div className="flex items-center justify-between px-0.5 text-[9px] uppercase tracking-wide">
                <span>padding</span>
                <span>{padding.top}</span>
                <span className="w-5" />
              </div>
              <div className="my-1 flex items-center gap-1">
                <span className="w-4 text-right">{padding.left}</span>
                <div className="flex-1 rounded-md bg-accent/20 py-1.5 text-[11px] font-semibold text-ink ring-1 ring-accent/35">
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
        <span className="w-5 text-left text-ink-2">{margin.right}</span>
      </div>
      <div className="text-ink-2">{margin.bottom}</div>
    </div>
  );
}
