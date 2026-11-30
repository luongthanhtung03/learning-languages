"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type Skill, SKILL_STYLE, SkillIcon } from "./skill";
import { ThemeToggle } from "./ThemeToggle";

const LINKS: { href: string; label: string; skill?: Skill }[] = [
  { href: "/listening", label: "Listening", skill: "listen" },
  { href: "/speaking", label: "Speaking", skill: "speak" },
  { href: "/review", label: "Cards", skill: "cards" },
  { href: "/time", label: "Time" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="mx-auto flex w-full max-w-4xl items-center gap-5 px-6 pt-6 text-sm">
      <Link href="/" className={`mr-auto font-medium tracking-tight transition ${path === "/" ? "text-foreground" : "text-muted hover:text-foreground"}`}>
        english<span className="text-accent">.</span>
      </Link>
      {LINKS.map((l) => {
        const on = path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={`group relative flex items-center gap-1.5 py-1 transition ${on ? "text-foreground" : "text-muted hover:text-foreground"}`}>
            {l.skill && <SkillIcon skill={l.skill} className={`h-3.5 w-3.5 ${on ? SKILL_STYLE[l.skill].text : ""}`} />}
            {l.label}
            <span
              className={`absolute inset-x-0 -bottom-0.5 h-0.5 origin-left rounded-full ${l.skill ? SKILL_STYLE[l.skill].dot : "bg-foreground"} transition-transform duration-300 ${on ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"}`}
            />
          </Link>
        );
      })}
      <ThemeToggle />
    </nav>
  );
}
