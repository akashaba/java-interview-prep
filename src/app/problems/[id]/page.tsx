import { notFound } from "next/navigation";
import { getProblem } from "@/lib/problems";
import Workspace from "@/components/Workspace";

export async function generateMetadata({ params }: PageProps<"/problems/[id]">) {
  const { id } = await params;
  const p = getProblem(id);
  return { title: p ? `${p.title} - Interview Prep` : "Not found" };
}

export default async function ProblemPage({ params }: PageProps<"/problems/[id]">) {
  const { id } = await params;
  const problem = getProblem(id);
  if (!problem) notFound();
  return <Workspace problem={problem} />;
}
