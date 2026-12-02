import Link from "next/link";
import { Code2, Network } from "lucide-react";

/** Brand line plus the switch between the coding and system design sections. */
export default function AppNav({ active }: { active: "coding" | "design" }) {
  const item = (on: boolean) =>
    `flex items-center gap-1.5 rounded-md px-2.5 py-1 ${on ? "bg-accent text-white" : "text-muted hover:text-fg"}`;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-2 text-accent">
        <Code2 size={22} />
        <span className="text-sm font-semibold uppercase tracking-wider">Interview Prep</span>
      </div>
      <nav className="flex rounded-lg border border-line bg-panel p-0.5 text-xs" aria-label="Sections">
        <Link href="/" className={item(active === "coding")} aria-current={active === "coding" ? "page" : undefined}>
          <Code2 size={13} /> Coding
        </Link>
        <Link href="/design" className={item(active === "design")} aria-current={active === "design" ? "page" : undefined}>
          <Network size={13} /> System Design
        </Link>
      </nav>
    </div>
  );
}
