import { Flame } from "lucide-react";
import { cn } from "@/lib/utils";

export function StreakBadge({
  streak,
  className,
  compact = false,
}: {
  streak?: number | null;
  className?: string;
  compact?: boolean;
}) {
  const value = Math.max(0, streak ?? 0);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-300 font-bold",
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-xs",
        className,
      )}
      title={`Sequência diária: ${value} dia${value === 1 ? "" : "s"}`}
    >
      <Flame className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
      {value}
    </span>
  );
}
