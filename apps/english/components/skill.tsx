// One colour and icon per skill, so Today, the nav and the focus room read the same way.

import type { PlanItem } from "@/lib/plan-types";

export type Skill = "listen" | "speak" | "cards";

// full class names (not built from strings) so Tailwind can see them
export const SKILL_STYLE: Record<Skill, { text: string; soft: string; dot: string }> = {
  listen: { text: "text-listen", soft: "bg-listen-soft", dot: "bg-listen" },
  speak: { text: "text-accent", soft: "bg-accent-soft", dot: "bg-accent" },
  cards: { text: "text-cards", soft: "bg-cards-soft", dot: "bg-cards" },
};

export function itemSkill(i: PlanItem): Skill {
  if (i.kind === "listening") return "listen";
  if (i.kind === "review") return "cards";
  return "speak";
}

/** Rough minutes per item, from the steps each one has. A guide for planning the day, not a measurement. */
export function itemMinutes(i: PlanItem) {
  if (i.kind === "listening") return 40; // listen, quiz, dictation, shadow
  if (i.kind === "review") return Math.max(1, i.left); // about a minute a card
  if (i.kind === "transcribe") return 15;
  return i.sessionKind === "new" ? 25 : 5; // learn + 3 rounds + study · one round
}

export function SkillIcon({ skill, className = "h-4 w-4" }: { skill: Skill; className?: string }) {
  const common = { className, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (skill === "listen")
    return (
      <svg {...common}>
        <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
        <rect x="3" y="14" width="4" height="6" rx="1.5" />
        <rect x="17" y="14" width="4" height="6" rx="1.5" />
      </svg>
    );
  if (skill === "speak")
    return (
      <svg {...common}>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </svg>
    );
  return (
    <svg {...common}>
      <rect x="3" y="7" width="13" height="13" rx="2" />
      <path d="M8 4h11a2 2 0 0 1 2 2v11" />
    </svg>
  );
}
