import { rankFromLevel } from "@/lib/engagement";
import { cn } from "@/lib/utils";

export function LevelBadge({ level, className }: { level?: number | null; className?: string }) {
  const safeLevel = level && level > 0 ? level : 1;
  const rank = rankFromLevel(safeLevel);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
        rank.badgeClass,
        className,
      )}
      title={`${rank.label} · nível ${safeLevel}`}
    >
      Nv. {safeLevel}
    </span>
  );
}
