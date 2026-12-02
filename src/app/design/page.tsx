import { getDesigns } from "@/lib/design";
import DesignBrowser from "@/components/DesignBrowser";

export const metadata = { title: "System Design - Interview Prep" };

export default function DesignHome() {
  return <DesignBrowser designs={getDesigns()} />;
}
