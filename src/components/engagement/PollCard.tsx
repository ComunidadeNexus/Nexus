import { Button } from "@/components/ui/button";
import { pollClosed, usePostPoll, useVotePoll } from "@/hooks/usePostPoll";
import { cn } from "@/lib/utils";

export function PollCard({ postId }: { postId: string }) {
  const { data: poll, isLoading } = usePostPoll(postId);
  const vote = useVotePoll(postId);

  if (isLoading || !poll) return null;

  const closed = pollClosed(poll);
  const total = poll.options.reduce((sum, option) => sum + option.votes_count, 0);
  const showResults = Boolean(poll.userOptionId) || closed;

  return (
    <div className="mt-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#152024] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Enquete</p>
        <p className="text-xs text-gray-500">
          {closed
            ? "Encerrada"
            : poll.ends_at
              ? `Até ${new Date(poll.ends_at).toLocaleString("pt-BR")}`
              : "Aberta"}
        </p>
      </div>
      {poll.options.map((option) => {
        const pct = total > 0 ? Math.round((option.votes_count / total) * 100) : 0;
        const selected = poll.userOptionId === option.id;
        if (!showResults) {
          return (
            <Button
              key={option.id}
              type="button"
              variant="outline"
              className="w-full min-h-11 justify-start"
              disabled={vote.isPending}
              onClick={() => vote.mutate(option.id)}
            >
              {option.label}
            </Button>
          );
        }
        return (
          <div
            key={option.id}
            className={cn(
              "relative overflow-hidden rounded-lg border px-3 py-2 min-h-11",
              selected
                ? "border-primary/40 bg-primary/10"
                : "border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1A282D]",
            )}
          >
            <div className="absolute inset-y-0 left-0 bg-primary/15" style={{ width: `${pct}%` }} />
            <div className="relative flex items-center justify-between gap-2 text-sm">
              <span className="font-medium text-gray-900 dark:text-gray-100">{option.label}</span>
              <span className="text-xs font-bold text-gray-600 dark:text-gray-300">
                {pct}% · {option.votes_count}
              </span>
            </div>
          </div>
        );
      })}
      <p className="text-xs text-gray-500">
        {total} voto{total === 1 ? "" : "s"}
        {poll.userOptionId ? " · você já votou" : ""}
      </p>
    </div>
  );
}
