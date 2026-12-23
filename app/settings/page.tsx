import type { Metadata } from "next";
import { ScoringView } from "@/components/views/scoring-view";

export const metadata: Metadata = {
  title: "Scoring",
  description: "Choose how much each signal counts toward the health score, and where at risk begins.",
};

export default function ScoringPage() {
  return <ScoringView />;
}
