import { notFound } from "next/navigation";
import { getDesign } from "@/lib/design";
import DesignWorkspace from "@/components/design/DesignWorkspace";

export async function generateMetadata({ params }: PageProps<"/design/[id]">) {
  const { id } = await params;
  const d = getDesign(id);
  return { title: d ? `${d.title} - System Design` : "Not found" };
}

export default async function DesignPage({ params }: PageProps<"/design/[id]">) {
  const { id } = await params;
  const design = getDesign(id);
  if (!design) notFound();
  return <DesignWorkspace design={design} />;
}
