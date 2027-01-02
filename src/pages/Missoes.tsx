import { Link } from "react-router-dom";
import { Target } from "lucide-react";
import { useWeeklyMissions, useStreak } from "@/hooks/useEngagement";
import { Progress } from "@/components/ui/progress";
import { StreakBadge } from "@/components/engagement/StreakBadge";
import { weekStartSaoPaulo } from "@/lib/engagement";

const Missoes = () => {
  const { data: missions, isLoading } = useWeeklyMissions();
  const { data: streak } = useStreak();
  const weekStart = weekStartSaoPaulo();

  return (
    <div className="w-full max-w-[640px] mx-auto px-3 md:px-0 space-y-4">
      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#1A282D] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">Missões da semana</h1>
            <p className="text-sm text-gray-500">
              Semana de {weekStart.split("-").reverse().join("/")}
            </p>
          </div>
          <StreakBadge streak={streak?.current_streak ?? 0} />
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-gray-500 px-1">Carregando missões...</p>
      ) : (
        (missions || []).map((mission) => {
          const pct = Math.min(100, Math.round((mission.progress / mission.target) * 100));
          return (
            <div
              key={mission.id}
              className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#1A282D] p-4 space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Target className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-bold text-gray-900 dark:text-white">{mission.title}</h2>
                  <p className="text-sm text-gray-500">{mission.description}</p>
                </div>
              </div>
              <Progress value={pct} className="h-2" />
              <div className="flex items-center justify-between text-xs font-semibold text-gray-600 dark:text-gray-300">
                <span>
                  {Math.min(mission.progress, mission.target)}/{mission.target}
                </span>
                <span>
                  {mission.coin_reward} moedas · {mission.xp_reward} XP
                  {mission.rewarded_at ? " · concluída" : ""}
                </span>
              </div>
            </div>
          );
        })
      )}

      <p className="text-xs text-gray-500 px-1">
        As recompensas são creditadas automaticamente pelo servidor quando a meta é atingida.{" "}
        <Link to="/comunidade" className="text-primary font-semibold">
          Ir para o feed
        </Link>
      </p>
    </div>
  );
};

export default Missoes;
