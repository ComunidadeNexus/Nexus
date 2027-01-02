export const XP_PER_LEVEL = 250;

export const XP_TABLE = {
  post: 15,
  comment: 5,
  voteReceived: 2,
} as const;

export const XP_DAILY_CAPS = {
  post: 3,
  comment: 10,
  voteReceived: 20,
} as const;

export const STREAK_COIN_CAP = 30;

export type RankInfo = {
  id: string;
  label: string;
  minLevel: number;
  nameClass: string;
  badgeClass: string;
};

export const RANKS: RankInfo[] = [
  {
    id: "novato",
    label: "Novato",
    minLevel: 1,
    nameClass: "text-gray-900 dark:text-gray-100",
    badgeClass: "bg-gray-500/15 text-gray-600 dark:text-gray-300",
  },
  {
    id: "aprendiz",
    label: "Aprendiz",
    minLevel: 3,
    nameClass: "text-cyan-600 dark:text-cyan-300",
    badgeClass: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
  },
  {
    id: "explorador",
    label: "Explorador",
    minLevel: 5,
    nameClass: "text-sky-600 dark:text-sky-300",
    badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  },
  {
    id: "veterano",
    label: "Veterano",
    minLevel: 8,
    nameClass: "text-violet-600 dark:text-violet-300",
    badgeClass: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  },
  {
    id: "especialista",
    label: "Especialista",
    minLevel: 12,
    nameClass: "text-amber-600 dark:text-amber-300",
    badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  {
    id: "mestre",
    label: "Mestre",
    minLevel: 17,
    nameClass: "text-fuchsia-600 dark:text-fuchsia-300",
    badgeClass: "bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300",
  },
  {
    id: "lenda",
    label: "Lenda",
    minLevel: 25,
    nameClass: "text-rose-600 dark:text-rose-300",
    badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  },
];

export const ONBOARDING_INTERESTS = [
  { key: "discussoes", label: "Discussões gerais", categorySlug: "discussoes" },
  { key: "duvidas", label: "Dúvidas e suporte", categorySlug: "duvidas" },
  { key: "projetos", label: "Projetos e cases", categorySlug: "projetos" },
  { key: "oportunidades", label: "Oportunidades", categorySlug: "oportunidades" },
  { key: "off-topic", label: "Off-topic", categorySlug: "off-topic" },
  { key: "feedback", label: "Feedback e sugestões", categorySlug: "feedback" },
] as const;

export function saoPauloDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const utc = Date.UTC(year, month - 1, day + days);
  return new Date(utc).toISOString().slice(0, 10);
}

export function weekStartSaoPaulo(now: Date = new Date()): string {
  const today = saoPauloDate(now);
  const [year, month, day] = today.split("-").map(Number);
  const utcNoon = new Date(Date.UTC(year, month - 1, day, 12));
  const isoDow = utcNoon.getUTCDay() === 0 ? 7 : utcNoon.getUTCDay();
  return addDaysIso(today, 1 - isoDow);
}

export function streakCoins(streak: number): number {
  if (!Number.isFinite(streak) || streak <= 0) return 0;
  if (streak === 1) return 5;
  if (streak === 2) return 8;
  if (streak === 3) return 12;
  if (streak === 4) return 16;
  if (streak === 5) return 20;
  if (streak === 6) return 25;
  return STREAK_COIN_CAP;
}

export function nextStreak(input: {
  currentStreak: number;
  lastActivityDate: string | null;
  today: string;
}): { streak: number; alreadyCountedToday: boolean } {
  if (input.lastActivityDate === input.today) {
    return { streak: Math.max(0, input.currentStreak), alreadyCountedToday: true };
  }
  if (input.lastActivityDate && input.lastActivityDate === addDaysIso(input.today, -1)) {
    return { streak: Math.max(0, input.currentStreak) + 1, alreadyCountedToday: false };
  }
  return { streak: 1, alreadyCountedToday: false };
}

export function levelFromXp(xp: number): number {
  const safe = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  return Math.floor(safe / XP_PER_LEVEL) + 1;
}

export function rankFromLevel(level: number): RankInfo {
  const safe = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  let current = RANKS[0];
  for (const rank of RANKS) {
    if (safe >= rank.minLevel) current = rank;
  }
  return current;
}

export function xpAwardForAction(
  source: keyof typeof XP_TABLE,
  alreadyAwardedToday: number,
): number {
  const cap =
    source === "post"
      ? XP_DAILY_CAPS.post
      : source === "comment"
        ? XP_DAILY_CAPS.comment
        : XP_DAILY_CAPS.voteReceived;
  if (alreadyAwardedToday >= cap) return 0;
  return XP_TABLE[source];
}

export function missionIsComplete(progress: number, target: number): boolean {
  return progress >= target && target > 0;
}

export function canAwardMission(input: {
  progress: number;
  target: number;
  rewardedAt: string | null;
}): boolean {
  return missionIsComplete(input.progress, input.target) && !input.rewardedAt;
}

export function postPath(postId: string | null | undefined): string | null {
  if (!postId) return null;
  return `/post/${postId}`;
}

export function isUuid(value: string | null | undefined): boolean {
  return Boolean(
    value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),
  );
}

export function pollIsClosed(endsAt: string | null | undefined, now: Date = new Date()): boolean {
  if (!endsAt) return false;
  const ts = Date.parse(endsAt);
  return Number.isFinite(ts) && ts <= now.getTime();
}

export function validatePollOptions(options: string[]): string | null {
  const cleaned = options.map((item) => item.trim()).filter(Boolean);
  if (cleaned.length < 2 || cleaned.length > 6) {
    return "A enquete precisa de 2 a 6 opções.";
  }
  if (cleaned.some((item) => item.length > 80)) {
    return "Cada opção pode ter no máximo 80 caracteres.";
  }
  return null;
}
