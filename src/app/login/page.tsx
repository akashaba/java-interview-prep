import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Code2, LogIn } from "lucide-react";
import { getUser } from "@/lib/auth";
import { authEnabled } from "@/lib/session";

const ERRORS: Record<string, string> = {
  "not-invited": "This GitHub account is not on the invite list. Ask the owner to add your username.",
  state: "The sign-in link expired. Please try again.",
  github: "GitHub sign-in failed. Please try again.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  // Sign-in settings come from the host at run time, so never pre-render this page.
  await connection();
  if (!authEnabled() || (await getUser())) redirect("/");
  const { error, who } = await searchParams;
  const msg = typeof error === "string" ? ERRORS[error] : undefined;
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-6 text-center">
        <div className="mb-1 flex items-center justify-center gap-2 text-accent">
          <Code2 size={22} />
          <span className="text-sm font-semibold uppercase tracking-wider">Java Interview Prep</span>
        </div>
        <h1 className="mb-2 text-xl font-semibold">Sign in</h1>
        <p className="mb-5 text-sm text-muted">Your progress, code and tests follow you to any device.</p>
        {msg ? (
          <div className="mb-4 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-left text-sm">
            {msg}
            {typeof who === "string" && error === "not-invited" ? <> (signed in to GitHub as <b>{who}</b>)</> : null}
          </div>
        ) : null}
        <a
          href="/api/auth/login"
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-sm font-medium text-bg hover:bg-fg/90"
        >
          <LogIn size={17} /> Continue with GitHub
        </a>
      </div>
    </main>
  );
}
