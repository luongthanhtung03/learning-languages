// Checks lib/plan.ts against the study plan for a whole fake schedule (no database, no app).
// Run: npm run check:plan
import { EXIT_SESSION, PHASE0_DAYS, buildPlan, nextMonday, type PlanLesson } from "../lib/plan.ts";

const START = "2026-12-07"; // a Monday
const lesson = (id: string, passed: boolean, completeSessions: number[] = []): PlanLesson => ({ id, title: id, passed, completeSessions });
const LESSONS = [lesson("l1", true, [1, 2, 3, 4, 5, 6]), lesson("l2", false)];

const plan = (day: string, extra: { tired?: boolean; done?: string[]; lessons?: PlanLesson[]; start?: string } = {}) => {
  const [y, m, d] = day.split("-").map(Number);
  return buildPlan({
    today: new Date(y, m - 1, d, 21, 30),
    startDate: extra.start ?? START,
    lessons: extra.lessons ?? LESSONS,
    tired: !!extra.tired,
    done: new Set(extra.done),
  });
};
const minutes = (p: ReturnType<typeof plan>) => p.items.reduce((s, i) => s + i.minutes, 0);
const has = (p: ReturnType<typeof plan>, key: string) => p.items.some((i) => i.key === key);

const failures: string[] = [];
const expect = (what: string, ok: boolean, got?: unknown) => {
  if (!ok) failures.push(`${what}${got === undefined ? "" : ` (got ${JSON.stringify(got)})`}`);
};

// --- start date, Sundays
expect("before the start: nothing", plan("2026-12-06").status === "before");
expect("default start is the next Monday", nextMonday(new Date(2026, 11, 1)) === "2026-12-07", nextMonday(new Date(2026, 11, 1)));
expect("a Monday is its own next Monday", nextMonday(new Date(2026, 11, 7)) === "2026-12-07");
expect("Sunday is off", plan("2026-12-13").status === "off");

// --- Phase 0
const d1 = plan("2026-12-07");
expect("day 1 is Phase 0, study day 1", d1.status === "phase0" && d1.phase0Day === 1, [d1.status, d1.phase0Day]);
expect("day 1 drills the 4 tones", d1.items.some((i) => i.href === "/practice/four-tones"));
expect("Phase 0 day = 2h30", minutes(d1) === 150, minutes(d1));
expect("Sunday is not counted: next Monday is day 7", plan("2026-12-14").phase0Day === 7, plan("2026-12-14").phase0Day);
expect("day 7 drills tone pairs", plan("2026-12-14").items.some((i) => i.href === "/practice/tone-pairs"));
const d12 = plan("2026-12-19");
expect("day 12 is the last Phase 0 day", d12.phase0Day === PHASE0_DAYS, d12.phase0Day);
expect("day 12 has the tutor pronunciation check", has(d12, "tutor-check"));
expect("day 12 is still 2h30", minutes(d12) === 150, minutes(d12));
expect("tired day 12 keeps the booked tutor check", has(plan("2026-12-19", { tired: true }), "tutor-check"));

// --- Phase 1: the session follows progress, not the weekday
const mon = plan("2026-12-21");
expect("week 3 Monday is Phase 1", mon.status === "phase1", mon.status);
expect("Phase 1 starts the first lesson not passed at S1", mon.lesson?.id === "l2" && mon.lesson.session === 1, mon.lesson);
expect("lesson item links to S1", mon.items.some((i) => i.href === "/lessons/l2?s=1"));
expect("a Wednesday with nothing done is still S1", plan("2026-12-23").lesson?.session === 1, plan("2026-12-23").lesson?.session);
expect("S1+S2 done → S3", plan("2026-12-23", { lessons: [lesson("l1", true), lesson("l2", false, [1, 2])] }).lesson?.session === 3);
expect("a half-done S1 is still S1", plan("2026-12-23", { lessons: [lesson("l2", false, [2])] }).lesson?.session === 1);
const exit = plan("2026-12-26", { lessons: [lesson("l2", false, [1, 2, 3, 4, 5, 6])] });
expect("all 6 sessions done → exit test item", exit.lesson?.session === EXIT_SESSION && exit.items.some((i) => i.href === `/lessons/l2?s=${EXIT_SESSION}` && i.title === "Exit test"), exit.items);
const midweek = plan("2026-12-24", { lessons: [lesson("l1", true, [1, 2, 3]), lesson("l2", false)] });
expect("lesson passed mid-week → next lesson starts at S1 (not the weekday's S4)", midweek.lesson?.id === "l2" && midweek.lesson.session === 1, midweek.lesson);
const wedStart = plan("2026-12-24", { start: "2026-12-09" }); // Phase 0 ends Tue 22nd
expect("a Wednesday start still begins Phase 1 at S1", wedStart.status === "phase1" && wedStart.lesson?.session === 1, [wedStart.status, wedStart.lesson]);

for (const day of ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"]) {
  const m = minutes(plan(day));
  expect(`${day}: Phase 1 day is about 2h30 (120–175 min)`, m >= 120 && m <= 175, m);
}
expect("Monday flashcards are 20 min (cards piled up on Sunday)", plan("2026-12-21").items.find((i) => i.key === "flashcards")?.minutes === 20);
expect("Tuesday flashcards are 10 min", plan("2026-12-22").items.find((i) => i.key === "flashcards")?.minutes === 10);

// --- tutor: months count from the start date (like the milestones)
expect("no tutor on the last Saturday of month 1", !has(plan("2027-01-02"), "tutor"));
expect("tutor on the first Saturday of month 2", has(plan("2027-01-09"), "tutor"));
expect("no Wednesday tutor in month 2", !has(plan("2027-01-13"), "tutor"));
expect("no Wednesday tutor before month 4", !has(plan("2027-02-24"), "tutor"));
expect("second tutor (Wednesday) from month 4", has(plan("2027-03-03"), "tutor"));
expect("tired tutor day keeps the booked tutor", has(plan("2027-01-09", { tired: true }), "tutor"));

// --- tired days
const tired = plan("2026-12-22", { tired: true });
expect("tired day: Block A only, plus a short out-loud shadow", tired.items.every((i) => i.block === "A") && has(tired, "tired-shadow"), tired.items.map((i) => i.key));
const tired0 = plan("2026-12-08", { tired: true });
expect("tired Phase 0 day keeps the drills", tired0.items.some((i) => i.kind === "drills") && tired0.items.every((i) => i.block === "A"));

// --- misc
expect("done flags come through", plan("2026-12-07", { done: ["quiz"] }).items.find((i) => i.key === "quiz")?.done === true);
const allPassed = plan("2026-12-21", { lessons: [lesson("l1", true)] });
expect("all lessons passed: says so instead of a lesson", allPassed.lesson === null && has(allPassed, "no-lesson"));

if (failures.length) {
  console.error(`${failures.length} failed:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log("plan: all checks passed");
