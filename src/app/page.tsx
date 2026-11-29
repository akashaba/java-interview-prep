import { getBlind75Order, getSummaries } from "@/lib/problems";
import ProblemBrowser from "@/components/ProblemBrowser";

export default function Home() {
  return <ProblemBrowser problems={getSummaries()} blind75={getBlind75Order()} />;
}
