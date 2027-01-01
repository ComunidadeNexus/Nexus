import {
  addDaysIso,
  canAwardMission,
  levelFromXp,
  nextStreak,
  rankFromLevel,
  saoPauloDate,
  streakCoins,
  validatePollOptions,
  weekStartSaoPaulo,
  xpAwardForAction,
} from "./engagement";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

assert(streakCoins(1) === 5, "day 1 streak pays 5");
assert(streakCoins(7) === 30, "streak coins cap at 30");
assert(streakCoins(40) === 30, "long streaks stay capped");
assert(streakCoins(0) === 0, "zero streak pays nothing");

const continued = nextStreak({
  currentStreak: 3,
  lastActivityDate: "2026-12-31",
  today: "2027-01-01",
});
assert(continued.streak === 4 && !continued.alreadyCountedToday, "consecutive day increments");

const sameDay = nextStreak({
  currentStreak: 4,
  lastActivityDate: "2027-01-01",
  today: "2027-01-01",
});
assert(sameDay.alreadyCountedToday && sameDay.streak === 4, "same Sao Paulo day is idempotent");

const broken = nextStreak({
  currentStreak: 9,
  lastActivityDate: "2026-12-20",
  today: "2027-01-01",
});
assert(broken.streak === 1, "gap resets the streak");

assert(levelFromXp(0) === 1, "zero XP is level 1");
assert(levelFromXp(249) === 1, "249 XP stays level 1");
assert(levelFromXp(250) === 2, "250 XP reaches level 2");
assert(levelFromXp(2500) === 11, "2500 XP is level 11");

assert(rankFromLevel(1).label === "Novato", "level 1 is Novato");
assert(rankFromLevel(5).label === "Explorador", "level 5 is Explorador");
assert(rankFromLevel(25).label === "Lenda", "level 25 is Lenda");

assert(xpAwardForAction("post", 0) === 15, "first post of the day awards XP");
assert(xpAwardForAction("post", 3) === 0, "post XP stops at the daily cap");
assert(xpAwardForAction("comment", 9) === 5, "comment XP continues before the cap");
assert(xpAwardForAction("comment", 10) === 0, "comment XP stops at the daily cap");
assert(xpAwardForAction("voteReceived", 20) === 0, "received vote XP is capped");

assert(
  canAwardMission({ progress: 5, target: 5, rewardedAt: null }),
  "completed mission can be awarded",
);
assert(
  !canAwardMission({ progress: 5, target: 5, rewardedAt: "2027-01-01T00:00:00Z" }),
  "rewarded mission is idempotent",
);
assert(
  !canAwardMission({ progress: 2, target: 5, rewardedAt: null }),
  "incomplete mission is not awarded",
);

assert(validatePollOptions(["A", "B"]) === null, "two poll options are valid");
assert(validatePollOptions(["A"]) !== null, "one poll option is invalid");
assert(validatePollOptions(["1", "2", "3", "4", "5", "6", "7"]) !== null, "seven options invalid");

const monday = weekStartSaoPaulo(new Date("2027-01-04T15:00:00Z"));
assert(monday === "2027-01-04", `week starts Monday, got ${monday}`);
const sunday = weekStartSaoPaulo(new Date("2027-01-03T15:00:00Z"));
assert(sunday === "2026-12-28", `Sunday belongs to previous Monday, got ${sunday}`);

assert(addDaysIso("2027-01-01", -1) === "2026-12-31", "day arithmetic crosses month");

const spEvening = saoPauloDate(new Date("2027-01-02T02:30:00Z"));
assert(spEvening === "2027-01-01", `UTC evening is still previous day in Sao Paulo, got ${spEvening}`);

console.log("engagement tests passed");
